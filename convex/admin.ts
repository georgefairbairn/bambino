import { v } from 'convex/values';
import { internalMutation, internalQuery, MutationCtx } from './_generated/server';
import { Doc, Id } from './_generated/dataModel';
import { generateUniqueShareCode } from './partners';

// All admin utilities are internal functions.
// Run via: npx convex run admin:<functionName> '{"arg": "value"}'

export const getUser = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();

    if (!user) return { error: 'User not found' };

    const partnerName = user.partnerId ? ((await ctx.db.get(user.partnerId))?.name ?? null) : null;

    const selectionCounts = {
      likes: (
        await ctx.db
          .query('selections')
          .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'like'))
          .collect()
      ).length,
      rejects: (
        await ctx.db
          .query('selections')
          .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'reject'))
          .collect()
      ).length,
    };

    return { ...user, partnerName, selectionCounts };
  },
});

export const resetUserToFree = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();

    if (!user) return { error: 'User not found' };

    await ctx.db.patch(user._id, {
      isPremium: undefined,
      purchasedAt: undefined,
      premiumRevokedAt: undefined,
      partnerId: undefined,
      updatedAt: Date.now(),
    });

    return { success: true, userId: user._id };
  },
});

export const grantPremium = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();

    if (!user) return { error: 'User not found' };

    await ctx.db.patch(user._id, {
      isPremium: true,
      purchasedAt: Date.now(),
      premiumRevokedAt: undefined,
      updatedAt: Date.now(),
    });

    return { success: true, userId: user._id };
  },
});

export const simulateGracePeriod = internalMutation({
  args: {
    email: v.string(),
    hoursRemaining: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();

    if (!user) return { error: 'User not found' };

    const hours = args.hoursRemaining ?? 12;
    const gracePeriodMs = 24 * 60 * 60 * 1000;
    const revokedAt = Date.now() - (gracePeriodMs - hours * 60 * 60 * 1000);

    await ctx.db.patch(user._id, {
      isPremium: undefined,
      purchasedAt: undefined,
      premiumRevokedAt: revokedAt,
      partnerId: undefined,
      updatedAt: Date.now(),
    });

    return { success: true, expiresIn: `${hours}h` };
  },
});

export const clearSelections = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();

    if (!user) return { error: 'User not found' };

    const selections = await ctx.db
      .query('selections')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    for (const sel of selections) {
      await ctx.db.delete(sel._id);
    }

    const matches = [
      ...(await ctx.db
        .query('matches')
        .withIndex('by_user1', (q) => q.eq('user1Id', user._id))
        .collect()),
      ...(await ctx.db
        .query('matches')
        .withIndex('by_user2', (q) => q.eq('user2Id', user._id))
        .collect()),
    ];

    for (const match of matches) {
      await ctx.db.delete(match._id);
    }

    return { success: true, deletedSelections: selections.length, deletedMatches: matches.length };
  },
});

export const linkUsers = internalMutation({
  args: { email1: v.string(), email2: v.string() },
  handler: async (ctx, args) => {
    const user1 = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email1))
      .unique();
    const user2 = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email2))
      .unique();

    if (!user1) return { error: `User not found: ${args.email1}` };
    if (!user2) return { error: `User not found: ${args.email2}` };

    const now = Date.now();
    await ctx.db.patch(user1._id, { partnerId: user2._id, updatedAt: now });
    await ctx.db.patch(user2._id, { partnerId: user1._id, updatedAt: now });

    return { success: true };
  },
});

