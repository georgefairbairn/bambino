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
 * reach the "Swipe limit reached" sheet in a swipe or two instead of 100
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
 * that exact swipe card (website share image, store shots). Filters the deck
 * to the name's gender with US data and hides every other top-tier name of
 * that gender, so the queue's first card is the named one whatever the random
 * seed. Hidden selections stay out of the account's like/reject/skip stats.
 */
export const showNameFirst = mutation({
  args: { email: v.string(), name: v.string() },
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

    const now = Date.now();
    await ctx.db.patch(user._id, {
      genderFilter: target.gender === 'male' ? 'boy' : 'girl',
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
      .withIndex('by_gender_tier_sort_key', (q) =>
        q.eq('gender', target.gender).eq('popularityTier', 0),
      );
    for await (const name of tier) {
      const existing = await ctx.db
        .query('selections')
        .withIndex('by_user_name', (q) => q.eq('userId', user._id).eq('nameId', name._id))
        .first();
      if (name._id === target._id) {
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
 * The commit the E2E workflow stamped into this deployment's backend (#526),
 * or "unstamped" for any other deploy. The workflow checks it before each
 * Maestro flow, because Convex staging runs from other PRs deploy their own
 * branch to the same dev deployment.
 */
export const buildId = query({
  args: {},
  handler: async () => BUILD_ID,
});
