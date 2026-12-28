import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { BUILD_ID } from './buildInfo';
import { FREE_DAILY_SWIPE_ALLOWANCE } from './selections';
import { popularityCountryValidator } from './countries';

// Test hooks for the Maestro E2E gate (#502). They only work on the shared dev
// deployment the e2e-test profile uses (Convex sets CONVEX_CLOUD_URL for every
// function, so production can never match) and only for Clerk test accounts
// (+clerk_test emails, which only exist on Clerk development instances).
// Maestro calls them over Convex's HTTP API, so they take the account's email
// rather than an auth token.

/** Deployments where the hooks run: the dev deployment in eas.json's e2e-test env. */
export const E2E_DEPLOYMENTS = ['https://sincere-greyhound-838.convex.cloud'];

const CLERK_TEST_EMAIL = /\+clerk_test@/i;

/**
 * Leave a test account with only `remaining` free swipes today, so a flow can
 * reach the "Swipe limit reached" screen in a swipe or two instead of 100
 * (each Maestro swipe costs ~18s on CI runners). Today is the account's own
 * local day, taken from its last counted swipe, so it must have swiped once.
 */
export const setSwipesRemaining = mutation({
  args: { email: v.string(), remaining: v.number() },
  handler: async (ctx, args) => {
    if (!E2E_DEPLOYMENTS.includes(process.env.CONVEX_CLOUD_URL ?? '')) {
      throw new Error('E2E test hooks are off on this deployment');
    }
    if (!CLERK_TEST_EMAIL.test(args.email)) throw new Error('Not a Clerk test account');
    if (!Number.isInteger(args.remaining) || args.remaining < 0) {
      throw new Error('remaining must be a whole number, 0 or more');
    }
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();
    if (!user) throw new Error('No such user');
    if (!user.swipeAllowanceDay) throw new Error('The account has no counted swipe yet');
    await ctx.db.patch(user._id, {
      swipeAllowanceUsed: Math.max(0, FREE_DAILY_SWIPE_ALLOWANCE - args.remaining),
      updatedAt: Date.now(),
    });
    return { day: user.swipeAllowanceDay };
  },
});

/**
 * Make a test account look as if it has swiped `total` names, by adding
 * passes, so a flow can reach the partner invite around swipe 40 (#823) in a
 * swipe or two. Only the running counter changes; today's allowance doesn't.
 */
export const setSwipeTotal = mutation({
  args: { email: v.string(), total: v.number() },
  handler: async (ctx, args) => {
    if (!E2E_DEPLOYMENTS.includes(process.env.CONVEX_CLOUD_URL ?? '')) {
      throw new Error('E2E test hooks are off on this deployment');
    }
    if (!CLERK_TEST_EMAIL.test(args.email)) throw new Error('Not a Clerk test account');
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();
    if (!user) throw new Error('No such user');
    const rejected = args.total - (user.likedCount ?? 0) - (user.skippedCount ?? 0);
    if (!Number.isInteger(rejected) || rejected < 0) {
      throw new Error('total must be a whole number, at least the likes and skips so far');
    }
    await ctx.db.patch(user._id, { rejectedCount: rejected, updatedAt: Date.now() });
    return null;
  },
});

/**
 * Set a test account's popularity country (#534), for review shots of how a
 * name reads in a country with no data for it, without the long scroll to
 * the country picker in Filters.
 */
export const setPopularityCountry = mutation({
  args: { email: v.string(), country: popularityCountryValidator },
  handler: async (ctx, args) => {
    if (!E2E_DEPLOYMENTS.includes(process.env.CONVEX_CLOUD_URL ?? '')) {
      throw new Error('E2E test hooks are off on this deployment');
    }
    if (!CLERK_TEST_EMAIL.test(args.email)) throw new Error('Not a Clerk test account');
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();
    if (!user) throw new Error('No such user');
    await ctx.db.patch(user._id, { popularityCountry: args.country, updatedAt: Date.now() });
    return null;
  },
});