// Audits the names table — counts total, with-rank, without-rank, plus a
// sample of 10 orphan names (names whose direct gender has zero popularity
// records). Paginated so it doesn't blow Convex's 32k document read limit.
//
// Run repeatedly with the returned `continueCursor` until isDone=true:
//   npx convex run admin:auditNamesPage --prod '{}'
//   npx convex run admin:auditNamesPage --prod '{"cursor":"<value>"}'
// Each page processes 1000 names. The script wrapper accumulates totals.
export const auditNamesPage = internalQuery({
  args: {
    cursor: v.optional(v.string()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const pageSize = args.pageSize ?? 1000;
    const result = await ctx.db
      .query('names')
      .paginate({ numItems: pageSize, cursor: (args.cursor as string | null) ?? null });

    let withRank = 0;
    let withoutRank = 0;
    const orphanSamples: { name: string; gender: string }[] = [];

    for (const n of result.page) {
      if (n.currentRank !== undefined && n.currentRank !== null) {
        withRank++;
      } else {
        withoutRank++;
      }

      if (orphanSamples.length < 10) {
        // Use the indexed lookup to check for any popularity record (M or F).
        // Cheap: at most 2 indexed reads per name in the sample.
        const ssaGender = n.gender === 'male' ? 'M' : n.gender === 'female' ? 'F' : null;
        let hasAny = false;
        if (ssaGender) {
          const hit = await ctx.db
            .query('namePopularity')
            .withIndex('by_name_gender', (q) => q.eq('name', n.name).eq('gender', ssaGender))
            .first();
          hasAny = hit !== null;
        } else {
          const m = await ctx.db
            .query('namePopularity')
            .withIndex('by_name_gender', (q) => q.eq('name', n.name).eq('gender', 'M'))
            .first();
          const f = await ctx.db
            .query('namePopularity')
            .withIndex('by_name_gender', (q) => q.eq('name', n.name).eq('gender', 'F'))
            .first();
          hasAny = m !== null || f !== null;
        }

        if (!hasAny) {
          orphanSamples.push({ name: n.name, gender: n.gender });
        }
      }
    }

    return {
      processed: result.page.length,
      withRank,
      withoutRank,
      orphanSamples,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

// Returns popularity-table coverage stats by checking the index across
// representative years (1900, 1925, 1950, 1975, 2000, 2023). For each year,
// counts how many distinct names have at least one record (sampled via take).
// This avoids a full table scan; gives a rough but actionable picture.
export const auditPopularityYears = internalQuery({
  args: {},
  handler: async (ctx) => {
    const sampleYears = [1900, 1925, 1950, 1975, 2000, 2010, 2020, 2023];
    const perYear: { year: number; recordsTaken: number; topRank: number; bottomRank: number }[] =
      [];

    for (const year of sampleYears) {
      const records = await ctx.db
        .query('namePopularity')
        .withIndex('by_year_gender', (q) => q.eq('year', year))
        .take(20000);

      if (records.length === 0) {
        perYear.push({ year, recordsTaken: 0, topRank: 0, bottomRank: 0 });
        continue;
      }

      const ranks = records.map((r) => r.rank).sort((a, b) => a - b);
      perYear.push({
        year,
        recordsTaken: records.length,
        topRank: ranks[0] ?? 0,
        bottomRank: ranks[ranks.length - 1] ?? 0,
      });
    }

    return { perYear };
  },
});

// Seeds two demo accounts with partner link + matches + a pending proposal so
// App Review sees a fully-populated app. Idempotent: running twice will not
// double-seed or create duplicate selections.
type SeedDemoArgs = { reviewerEmail: string; partnerEmail: string; grantPremium?: boolean };

async function seedDemo(ctx: MutationCtx, args: SeedDemoArgs) {
  const reviewer = await ctx.db
    .query('users')
    .withIndex('by_email', (q) => q.eq('email', args.reviewerEmail))
    .unique();
  const partner = await ctx.db
    .query('users')
    .withIndex('by_email', (q) => q.eq('email', args.partnerEmail))
    .unique();

  if (!reviewer) return { error: `Reviewer not found: ${args.reviewerEmail}` };
  if (!partner) return { error: `Partner not found: ${args.partnerEmail}` };

  const now = Date.now();

  // 1. Link as partners and set display names. Premium is off by default so
  //    the reviewer lands on the free experience: their first match visible,
  //    the rest blurred behind the paywall, and a sandbox purchase available
  //    to unlock them. Premium on EITHER side is shared with the partner via
  //    getEffectivePremiumStatus, so both must be cleared together.
  const premium = args.grantPremium === true;
  await ctx.db.patch(reviewer._id, {
    partnerId: partner._id,
    name: 'Sam',
    nameConfirmed: true,
    isPremium: premium,
    purchasedAt: premium ? now : undefined,
    premiumRevokedAt: undefined,
    updatedAt: now,
  });
  await ctx.db.patch(partner._id, {
    partnerId: reviewer._id,
    name: 'Alex',
    nameConfirmed: true,
    isPremium: premium,
    purchasedAt: premium ? now : undefined,
    premiumRevokedAt: undefined,
    updatedAt: now,
  });

  // 2. Pick popular names from the seeded names table.
  // Mutual likes (both like → match): 8 names
  // Reviewer-only likes: 12 names (no match)
  // Partner-only likes: 12 names (no match)
  // Reviewer rejects: 8 names
  const mutualLikeNames = ['Olivia', 'Emma', 'Liam', 'Noah', 'Charlotte', 'Sophia', 'Mia', 'Lucas'];
  const reviewerOnlyLikes = [
    'Ava',
    'Isabella',
    'Amelia',
    'Harper',
    'Evelyn',
    'Abigail',
    'Emily',
    'Elizabeth',
    'Mila',
    'Ella',
    'Avery',
    'Sofia',
  ];
  const partnerOnlyLikes = [
    'Benjamin',
    'Henry',
    'Alexander',
    'William',
    'James',
    'Mason',
    'Ethan',
    'Logan',
    'Aiden',
    'Daniel',
    'Owen',
    'Samuel',
  ];
  const reviewerRejects = [
    'Aaron',
    'Adam',
    'Adrian',
    'Aidan',
    'Andrew',
    'Anthony',
    'Brandon',
    'Caleb',
  ];

  async function findName(name: string) {
    return ctx.db
      .query('names')
      .withIndex('by_name', (q) => q.eq('name', name))
      .first();
  }

  async function upsertSelection(
    userId: Id<'users'>,
    nameId: Id<'names'>,
    selectionType: 'like' | 'reject',
  ) {
    const existing = await ctx.db
      .query('selections')
      .withIndex('by_user_name', (q) => q.eq('userId', userId).eq('nameId', nameId))
      .unique();

    if (existing) {
      if (existing.selectionType === selectionType) return;
      await ctx.db.patch(existing._id, { selectionType, updatedAt: Date.now() });
      return;
    }

    const nameDoc = await ctx.db.get(nameId);
    const ts = Date.now();
    await ctx.db.insert('selections', {
      userId,
      nameId,
      selectionType,
      origin: nameDoc?.origin,
      gender: nameDoc?.gender,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  let foundMutual = 0;
  let foundReviewerOnly = 0;
  let foundPartnerOnly = 0;
  let foundRejects = 0;
  let matchesCreated = 0;

  for (const n of mutualLikeNames) {
    const name = await findName(n);
    if (!name) continue;
    foundMutual++;
    await upsertSelection(reviewer._id, name._id, 'like');
    await upsertSelection(partner._id, name._id, 'like');
  }

  for (const n of reviewerOnlyLikes) {
    const name = await findName(n);
    if (!name) continue;
    foundReviewerOnly++;
    await upsertSelection(reviewer._id, name._id, 'like');
  }

  for (const n of partnerOnlyLikes) {
    const name = await findName(n);
    if (!name) continue;
    foundPartnerOnly++;
    await upsertSelection(partner._id, name._id, 'like');
  }

  for (const n of reviewerRejects) {
    const name = await findName(n);
    if (!name) continue;
    foundRejects++;
    await upsertSelection(reviewer._id, name._id, 'reject');
  }

  // 3. Create matches for the mutual likes (canonical user ordering)
  const [u1, u2] =
    reviewer._id < partner._id ? [reviewer._id, partner._id] : [partner._id, reviewer._id];

  for (const n of mutualLikeNames) {
    const name = await findName(n);
    if (!name) continue;

    const existing = await ctx.db
      .query('matches')
      .withIndex('by_name_users', (q) =>
        q.eq('nameId', name._id).eq('user1Id', u1).eq('user2Id', u2),
      )
      .unique();
    if (existing) continue;

    const ts = Date.now();
    await ctx.db.insert('matches', {
      nameId: name._id,
      user1Id: u1,
      user2Id: u2,
      matchedAt: ts,
      createdAt: ts,
      updatedAt: ts,
    });
    matchesCreated++;
  }

  // 4. Mark first two matches as favorites with notes (visual variety)
  const allMatches = await ctx.db
    .query('matches')
    .withIndex('by_user1_user2', (q) => q.eq('user1Id', u1).eq('user2Id', u2))
    .collect();

  const sortedMatches = allMatches.sort((a, b) => a.matchedAt - b.matchedAt);
  if (sortedMatches[0]) {
    await ctx.db.patch(sortedMatches[0]._id, {
      isFavorite: true,
      notes: 'Love this one, strong and classic.',
      rank: 1,
      updatedAt: Date.now(),
    });
  }
  if (sortedMatches[1]) {
    await ctx.db.patch(sortedMatches[1]._id, {
      isFavorite: true,
      rank: 2,
      updatedAt: Date.now(),
    });
  }

  // 5. Create a pending proposal from partner → reviewer on the third match
  if (sortedMatches[2]) {
    const proposalTarget = sortedMatches[2];
    // Only set if not already proposed (idempotent)
    if (!proposalTarget.proposedBy) {
      await ctx.db.patch(proposalTarget._id, {
        proposedBy: partner._id,
        proposedAt: Date.now(),
        proposalMessage: 'What do you think about this one?',
        proposalStatus: 'pending',
        updatedAt: Date.now(),
      });
    }
  }

  return {
    success: true,
    reviewer: { id: reviewer._id, email: reviewer.email, name: reviewer.name },
    partner: { id: partner._id, email: partner.email, name: partner.name },
    counts: {
      mutualLikes: foundMutual,
      reviewerOnlyLikes: foundReviewerOnly,
      partnerOnlyLikes: foundPartnerOnly,
      reviewerRejects: foundRejects,
      matchesCreated,
      totalMatches: sortedMatches.length,
    },
  };
}

export const seedAppReviewDemo = internalMutation({
  args: {
    reviewerEmail: v.string(),
    partnerEmail: v.string(),
    // Defaults to FALSE as of 1.1.0. Premium used to be required to reach
    // Matches at all, so the reviewer had to be granted it. Now matches are
    // free (the first one) and premium buys the rest plus proposing — so a
    // premium reviewer would never see the paywall and, more importantly,
    // could not test the in-app purchase, which Apple requires.
    grantPremium: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => seedDemo(ctx, args),
});

const APP_REVIEW_REVIEWER = 'appreview@bambinobaby.xyz';
const APP_REVIEW_PARTNER = 'appreview-partner@bambinobaby.xyz';
const APP_REVIEW_IAP = 'appreview-iap@bambinobaby.xyz';

// Puts the three App Review accounts back to a known state before a review:
// wipes whatever previous reviewers did (swipes, matches, proposals, partner
// links, sandbox premium, filters, one-time nudges), then re-seeds the
// reviewer/partner pair via seedDemo. The IAP account is left fresh, free and
// unlinked so the purchase flow can be tested from scratch.
//
//   npx convex run admin:resetAppReviewDemo --prod '{}'
//
// Also runnable from GitHub: Actions → Reset App Review demo accounts.
export const resetAppReviewDemo = internalMutation({
  args: {},
  handler: async (ctx) => {
    const emails = [APP_REVIEW_REVIEWER, APP_REVIEW_PARTNER, APP_REVIEW_IAP];
    const users: Doc<'users'>[] = [];
    for (const email of emails) {
      const user = await ctx.db
        .query('users')
        .withIndex('by_email', (q) => q.eq('email', email))
        .unique();
      if (!user) return { error: `Demo account not found: ${email}` };
      users.push(user);
    }
    const demoIds = new Set(users.map((u) => u._id));

    const deletedMatchIds = new Set<Id<'matches'>>();
    let deletedSelections = 0;
    for (const user of users) {
      const selections = await ctx.db
        .query('selections')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
      for (const sel of selections) await ctx.db.delete(sel._id);
      deletedSelections += selections.length;

      const matches = [
        ...(await ctx.db
          .query('matches')
          .withIndex('by_user1', (q) => q.eq('user1Id', user._id))
          .collect()),
        ...(await ctx.db
          .query('matches')
          .withIndex('by_user2', (q) => q.eq('user2Id', user._id))
          .collect()),
      ];
      for (const match of matches) {
        if (deletedMatchIds.has(match._id)) continue;
        await ctx.db.delete(match._id);
        deletedMatchIds.add(match._id);
      }

      // Clear any share-code lockout from a reviewer mistyping codes.
      const attempts = await ctx.db
        .query('shareCodeAttempts')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
      for (const row of attempts) await ctx.db.delete(row._id);

      // A reviewer may have linked a demo account to some other account.
      if (user.partnerId && !demoIds.has(user.partnerId)) {
        const outsider = await ctx.db.get(user.partnerId);
        if (outsider?.partnerId === user._id) {
          await ctx.db.patch(outsider._id, { partnerId: undefined, updatedAt: Date.now() });
        }
      }

      await ctx.db.patch(user._id, {
        isPremium: undefined,
        purchasedAt: undefined,
        premiumRevokedAt: undefined,
        partnerId: undefined,
        genderFilter: undefined,
        originFilter: undefined,
        categoryFilter: undefined,
        originNone: undefined,
        categoryNone: undefined,
        hasOpenedFilters: undefined,
        filterNudgeShown: undefined,
        inviteNudgeShown: undefined,
        likedCount: 0,
        rejectedCount: 0,
        skippedCount: 0,
        lifetimeSwipeCount: 0,
        // A fresh daily allowance, so a reviewer never starts at the limit.
        swipeAllowanceDay: undefined,
        swipeAllowanceUsed: undefined,
        swipeBonusRemaining: undefined,
        linkBonusGranted: undefined,
        popularityCountry: undefined,
        updatedAt: Date.now(),
      });
    }

    const seeded = await seedDemo(ctx, {
      reviewerEmail: APP_REVIEW_REVIEWER,
      partnerEmail: APP_REVIEW_PARTNER,
    });

    // seedDemo inserts selections directly, so bring the stats counters in
    // line with what it wrote.
    for (const user of users) {
      const selections = await ctx.db
        .query('selections')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
      const count = (type: Doc<'selections'>['selectionType']) =>
        selections.filter((sel) => sel.selectionType === type).length;
      await ctx.db.patch(user._id, {
        likedCount: count('like'),
        rejectedCount: count('reject'),
        skippedCount: count('skip'),
        lifetimeSwipeCount: selections.length,
      });
    }

    return { deletedSelections, deletedMatches: deletedMatchIds.size, seeded };
  },
});

// Migrates any user whose share code is missing or not exactly 8 characters
// (legacy 6-char codes predate the #149 hardening) to a fresh, unique 8-char
// code. Users already on an 8-char code are left untouched, so this is safe to
// re-run. Pass {"dryRun":true} to preview which users would change first.
//
//   npx convex run admin:migrateShortShareCodes --prod '{"dryRun":true}'
//   npx convex run admin:migrateShortShareCodes --prod '{}'
export const migrateShortShareCodes = internalMutation({
  args: { dryRun: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? false;
    const users = await ctx.db.query('users').collect();

    const migrated: { email: string; oldCode: string | null; newCode: string | null }[] = [];

    for (const user of users) {
      const code = user.shareCode ?? null;
      if (code !== null && code.length === 8) continue;

      if (dryRun) {
        migrated.push({ email: user.email, oldCode: code, newCode: null });
        continue;
      }

      const newCode = await generateUniqueShareCode(ctx);
      await ctx.db.patch(user._id, { shareCode: newCode, updatedAt: Date.now() });
      migrated.push({ email: user.email, oldCode: code, newCode });
    }

    return { dryRun, scanned: users.length, migratedCount: migrated.length, migrated };
  },
});

export const unlinkUsers = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();

    if (!user) return { error: 'User not found' };
    if (!user.partnerId) return { error: 'User has no partner' };

    const partner = await ctx.db.get(user.partnerId);
    const now = Date.now();

    await ctx.db.patch(user._id, { partnerId: undefined, updatedAt: now });
    if (partner) {
      await ctx.db.patch(partner._id, { partnerId: undefined, updatedAt: now });
    }

    return { success: true };
  },
});

// Dev helper: set up the declined-note banner for a proposer so it can be
// tested end-to-end. Converts one existing match between the proposer and their
// partner into "proposed by <proposer>, then declined with a note" as the
// proposer's most recent proposal. Also clears any chosen name / pending
// proposal in the partnership, since both take banner precedence over the
// declined-note banner. Run:
//   npx convex run admin:seedDeclinedNoteDemo '{"proposerEmail":"george5793@gmail.com"}'
export const seedDeclinedNoteDemo = internalMutation({
  args: {
    proposerEmail: v.string(),
    // Optional: target a specific matched name; defaults to the first match.
    name: v.optional(v.string()),
    // Optional: the decline note; defaults to a realistic sample.
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const proposer = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.proposerEmail))
      .unique();
    if (!proposer) return { error: `Proposer not found: ${args.proposerEmail}` };
    if (!proposer.partnerId) return { error: `${args.proposerEmail} has no linked partner` };

    const partner = await ctx.db.get(proposer.partnerId);
    if (!partner) return { error: 'Partner record missing' };

    const [u1, u2] =
      proposer._id < partner._id ? [proposer._id, partner._id] : [partner._id, proposer._id];

    const matches = await ctx.db
      .query('matches')
      .withIndex('by_user1_user2', (q) => q.eq('user1Id', u1).eq('user2Id', u2))
      .collect();
    if (matches.length === 0) {
      return { error: 'No matches between these partners to convert. Create a match first.' };
    }

    const now = Date.now();
    const note =
      args.message ??
      'Not sure about this one, it reminds me of someone from school. Can we keep looking?';

    // Clear anything that would take banner precedence (chosen name / pending
    // proposal both hide the declined-note banner).
    let clearedChosen = 0;
    let clearedPending = 0;
    for (const m of matches) {
      if (m.isChosen) {
        await ctx.db.patch(m._id, { isChosen: false, updatedAt: now });
        clearedChosen++;
      }
      if (m.proposalStatus === 'pending') {
        await ctx.db.patch(m._id, {
          proposedBy: undefined,
          proposedAt: undefined,
          proposalMessage: undefined,
          proposalStatus: undefined,
          respondedAt: undefined,
          declineMessage: undefined,
          declineNoteDismissed: undefined,
          updatedAt: now,
        });
        clearedPending++;
      }
    }

    // Pick the target match (by name if provided, else the first one).
    let target = matches[0];
    if (!target) return { error: 'Proposer has no matches to seed a declined note on' };
    if (args.name) {
      for (const m of matches) {
        const nm = await ctx.db.get(m.nameId);
        if (nm?.name.toLowerCase() === args.name.toLowerCase()) {
          target = m;
          break;
        }
      }
    }

    // Make it the proposer's most recent proposal, declined with a note.
    await ctx.db.patch(target._id, {
      proposedBy: proposer._id,
      proposedAt: now,
      proposalMessage: 'What do you think of this one?',
      proposalStatus: 'declined',
      respondedAt: now,
      declineMessage: note,
      declineNoteDismissed: undefined,
      isChosen: false,
      updatedAt: now,
    });

    const nameDoc = await ctx.db.get(target.nameId);

    return {
      ok: true,
      proposer: proposer.email,
      proposerName: proposer.name,
      declinerName: partner.name,
      declinedName: nameDoc?.name,
      note,
      clearedChosen,
      clearedPending,
    };
  },
});

// One-off cleanup: delete every user EXCEPT the hardcoded demo/review accounts,
// cascading their selections, matches, share-code attempts, and feedback rate
// limits (mirrors users.deleteAccount). The demo allowlist is hardcoded so this
// can never nuke the App Review accounts. Clerk users are NOT touched — delete
// those separately in the Clerk dashboard.
export const deleteUsersExcept = internalMutation({
  args: {},
  handler: async (ctx) => {
    const KEEP = new Set([APP_REVIEW_REVIEWER, APP_REVIEW_PARTNER, APP_REVIEW_IAP]);

    const users = await ctx.db.query('users').collect();
    const now = Date.now();
    const deleted: string[] = [];
    const kept: string[] = [];

    for (const user of users) {
      if (KEEP.has(user.email)) {
        kept.push(user.email);
        continue;
      }

      // Unlink the partner this user points to.
      if (user.partnerId) {
        const partner = await ctx.db.get(user.partnerId);
        if (partner) {
          await ctx.db.patch(partner._id, { partnerId: undefined, updatedAt: now });
        }
      }
      // Unlink anyone pointing back at this user.
      const pointingBack = await ctx.db
        .query('users')
        .withIndex('by_partner_id', (q) => q.eq('partnerId', user._id))
        .collect();
      for (const p of pointingBack) {
        await ctx.db.patch(p._id, { partnerId: undefined, updatedAt: now });
      }

      // Delete all selections by this user.
      const selections = await ctx.db
        .query('selections')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
      for (const s of selections) await ctx.db.delete(s._id);

      // Delete all matches involving this user (both canonical sides).
      const m1 = await ctx.db
        .query('matches')
        .withIndex('by_user1', (q) => q.eq('user1Id', user._id))
        .collect();
      for (const m of m1) await ctx.db.delete(m._id);
      const m2 = await ctx.db
        .query('matches')
        .withIndex('by_user2', (q) => q.eq('user2Id', user._id))
        .collect();
      for (const m of m2) await ctx.db.delete(m._id);

      // Delete rate-limit bookkeeping rows keyed to this user.
      const attempts = await ctx.db
        .query('shareCodeAttempts')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
      for (const a of attempts) await ctx.db.delete(a._id);

      const limits = await ctx.db
        .query('feedbackRateLimits')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
      for (const l of limits) await ctx.db.delete(l._id);

      const nudges = await ctx.db
        .query('partnerNudges')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
      for (const n of nudges) await ctx.db.delete(n._id);

      // Delete the user record itself.
      await ctx.db.delete(user._id);
      deleted.push(user.email);
    }

    return { deletedCount: deleted.length, keptCount: kept.length, deleted, kept };
  },
});
