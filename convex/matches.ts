import { v } from 'convex/values';
import { nameLabel } from './nameSpelling';
import { mutation, query, QueryCtx, MutationCtx } from './_generated/server';
import { internal } from './_generated/api';
import { Doc, Id } from './_generated/dataModel';
import { convexError } from './errors';
import { getEffectivePremiumStatusHelper } from './premium';

/**
 * Free couples see their earliest match. Earliest — not newest — so the
 * visible set is stable: a new match never displaces one they've seen. One
 * match proves the mechanic while remaining insufficient to decide from.
 */
export const FREE_TIER_VISIBLE_MATCHES = 1;

async function getCurrentUserOrThrow(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw convexError('UNAUTHENTICATED', 'Not authenticated');
  }

  // #164: tolerant read — a stray duplicate clerkId row shouldn't throw and
  // break match screens. createOrUpdateUser self-heals duplicates.
  const user = await ctx.db
    .query('users')
    .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
    .first();

  if (!user) {
    throw convexError('USER_NOT_FOUND', 'User not found');
  }

  return user;
}

async function getCurrentUserOrNull(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  // #164: tolerant read — see getCurrentUserOrThrow.
  return await ctx.db
    .query('users')
    .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
    .first();
}

/**
 * Defense in depth (#159): every match-write mutation must confirm both
 *   1. the caller is one of the two users on the match, AND
 *   2. the OTHER user on the match is the caller's CURRENT partner.
 *
 * Without (2), an ex-partner can keep editing notes / proposing / etc on
 * stale match rows after an unlink (orphan rows from data corruption,
 * a missed delete in unlinkPartner, or the brief window during the
 * unlink itself). Cheap to enforce, hardens the system.
 */
function getOtherUserId(match: Doc<'matches'>, userId: Id<'users'>): Id<'users'> {
  return match.user1Id === userId ? match.user2Id : match.user1Id;
}

function assertCurrentPartner(user: Doc<'users'>, match: Doc<'matches'>) {
  if (match.user1Id !== user._id && match.user2Id !== user._id) {
    throw convexError('NOT_AUTHORIZED', 'Not authorized to update this match');
  }
  const otherId = getOtherUserId(match, user._id);
  if (user.partnerId !== otherId) {
    throw convexError(
      'MATCH_FROM_PREVIOUS_PARTNERSHIP',
      'This match is from a previous partnership',
    );
  }
}

async function getPartnershipMatches(
  ctx: QueryCtx | MutationCtx,
  userId: Id<'users'>,
  partnerId: Id<'users'>,
) {
  // Canonical ordering (user1Id < user2Id) is enforced at match creation
  const [u1, u2] = userId < partnerId ? [userId, partnerId] : [partnerId, userId];

  return await ctx.db
    .query('matches')
    .withIndex('by_user1_user2', (q) => q.eq('user1Id', u1).eq('user2Id', u2))
    .collect();
}