/**
 * Put one name at the top of a test account's deck, for a review screenshot of
 * that exact swipe card (website share image, store shots). Clears the
 * account's filters (so the Filters button shows no badge), switches it to US
 * data and hides every other top-tier name, so the queue's first card is the
 * named one whatever the random seed. Hidden selections stay out of the
 * account's like/reject/skip stats.
 */
export const showNameFirst = mutation({
  // `also`: more top-tier names to leave in the deck after NAME, so the card
  // under NAME is a chosen one rather than whatever the next tier holds.
  args: { email: v.string(), name: v.string(), also: v.optional(v.array(v.string())) },
  handler: async (ctx, args) => {
    if (!E2E_DEPLOYMENTS.includes(process.env.CONVEX_CLOUD_URL ?? '')) {
      throw new Error('E2E test hooks are off on this deployment');
    }
    if (!CLERK_TEST_EMAIL.test(args.email)) throw new Error('Not a Clerk test account');
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();
    if (!user) throw new Error('No such user');
    const target = (
      await ctx.db
        .query('names')
        .withIndex('by_name', (q) => q.eq('name', args.name))
        .collect()
    ).find((n) => n.popularityTier === 0);
    if (!target) throw new Error('No top-tier name called ' + args.name);
    const keep = new Set([target._id as string]);
    for (const extra of args.also ?? []) {
      const doc = (
        await ctx.db
          .query('names')
          .withIndex('by_name', (q) => q.eq('name', extra))
          .collect()
      ).find((n) => n.popularityTier === 0);
      if (doc) keep.add(doc._id);
    }

    const now = Date.now();
    await ctx.db.patch(user._id, {
      genderFilter: 'both',
      originFilter: [],
      categoryFilter: [],
      originNone: false,
      categoryNone: false,
      popularityCountry: 'us',
      updatedAt: now,
    });

    let hidden = 0;
    const tier = ctx.db
      .query('names')
      .withIndex('by_tier_sort_key', (q) => q.eq('popularityTier', 0));
    for await (const name of tier) {
      const existing = await ctx.db
        .query('selections')
        .withIndex('by_user_name', (q) => q.eq('userId', user._id).eq('nameId', name._id))
        .first();
      if (keep.has(name._id)) {
        if (existing) await ctx.db.delete(existing._id);
        continue;
      }
      if (existing) continue;
      await ctx.db.insert('selections', {
        userId: user._id,
        nameId: name._id,
        selectionType: 'hidden',
        origin: name.origin,
        gender: name.gender,
        categoryMask: name.categoryMask,
        createdAt: now,
        updatedAt: now,
      });
      hidden++;
    }
    return { hidden };
  },
});

/**
 * The backend id (git tree hash of convex/) that CI stamped into this
 * deployment (#526, #403), or "unstamped" for any other deploy. E2E jobs check
 * it before each Maestro flow, because other PRs' jobs deploy their own
 * branch to the same dev deployment.
 */
export const buildId = query({
  args: {},
  handler: async () => BUILD_ID,
});

/** Names the store-screenshot account matches on, newest first. */
export const STORE_MATCH_NAMES = [
  'Hazel',
  'Theodore',
  'Juniper',
  'Arthur',
  'Ivy',
  'Felix',
  'Eleanor',
  'Oscar',
  'Rose',
  'Iris',
];

/**
 * Give a test account a linked partner ("Sam"), Premium and a list of
 * matches, so the App Store screenshot flow (.maestro/screenshots/app-store.yml)
 * can show a lived-in Matches tab without swiping through dozens of names.
 * Safe to run twice: the partner and matches are reused.
 */
