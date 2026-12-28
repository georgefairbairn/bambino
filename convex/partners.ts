import { v } from 'convex/values';
import { mutation, query, QueryCtx, MutationCtx } from './_generated/server';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { sanitizeImageUrl } from './validation';
import { convexError } from './errors';
import { LINK_BONUS_SWIPES } from './selections';

// 31-char alphabet with confusables (I/O/0/1) removed for readability when
// users dictate codes verbally. 31^8 ≈ 8.5e11 keyspace.
const SHARE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const SHARE_CODE_LENGTH = 8;
const SHARE_CODE_REGEX = new RegExp(`^[${SHARE_CODE_ALPHABET}]{${SHARE_CODE_LENGTH}}$`);

function generateShareCode(): string {
  const bytes = new Uint8Array(SHARE_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < SHARE_CODE_LENGTH; i++) {
    const byte = bytes[i] ?? 0;
    code += SHARE_CODE_ALPHABET.charAt(byte % SHARE_CODE_ALPHABET.length);
  }
  return code;
}

export async function generateUniqueShareCode(ctx: QueryCtx | MutationCtx): Promise<string> {
  // Loop is bounded in practice — collision probability with 8.5e11 keyspace
  // is vanishingly small even at millions of users. We cap iterations as a
  // safety net rather than letting it spin.
  for (let i = 0; i < 8; i++) {
    const code = generateShareCode();
    const existing = await ctx.db
      .query('users')
      .withIndex('by_share_code', (q) => q.eq('shareCode', code))
      .unique();
    if (!existing) return code;
  }
  throw convexError('SHARE_CODE_GENERATION_FAILED', 'Could not generate a unique share code');
}

async function getCurrentUserOrThrow(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw convexError('UNAUTHENTICATED', 'Not authenticated');
  }

  // #164: tolerant read — a stray duplicate clerkId row shouldn't throw and
  // break partner linking. createOrUpdateUser self-heals duplicates.
  const user = await ctx.db
    .query('users')
    .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
    .first();

  if (!user) {
    throw convexError('USER_NOT_FOUND', 'User not found');
  }

  return user;
}

// ---- Rate limiting ---------------------------------------------------------

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_ATTEMPTS = 10;
// Backoff schedule, indexed by lockoutCount. Last entry repeats.
const LOCKOUT_DURATIONS_MS = [
  1 * 60 * 1000, // 1 min
  5 * 60 * 1000, // 5 min
  30 * 60 * 1000, // 30 min
  60 * 60 * 1000, // 60 min
];