export const getMatches = query({
  args: {
    sortBy: v.optional(
      v.union(
        v.literal('newest'),
        v.literal('oldest'),
        v.literal('name_asc'),
        v.literal('name_desc'),
        v.literal('rank'),
      ),
    ),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return [];

    if (!user.partnerId) {
      return [];
    }

    const matches = await getPartnershipMatches(ctx, user._id, user.partnerId);

    // Batch load all name documents
    const uniqueNameIds = [...new Set(matches.map((m) => m.nameId))];
    const nameDocsArray = await Promise.all(uniqueNameIds.map((id) => ctx.db.get(id)));
    const nameMap = new Map(uniqueNameIds.map((id, i) => [id, nameDocsArray[i]]));

    const matchesWithDetails = matches.map((match) => ({
      ...match,
      name: nameMap.get(match.nameId) ?? null,
    }));

    let results = matchesWithDetails.filter(
      (m): m is typeof m & { name: NonNullable<typeof m.name> } => m.name !== null,
    );

    // Free tier: withhold everything past the three earliest matches. Applied
    // before the search filter so a search term can't surface a locked match.
    const premiumStatus = await getEffectivePremiumStatusHelper(ctx, user._id);
    if (!premiumStatus.isPremium) {
      const visibleIds = new Set(
        [...results]
          .sort((a, b) => a.matchedAt - b.matchedAt)
          .slice(0, FREE_TIER_VISIBLE_MATCHES)
          .map((m) => m._id),
      );
      results = results.filter((m) => visibleIds.has(m._id));
    }

    // Filter by search term
    if (args.search) {
      const searchLower = args.search.toLowerCase();
      results = results.filter((m) => m.name.name.toLowerCase().includes(searchLower));
    }

    const sortBy = args.sortBy ?? 'newest';
    switch (sortBy) {
      case 'newest':
        results.sort((a, b) => b.matchedAt - a.matchedAt);
        break;
      case 'oldest':
        results.sort((a, b) => a.matchedAt - b.matchedAt);
        break;
      case 'name_asc':
        results.sort((a, b) => a.name.name.localeCompare(b.name.name));
        break;
      case 'name_desc':
        results.sort((a, b) => b.name.name.localeCompare(a.name.name));
        break;
      case 'rank':
        results.sort((a, b) => {
          const rankA = a.rank ?? Infinity;
          const rankB = b.rank ?? Infinity;
          return rankA - rankB;
        });
        break;
    }

    // Status-priority overlay (independent of the user's chosen sort): the
    // chosen name pins to the very top, then pending proposals, then normal
    // matches, with declined (rejected) names sunk to the bottom.
    // Array.prototype.sort is stable, so names within each band keep the order
    // the switch above produced.
    const statusBand = (m: { isChosen?: boolean; proposalStatus?: string }) => {
      if (m.isChosen) return 0;
      if (m.proposalStatus === 'pending') return 1;
      if (m.proposalStatus === 'declined') return 3;
      return 2;
    };
    results.sort((a, b) => statusBand(a) - statusBand(b));

    return results;
  },
});

export const getMatchAccess = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrNull(ctx);

    // Compute premium status before the early return so a paying user who has
    // not yet linked a partner still receives isPremium: true (finding 1).
    const premiumStatus = user
      ? await getEffectivePremiumStatusHelper(ctx, user._id)
      : { isPremium: false };

    if (!user || !user.partnerId) {
      return { total: 0, visible: 0, locked: 0, isPremium: premiumStatus.isPremium };
    }

    const matches = await getPartnershipMatches(ctx, user._id, user.partnerId);

    // Align with getMatches: drop rows whose name document is missing so the
    // total/visible/locked counts agree with what the UI actually renders
    // (finding 3 — a dangling nameId would otherwise overstate locked).
    const nameDocs = await Promise.all(matches.map((m) => ctx.db.get(m.nameId)));
    const total = matches.filter((_, i) => nameDocs[i] !== null).length;

    if (premiumStatus.isPremium) {
      return { total, visible: total, locked: 0, isPremium: true };
    }

    const visible = Math.min(total, FREE_TIER_VISIBLE_MATCHES);
    return { total, visible, locked: total - visible, isPremium: false };
  },
});