export const seedStoreScreenshots = mutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    if (!E2E_DEPLOYMENTS.includes(process.env.CONVEX_CLOUD_URL ?? '')) {
      throw new Error('E2E test hooks are off on this deployment');
    }
    if (!CLERK_TEST_EMAIL.test(args.email)) throw new Error('Not a Clerk test account');
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();
    if (!user) throw new Error('No such user');

    const now = Date.now();
    const partnerEmail = args.email.replace(/\+clerk_test@/i, '-partner+clerk_test@');
    let partner = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', partnerEmail))
      .unique();
    if (!partner) {
      const id = await ctx.db.insert('users', {
        clerkId: `e2e-store-partner-${user._id}`,
        email: partnerEmail,
        name: 'Sam',
        nameConfirmed: true,
        onboardingCompleted: true,
        createdAt: now,
        updatedAt: now,
      });
      partner = (await ctx.db.get(id))!;
    }
    await ctx.db.patch(user._id, {
      partnerId: partner._id,
      isPremium: true,
      purchasedAt: now,
      updatedAt: now,
    });
    await ctx.db.patch(partner._id, { partnerId: user._id, isPremium: true, updatedAt: now });

    const [user1Id, user2Id] =
      user._id < partner._id ? [user._id, partner._id] : [partner._id, user._id];
    let matches = 0;
    for (const [i, name] of STORE_MATCH_NAMES.entries()) {
      const nameDoc = await ctx.db
        .query('names')
        .withIndex('by_name', (q) => q.eq('name', name))
        .first();
      if (!nameDoc) continue;
      // Matched over the last few days, so the list doesn't read "Just now" throughout.
      const at = now - (i * 7 + 2) * 60 * 60 * 1000;
      for (const userId of [user._id, partner._id]) {
        const existing = await ctx.db
          .query('selections')
          .withIndex('by_user_name', (q) => q.eq('userId', userId).eq('nameId', nameDoc._id))
          .unique();
        if (existing) {
          await ctx.db.patch(existing._id, { selectionType: 'like', updatedAt: at });
        } else {
          await ctx.db.insert('selections', {
            userId,
            nameId: nameDoc._id,
            selectionType: 'like',
            origin: nameDoc.origin,
            gender: nameDoc.gender,
            createdAt: at,
            updatedAt: at,
          });
        }
      }
      const match = await ctx.db
        .query('matches')
        .withIndex('by_name_users', (q) =>
          q.eq('nameId', nameDoc._id).eq('user1Id', user1Id).eq('user2Id', user2Id),
        )
        .unique();
      if (!match) {
        await ctx.db.insert('matches', {
          nameId: nameDoc._id,
          user1Id,
          user2Id,
          matchedAt: at,
          createdAt: at,
          updatedAt: at,
        });
      }
      matches++;
    }
    return { partnerId: partner._id, matches };
  },
});

/**
 * Link a test account to a partner ("Sam") as if Sam had entered its code,
 * leaving the partner-linked screen (#674) pending, for the review shots in
 * .maestro/screenshots/partner-linked.yml. `free` drops the account's
 * Premium and adds two matches, so the Matches tab shows one match and a
 * locked one.
 */
export const linkTestPartner = mutation({
  args: { email: v.string(), free: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    if (!E2E_DEPLOYMENTS.includes(process.env.CONVEX_CLOUD_URL ?? '')) {
      throw new Error('E2E test hooks are off on this deployment');
    }
    if (!CLERK_TEST_EMAIL.test(args.email)) throw new Error('Not a Clerk test account');
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();
    if (!user) throw new Error('No such user');

    const now = Date.now();
    const partnerEmail = args.email.replace(/\+clerk_test@/i, '-linked+clerk_test@');
    let partner = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', partnerEmail))
      .unique();
    if (!partner) {
      const id = await ctx.db.insert('users', {
        clerkId: `e2e-linked-partner-${user._id}`,
        email: partnerEmail,
        name: 'Sam',
        nameConfirmed: true,
        onboardingCompleted: true,
        createdAt: now,
        updatedAt: now,
      });
      partner = (await ctx.db.get(id))!;
    }
    await ctx.db.patch(user._id, {
      partnerId: partner._id,
      linkCelebration: { partnerId: partner._id, bonusSwipes: 100 },
      ...(args.free ? { isPremium: false } : {}),
      updatedAt: now,
    });
    await ctx.db.patch(partner._id, { partnerId: user._id, updatedAt: now });
    // Two matches, so a free account shows one match and one locked row.
    if (args.free) {
      const [user1Id, user2Id] =
        user._id < partner._id ? [user._id, partner._id] : [partner._id, user._id];
      for (const [i, name] of ['Hazel', 'Theodore'].entries()) {
        const nameDoc = await ctx.db
          .query('names')
          .withIndex('by_name', (q) => q.eq('name', name))
          .first();
        if (!nameDoc) continue;
        const at = now - i * 60 * 60 * 1000;
        for (const userId of [user._id, partner._id]) {
          const existing = await ctx.db
            .query('selections')
            .withIndex('by_user_name', (q) => q.eq('userId', userId).eq('nameId', nameDoc._id))
            .unique();
          if (existing) {
            await ctx.db.patch(existing._id, { selectionType: 'like', updatedAt: at });
          } else {
            await ctx.db.insert('selections', {
              userId,
              nameId: nameDoc._id,
              selectionType: 'like',
              origin: nameDoc.origin,
              gender: nameDoc.gender,
              createdAt: at,
              updatedAt: at,
            });
          }
        }
        const match = await ctx.db
          .query('matches')
          .withIndex('by_name_users', (q) =>
            q.eq('nameId', nameDoc._id).eq('user1Id', user1Id).eq('user2Id', user2Id),
          )
          .unique();
        if (!match) {
          await ctx.db.insert('matches', {
            nameId: nameDoc._id,
            user1Id,
            user2Id,
            matchedAt: at,
            createdAt: at,
            updatedAt: at,
          });
        }
      }
    }
    return { partnerId: partner._id };
  },
});

