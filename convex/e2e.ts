import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { BUILD_ID } from './buildInfo';
import { FREE_DAILY_SWIPE_ALLOWANCE } from './selections';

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
 * The commit the E2E workflow stamped into this deployment's backend (#526),
 * or "unstamped" for any other deploy. The workflow checks it before each
 * Maestro flow, because Convex staging runs from other PRs deploy their own
 * branch to the same dev deployment.
 */
export const buildId = query({
  args: {},
  handler: async () => BUILD_ID,
});