export const updateMatch = mutation({
  args: {
    matchId: v.id('matches'),
    isFavorite: v.optional(v.boolean()),
    notes: v.optional(v.string()),
    rank: v.optional(v.number()),
    isChosen: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (args.notes !== undefined && args.notes.length > 2000) {
      throw convexError('NOTES_TOO_LONG', 'Notes must be 2000 characters or fewer');
    }

    const user = await getCurrentUserOrThrow(ctx);

    const match = await ctx.db.get(args.matchId);
    if (!match) {
      throw convexError('MATCH_NOT_FOUND', 'Match not found');
    }

    assertCurrentPartner(user, match);

    // If marking as chosen, unmark any other chosen name for this partnership
    if (args.isChosen === true && user.partnerId) {
      const partnerMatches = await getPartnershipMatches(ctx, user._id, user.partnerId);
      for (const m of partnerMatches) {
        if (m._id !== args.matchId && m.isChosen) {
          await ctx.db.patch(m._id, {
            isChosen: false,
            updatedAt: Date.now(),
          });
        }
      }
    }

    const updates: {
      isFavorite?: boolean;
      notes?: string;
      rank?: number;
      isChosen?: boolean;
      updatedAt: number;
    } = {
      updatedAt: Date.now(),
    };

    if (args.isFavorite !== undefined) updates.isFavorite = args.isFavorite;
    if (args.notes !== undefined) updates.notes = args.notes;
    if (args.rank !== undefined) updates.rank = args.rank;
    if (args.isChosen !== undefined) updates.isChosen = args.isChosen;

    await ctx.db.patch(args.matchId, updates);

    return { success: true };
  },
});

export const proposeName = mutation({
  args: {
    matchId: v.id('matches'),
    message: v.optional(v.string()),
    // When true, replace any pending proposal from the partner instead of
    // returning the PARTNER_HAS_PENDING_PROPOSAL warning. The partner is
    // notified that their proposal was replaced.
    force: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (args.message !== undefined && args.message.length > 200) {
      throw convexError('MESSAGE_TOO_LONG', 'Message must be 200 characters or fewer');
    }

    const user = await getCurrentUserOrThrow(ctx);

    if (!user.partnerId) {
      throw convexError('NO_PARTNER_LINKED', 'No partner linked');
    }

    // Proposing is premium. Enforced here, not just in the UI, because hiding a
    // button doesn't stop a crafted mutation call.
    //
    // Accepting is Premium too (respondToProposal); declining stays free, so
    // a proposal made before 1.5.0 by a free couple can always be cleared.
    const premiumStatus = await getEffectivePremiumStatusHelper(ctx, user._id);
    if (!premiumStatus.isPremium) {
      throw convexError('PREMIUM_REQUIRED', 'Proposing a name requires Bambino Premium');
    }

    const match = await ctx.db.get(args.matchId);
    if (!match) {
      throw convexError('MATCH_NOT_FOUND', 'Match not found');
    }

    assertCurrentPartner(user, match);

    const partnerMatches = await getPartnershipMatches(ctx, user._id, user.partnerId);

    // Check whether the partner has a pending proposal we'd be overwriting
    // (#169). If so and the caller hasn't acknowledged via force=true,
    // surface a structured warning so the UI can prompt.
    const partnerPending = partnerMatches.find(
      (m) =>
        m.proposalStatus === 'pending' && m.proposedBy !== undefined && m.proposedBy !== user._id,
    );

    if (partnerPending && !args.force) {
      const partnerProposalNameDoc = await ctx.db.get(partnerPending.nameId);
      return {
        error: 'PARTNER_HAS_PENDING_PROPOSAL' as const,
        partnerProposalMatchId: partnerPending._id,
        partnerProposalName: partnerProposalNameDoc?.name ?? 'a name',
      };
    }

    const now = Date.now();

    // Clear the caller's own previous pending proposal (if any) — one
    // pending proposal per side. Do NOT touch the partner's pending
    // proposal here unless force=true; #169 prevents silent destruction.
    for (const m of partnerMatches) {
      if (m.proposalStatus === 'pending' && m.proposedBy === user._id) {
        await ctx.db.patch(m._id, {
          proposedBy: undefined,
          proposedAt: undefined,
          proposalMessage: undefined,
          proposalStatus: undefined,
          updatedAt: now,
        });
      }
    }

    // If we're force-replacing, clear the partner's pending proposal too
    // and send them a notification so they aren't surprised.
    if (partnerPending && args.force) {
      await ctx.db.patch(partnerPending._id, {
        proposedBy: undefined,
        proposedAt: undefined,
        proposalMessage: undefined,
        proposalStatus: undefined,
        updatedAt: now,
      });

      const proposerName = user.name ?? 'Your partner';
      const newName = await ctx.db.get(match.nameId);
      await ctx.scheduler.runAfter(0, internal.notifications.sendPushNotification, {
        userId: partnerPending.proposedBy as Id<'users'>,
        title: `${proposerName} replaced your proposal`,
        body: newName
          ? `They proposed ${nameLabel(newName)} instead.`
          : 'They proposed a different name.',
        data: { type: 'proposal_replaced', matchId: args.matchId },
      });
    }

    await ctx.db.patch(args.matchId, {
      proposedBy: user._id,
      proposedAt: now,
      proposalMessage: args.message,
      proposalStatus: 'pending',
      respondedAt: undefined,
      declineMessage: undefined,
      // Fresh slate on (re-)propose: any prior decline note + its dismissed
      // banner state are cleared so a new decline starts clean.
      declineNoteDismissed: undefined,
      updatedAt: now,
    });

    const partnerId = match.user1Id === user._id ? match.user2Id : match.user1Id;
    const name = await ctx.db.get(match.nameId);
    const proposerName = user.name ?? 'Your partner';

    await ctx.scheduler.runAfter(0, internal.notifications.sendPushNotification, {
      userId: partnerId,
      title: `${proposerName} proposed a name`,
      body: name ? `What do you think about ${nameLabel(name)}?` : 'Open Bambino to see it.',
      data: { type: 'proposal', matchId: args.matchId },
    });

    return { success: true as const };
  },
});