function rateLimitError(retryAfterMs: number) {
  const seconds = Math.ceil(retryAfterMs / 1000);
  const minutes = Math.ceil(seconds / 60);
  const message =
    seconds < 60
      ? `Too many attempts. Try again in ${seconds} seconds.`
      : `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
  // Carry retryAfterMs as structured data so the client can drive a countdown.
  return convexError('RATE_LIMITED', message, { retryAfterMs });
}

async function enforceRateLimit(ctx: MutationCtx, userId: Id<'users'>): Promise<void> {
  const now = Date.now();
  const record = await ctx.db
    .query('shareCodeAttempts')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .unique();

  if (record?.lockedUntil && now < record.lockedUntil) {
    throw rateLimitError(record.lockedUntil - now);
  }

  if (!record) {
    await ctx.db.insert('shareCodeAttempts', {
      userId,
      attempts: 1,
      windowStart: now,
      lockoutCount: 0,
    });
    return;
  }

  // Slide the window forward if it's expired.
  if (now - record.windowStart >= RATE_WINDOW_MS) {
    await ctx.db.patch(record._id, {
      attempts: 1,
      windowStart: now,
      lockedUntil: undefined,
    });
    return;
  }

  const newAttempts = record.attempts + 1;

  if (newAttempts > RATE_MAX_ATTEMPTS) {
    const nextLockoutCount = record.lockoutCount + 1;
    const lockoutMs =
      LOCKOUT_DURATIONS_MS[Math.min(nextLockoutCount - 1, LOCKOUT_DURATIONS_MS.length - 1)] ??
      60 * 60 * 1000;
    await ctx.db.patch(record._id, {
      attempts: newAttempts,
      lockoutCount: nextLockoutCount,
      lockedUntil: now + lockoutMs,
    });
    throw rateLimitError(lockoutMs);
  }

  await ctx.db.patch(record._id, { attempts: newAttempts });
}

async function resetRateLimit(ctx: MutationCtx, userId: Id<'users'>): Promise<void> {
  const record = await ctx.db
    .query('shareCodeAttempts')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .unique();
  if (record) {
    await ctx.db.delete(record._id);
  }
}

// ---- Code validation -------------------------------------------------------

function normalizeAndValidateCode(input: string): string | null {
  const normalized = input.toUpperCase().replace(/\s/g, '');
  return SHARE_CODE_REGEX.test(normalized) ? normalized : null;
}

// ---- Public queries / mutations -------------------------------------------

export const getPartnerInfo = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    // #164: tolerant read — see the linking helper above.
    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .first();

    if (!user) return null;

    let partner = null;
    if (user.partnerId) {
      const partnerDoc = await ctx.db.get(user.partnerId);
      if (partnerDoc) {
        partner = {
          _id: partnerDoc._id,
          name: partnerDoc.name,
          // #202: strip on read too, so a legacy non-Clerk URL stored before
          // write-validation existed can't leak the partner's IP/UA via <Image>.
          imageUrl: sanitizeImageUrl(partnerDoc.imageUrl),
        };
      }
    }

    return {
      shareCode: user.shareCode ?? null,
      partner,
      inviteNudgeShown: user.inviteNudgeShown === true,
      // The link bonus is once per account, so only promise it if it's unused.
      linkBonusAvailable: user.linkBonusGranted !== true,
    };
  },
});

/**
 * Auth-gated, rate-limited preview lookup. Replaces the old public
 * `getUserByShareCode` query — anonymous probing is no longer possible
 * (#150). A mutation rather than a query so the rate-limit counter
 * increments transactionally.
 *
 * Returns the partner's display name only; image is fetched after a
 * successful link via getPartnerInfo. Errors are returned as discriminated
 * objects rather than thrown so the UI can render specific messages.
 */
export const previewPartnerByCode = mutation({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);
    await enforceRateLimit(ctx, user._id);

    const normalizedCode = normalizeAndValidateCode(args.code);
    if (!normalizedCode) {
      return { error: 'invalid_format' as const };
    }

    const targetUser = await ctx.db
      .query('users')
      .withIndex('by_share_code', (q) => q.eq('shareCode', normalizedCode))
      .unique();

    if (!targetUser) {
      return { error: 'not_found' as const };
    }

    if (targetUser._id === user._id) {
      return { error: 'own_code' as const };
    }
    if (user.partnerId) {
      return { error: 'already_has_partner' as const };
    }
    if (targetUser.partnerId) {
      return { error: 'target_has_partner' as const };
    }

    return {
      name: targetUser.name ?? 'Bambino User',
      imageUrl: targetUser.imageUrl,
    };
  },
});

export const linkPartner = mutation({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);
    await enforceRateLimit(ctx, user._id);

    const normalizedCode = normalizeAndValidateCode(args.code);
    if (!normalizedCode) {
      throw convexError(
        'INVALID_SHARE_CODE',
        "That code doesn't look right. Codes are 8 letters and numbers.",
      );
    }

    const targetUser = await ctx.db
      .query('users')
      .withIndex('by_share_code', (q) => q.eq('shareCode', normalizedCode))
      .unique();

    if (!targetUser) {
      throw convexError('CODE_NOT_FOUND', 'No one has that code. Check it and try again.');
    }

    if (targetUser._id === user._id) {
      throw convexError(
        'CANNOT_LINK_SELF',
        "That's your own code. Enter your partner's code instead.",
      );
    }

    if (user.partnerId) {
      throw convexError('PARTNER_ALREADY_LINKED', 'You already have a partner linked');
    }

    if (targetUser.partnerId) {
      throw convexError(
        'TARGET_ALREADY_HAS_PARTNER',
        'That person is already linked with someone else.',
      );
    }

    if (user.nameConfirmed !== true) {
      return { error: 'NAME_NOT_CONFIRMED' as const };
    }

    const now = Date.now();

    const userIsPremium = user.isPremium === true;
    const targetIsPremium = targetUser.isPremium === true;

    // Burn the target's share code on successful link — the code that just
    // worked has been seen by the calling user, so rotate it for safety.
    const newTargetCode = await generateUniqueShareCode(ctx);

    // One-off link bonus (#394): each account gets it the first time it
    // links, so unlinking and relinking can't farm swipes.
    const userGetsBonus = user.linkBonusGranted !== true;
    const targetGetsBonus = targetUser.linkBonusGranted !== true;

    await ctx.db.patch(user._id, {
      partnerId: targetUser._id,
      linkCelebration: {
        partnerId: targetUser._id,
        bonusSwipes: userGetsBonus ? LINK_BONUS_SWIPES : 0,
      },
      updatedAt: now,
      ...(userGetsBonus
        ? {
            linkBonusGranted: true,
            swipeBonusRemaining: (user.swipeBonusRemaining ?? 0) + LINK_BONUS_SWIPES,
          }
        : {}),
    });

    await ctx.db.patch(targetUser._id, {
      partnerId: user._id,
      shareCode: newTargetCode,
      linkCelebration: {
        partnerId: user._id,
        bonusSwipes: targetGetsBonus ? LINK_BONUS_SWIPES : 0,
      },
      updatedAt: now,
      ...(targetGetsBonus
        ? {
            linkBonusGranted: true,
            swipeBonusRemaining: (targetUser.swipeBonusRemaining ?? 0) + LINK_BONUS_SWIPES,
          }
        : {}),
    });

    if (targetIsPremium && user.premiumRevokedAt) {
      await ctx.db.patch(user._id, { premiumRevokedAt: undefined });
    }
    if (userIsPremium && targetUser.premiumRevokedAt) {
      await ctx.db.patch(targetUser._id, { premiumRevokedAt: undefined });
    }

    // Backfill matches: any name both users have already liked becomes a
    // match (#157). Without this, partners who swiped pre-link would see
    // zero matches and assume the feature is broken. Inline for now —
    // typical pre-link queues are small (tens of names).
    const userLikes = await ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'like'))
      .collect();
    const targetLikes = await ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', targetUser._id).eq('selectionType', 'like'))
      .collect();

    const userLikedNameIds = new Set(userLikes.map((s) => s.nameId));
    const overlap = targetLikes.filter((s) => userLikedNameIds.has(s.nameId));

    const [u1, u2] =
      user._id < targetUser._id ? [user._id, targetUser._id] : [targetUser._id, user._id];

    for (const sel of overlap) {
      // Defensive: #158 deletes matches on unlink, but a stale row from a
      // data corruption / migration scenario could exist. Skip rather than
      // duplicate.
      const existing = await ctx.db
        .query('matches')
        .withIndex('by_name_users', (q) =>
          q.eq('nameId', sel.nameId).eq('user1Id', u1).eq('user2Id', u2),
        )
        .unique();
      if (existing) continue;

      await ctx.db.insert('matches', {
        nameId: sel.nameId,
        user1Id: u1,
        user2Id: u2,
        matchedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Tell the code's owner their partner has arrived. They shared the code
    // and left; without this they only find out next time they happen to
    // open the app.
    const joinerName = user.name ?? 'Your partner';
    await ctx.scheduler.runAfter(0, internal.notifications.sendPushNotification, {
      userId: targetUser._id,
      title: `${joinerName} joined you on Bambino`,
      body:
        overlap.length > 0
          ? `You already have ${overlap.length} ${overlap.length === 1 ? 'match' : 'matches'}.`
          : 'Names you both like will show up as matches.',
      data: { type: 'partner_linked' },
    });

    // Successful link — reset the attacker counter for this user.
    await resetRateLimit(ctx, user._id);

    return { success: true, bonusSwipes: userGetsBonus ? LINK_BONUS_SWIPES : 0 };
  },
});

/** Lets the user explicitly mint a fresh share code (e.g. if they shared
 *  it with the wrong person). #149 acceptance. */
export const regenerateShareCode = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrThrow(ctx);

    if (user.partnerId) {
      throw convexError(
        'PARTNER_ALREADY_LINKED',
        'You already have a partner, so the share code is no longer needed',
      );
    }

    const newCode = await generateUniqueShareCode(ctx);
    await ctx.db.patch(user._id, {
      shareCode: newCode,
      updatedAt: Date.now(),
    });
    return { shareCode: newCode };
  },
});

export const unlinkPartner = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrThrow(ctx);

    if (!user.partnerId) {
      throw convexError('NO_PARTNER_LINKED', 'No partner linked');
    }

    const partner = await ctx.db.get(user.partnerId);
    const now = Date.now();

    if (partner) {
      const userIsPremium = user.isPremium === true;
      const partnerIsPremium = partner.isPremium === true;

      if (userIsPremium && !partnerIsPremium) {
        await ctx.db.patch(partner._id, { premiumRevokedAt: now });
      } else if (partnerIsPremium && !userIsPremium) {
        await ctx.db.patch(user._id, { premiumRevokedAt: now });
      }
    }

    // Delete every match row between this pair. Keeping them creates two
    // problems on re-link: (1) stale isFavorite/notes/isChosen reappear,
    // (2) recordSelection's by_name_users lookup finds the orphan and
    // suppresses the match toast on a re-like (#158).
    const [u1, u2] =
      user._id < user.partnerId ? [user._id, user.partnerId] : [user.partnerId, user._id];
    const partnerMatches = await ctx.db
      .query('matches')
      .withIndex('by_user1_user2', (q) => q.eq('user1Id', u1).eq('user2Id', u2))
      .collect();
    for (const m of partnerMatches) {
      await ctx.db.delete(m._id);
    }

    await ctx.db.patch(user._id, {
      partnerId: undefined,
      linkCelebration: undefined,
      updatedAt: now,
    });

    if (partner) {
      await ctx.db.patch(partner._id, {
        partnerId: undefined,
        linkCelebration: undefined,
        updatedAt: now,
      });
    }

    return { success: true };
  },
});

/**
 * The "You're linked" celebration this user hasn't seen yet, or null. Set on
 * both partners by linkPartner, so the code's owner sees it too the next time
 * they open the app.
 */
export const getLinkCelebration = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
      .first();
    const pending = user?.linkCelebration;
    if (!user || !pending || pending.partnerId !== user.partnerId) return null;
    const partner = await ctx.db.get(pending.partnerId);
    if (!partner) return null;
    return {
      partnerName: partner.name ?? null,
      partnerImageUrl: sanitizeImageUrl(partner.imageUrl) ?? null,
      bonusSwipes: pending.bonusSwipes,
      // Premium is shared, so a partner who bought it gives this user it too.
      partnerHasPremium: partner.isPremium === true && user.isPremium !== true,
    };
  },
});

export const dismissLinkCelebration = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrThrow(ctx);
    if (user.linkCelebration) {
      await ctx.db.patch(user._id, { linkCelebration: undefined });
    }
    return null;
  },
});