/**
 * Two-player moments for the App Store screenshots (app-store.yml): the
 * store account's partner ("Sam", from seedStoreScreenshots) likes
 * `partnerLikes`, so liking one of them shows "It's a Match!", and proposes
 * the existing match `proposeName` with `message`, so Matches shows Sam's
 * proposal to accept.
 */
export const seedStoreTwoPlayer = mutation({
  args: {
    email: v.string(),
    partnerLikes: v.array(v.string()),
    proposeName: v.string(),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    if (!E2E_DEPLOYMENTS.includes(process.env.CONVEX_CLOUD_URL ?? '')) {
      throw new Error('E2E test hooks are off on this deployment');
    }
    if (!CLERK_TEST_EMAIL.test(args.email)) throw new Error('Not a Clerk test account');
    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', args.email))
      .unique();
    if (!user?.partnerId) throw new Error('Run seedStoreScreenshots first');
    const partnerId = user.partnerId;
    const now = Date.now();

    for (const name of args.partnerLikes) {
      const nameDoc = (
        await ctx.db
          .query('names')
          .withIndex('by_name', (q) => q.eq('name', name))
          .collect()
      ).find((n) => n.popularityTier === 0);
      if (!nameDoc) continue;
      const existing = await ctx.db
        .query('selections')
        .withIndex('by_user_name', (q) => q.eq('userId', partnerId).eq('nameId', nameDoc._id))
        .unique();
      if (existing) {
        await ctx.db.patch(existing._id, { selectionType: 'like', updatedAt: now });
      } else {
        await ctx.db.insert('selections', {
          userId: partnerId,
          nameId: nameDoc._id,
          selectionType: 'like',
          origin: nameDoc.origin,
          gender: nameDoc.gender,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    const proposed = await ctx.db
      .query('names')
      .withIndex('by_name', (q) => q.eq('name', args.proposeName))
      .first();
    if (!proposed) throw new Error('No name called ' + args.proposeName);
    const [user1Id, user2Id] = user._id < partnerId ? [user._id, partnerId] : [partnerId, user._id];
    const match = await ctx.db
      .query('matches')
      .withIndex('by_name_users', (q) =>
        q.eq('nameId', proposed._id).eq('user1Id', user1Id).eq('user2Id', user2Id),
      )
      .unique();
    if (!match) throw new Error('No match on ' + args.proposeName);
    await ctx.db.patch(match._id, {
      proposedBy: partnerId,
      proposedAt: now,
      proposalMessage: args.message,
      proposalStatus: 'pending',
      isChosen: undefined,
      respondedAt: undefined,
      declineMessage: undefined,
      updatedAt: now,
    });
    return { proposed: match._id };
  },
});