export const respondToProposal = mutation({
  args: {
    matchId: v.id('matches'),
    accept: v.boolean(),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.message !== undefined && args.message.length > 200) {
      throw convexError('MESSAGE_TOO_LONG', 'Message must be 200 characters or fewer');
    }

    const user = await getCurrentUserOrThrow(ctx);

    const match = await ctx.db.get(args.matchId);
    if (!match) {
      throw convexError('MATCH_NOT_FOUND', 'Match not found');
    }

    assertCurrentPartner(user, match);

    if (match.proposalStatus !== 'pending') {
      throw convexError('NO_PENDING_PROPOSAL', 'No pending proposal on this match');
    }

    if (match.proposedBy === user._id) {
      throw convexError('CANNOT_RESPOND_OWN_PROPOSAL', 'Cannot respond to your own proposal');
    }

    const now = Date.now();

    // Accepting a proposal is Premium (George, #686). Premium is shared by a
    // couple, so this only bites on proposals made before proposing needed it.
    if (args.accept) {
      const premiumStatus = await getEffectivePremiumStatusHelper(ctx, user._id);
      if (!premiumStatus.isPremium) {
        throw convexError('PREMIUM_REQUIRED', 'Accepting a proposal requires Bambino Premium');
      }
    }

    if (args.accept) {
      if (user.partnerId) {
        const partnerMatches = await getPartnershipMatches(ctx, user._id, user.partnerId);
        for (const m of partnerMatches) {
          if (m._id !== args.matchId && m.isChosen) {
            await ctx.db.patch(m._id, {
              isChosen: false,
              updatedAt: now,
            });
          }
        }
      }

      await ctx.db.patch(args.matchId, {
        proposalStatus: 'accepted',
        respondedAt: now,
        isChosen: true,
        updatedAt: now,
      });

      if (match.proposedBy) {
        const name = await ctx.db.get(match.nameId);
        const responderName = user.name ?? 'Your partner';

        await ctx.scheduler.runAfter(0, internal.notifications.sendPushNotification, {
          userId: match.proposedBy,
          title: `${responderName} accepted your proposal`,
          body: name ? `${nameLabel(name)} it is.` : "You've agreed on a name.",
          data: { type: 'proposal_accepted', matchId: args.matchId },
        });
      }
    } else {
      await ctx.db.patch(args.matchId, {
        proposalStatus: 'declined',
        respondedAt: now,
        declineMessage: args.message,
        updatedAt: now,
      });

      // Notify the proposer their proposal was declined — the accept path
      // already notifies; decline previously sent nothing, so the proposer
      // got no signal at all.
      if (match.proposedBy) {
        const name = await ctx.db.get(match.nameId);
        const responderName = user.name ?? 'Your partner';
        // Signal that a note exists (nudging the proposer into the app to read
        // it) without putting the raw, unmoderated message on the lock screen —
        // the note + Report affordance both live in the match detail sheet.
        const hasNote = !!args.message?.trim();
        const subject = name ? name.name : 'your suggestion';

        await ctx.scheduler.runAfter(0, internal.notifications.sendPushNotification, {
          userId: match.proposedBy,
          title: `${responderName} declined your proposal`,
          body: hasNote
            ? `They passed on ${subject} and left a note.`
            : `They passed on ${subject}.`,
          data: { type: 'proposal_declined', matchId: args.matchId },
        });
      }
    }

    return { success: true };
  },
});

export const withdrawProposal = mutation({
  args: {
    matchId: v.id('matches'),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);

    const match = await ctx.db.get(args.matchId);
    if (!match) {
      throw convexError('MATCH_NOT_FOUND', 'Match not found');
    }

    if (match.proposedBy !== user._id) {
      throw convexError('NOT_PROPOSER', 'Only the proposer can withdraw');
    }

    if (match.proposalStatus !== 'pending') {
      throw convexError('PROPOSAL_NOT_PENDING', 'Proposal is not pending');
    }

    await ctx.db.patch(args.matchId, {
      proposedBy: undefined,
      proposedAt: undefined,
      proposalMessage: undefined,
      proposalStatus: undefined,
      respondedAt: undefined,
      declineMessage: undefined,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

export const deleteMatch = mutation({
  args: {
    matchId: v.id('matches'),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);

    const match = await ctx.db.get(args.matchId);
    if (!match) {
      throw convexError('MATCH_NOT_FOUND', 'Match not found');
    }

    assertCurrentPartner(user, match);

    await ctx.db.delete(args.matchId);

    return { success: true };
  },
});

// Intentionally bypasses FREE_TIER_VISIBLE_MATCHES. These three queries
// (getPendingProposal, getLatestDeclinedProposal, getChosenName) represent
// couple-level shared state — a decision already made together — not a
// browsable list. Hiding a proposal or chosen name from a free participant
// would read as a bug, not a paywall. Premium is matches-list access only.
export const getPendingProposal = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return null;

    if (!user.partnerId) {
      return null;
    }

    const matches = await getPartnershipMatches(ctx, user._id, user.partnerId);
    const pendingMatch = matches.find((m) => m.proposalStatus === 'pending');

    if (!pendingMatch) {
      return null;
    }

    const name = await ctx.db.get(pendingMatch.nameId);
    const proposer = pendingMatch.proposedBy ? await ctx.db.get(pendingMatch.proposedBy) : null;

    return {
      ...pendingMatch,
      name,
      proposerName: proposer?.name ?? 'Your partner',
      isCurrentUserProposer: pendingMatch.proposedBy === user._id,
    };
  },
});

// The proposer's declined-note banner. Returns their MOST RECENT proposal (by
// proposedAt) only when it was declined with a non-empty note and the proposer
// hasn't dismissed it. Keying on the latest proposal means making a newer
// proposal automatically supersedes this (the "Waiting for response" banner
// takes over) and there's only ever one to show. Older declined notes remain
// in each card's detail sheet. Distinct from the legacy getDeclinedProposal
// stub below: dismissing here hides the banner but keeps the Rejected tag and
// the note (both persist until the name is re-proposed).
export const getLatestDeclinedProposal = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user || !user.partnerId) return null;

    const matches = await getPartnershipMatches(ctx, user._id, user.partnerId);

    // The latest proposal *I* made, by proposedAt.
    let latest: Doc<'matches'> | null = null;
    for (const m of matches) {
      if (m.proposedBy !== user._id || m.proposedAt === undefined) continue;
      if (!latest || m.proposedAt > (latest.proposedAt ?? 0)) latest = m;
    }

    const note = latest?.declineMessage?.trim();
    if (!latest || latest.proposalStatus !== 'declined' || latest.declineNoteDismissed || !note) {
      return null;
    }

    const name = await ctx.db.get(latest.nameId);
    const decliner = await ctx.db.get(getOtherUserId(latest, user._id));

    return {
      matchId: latest._id,
      name,
      declineMessage: note,
      declinerName: decliner?.name ?? 'Your partner',
    };
  },
});

// Dismiss the declined-note banner: hides the banner only. The Rejected tag and
// the detail-sheet note stay until the name is re-proposed (which resets this).
// Auth-gated + partnership-checked like every other match write.
export const dismissDeclinedNote = mutation({
  args: { matchId: v.id('matches') },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);

    const match = await ctx.db.get(args.matchId);
    if (!match) {
      throw convexError('MATCH_NOT_FOUND', 'Match not found');
    }

    assertCurrentPartner(user, match);

    await ctx.db.patch(args.matchId, {
      declineNoteDismissed: true,
      updatedAt: Date.now(),
    });

    return { success: true as const };
  },
});

// Retained for backward-compatibility with older app builds only. The
// declined-proposal banner is retired in favor of the persistent "Rejected"
// tag on the match card, so current clients no longer call these. They return
// inert values so a build pinned to this API degrades gracefully (shows no
// banner) instead of erroring on a missing function when prod redeploys.
// Safe to delete once those builds have aged out.
export const getDeclinedProposal = query({
  args: {},
  handler: async () => null,
});

export const dismissDeclinedProposal = mutation({
  args: { matchId: v.id('matches') },
  handler: async () => ({ success: true as const }),
});

export const getChosenName = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return null;

    if (!user.partnerId) {
      return null;
    }

    const matches = await getPartnershipMatches(ctx, user._id, user.partnerId);
    const chosenMatch = matches.find((m) => m.isChosen);

    if (!chosenMatch) {
      return null;
    }

    const name = await ctx.db.get(chosenMatch.nameId);

    return {
      ...chosenMatch,
      name,
    };
  },
});

// Clear the partnership's chosen name (#item5). Returns the match to a clean
// "matched" row — any lingering proposal state is wiped so it can be proposed
// again fresh — and notifies the partner that the agreed name was cleared.
export const clearChosenName = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrThrow(ctx);

    if (!user.partnerId) {
      throw convexError('NO_PARTNER_LINKED', 'No partner linked');
    }

    const matches = await getPartnershipMatches(ctx, user._id, user.partnerId);
    const chosenMatch = matches.find((m) => m.isChosen);

    // Idempotent: nothing chosen is a no-op, not an error.
    if (!chosenMatch) {
      return { success: true as const };
    }

    const now = Date.now();
    await ctx.db.patch(chosenMatch._id, {
      isChosen: false,
      proposedBy: undefined,
      proposedAt: undefined,
      proposalMessage: undefined,
      proposalStatus: undefined,
      respondedAt: undefined,
      declineMessage: undefined,
      updatedAt: now,
    });

    const partnerId = getOtherUserId(chosenMatch, user._id);
    const name = await ctx.db.get(chosenMatch.nameId);
    const actorName = user.name ?? 'Your partner';

    await ctx.scheduler.runAfter(0, internal.notifications.sendPushNotification, {
      userId: partnerId,
      title: `${actorName} cleared your chosen name`,
      body: name
        ? `${nameLabel(name)} is no longer set as chosen.`
        : 'Your chosen name was cleared.',
      data: { type: 'chosen_cleared', matchId: chosenMatch._id },
    });

    return { success: true as const };
  },
});
