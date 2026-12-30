import { v } from 'convex/values';
import { gendersFor, mergeBySortKey } from './genderFilter';
import { paginationOptsValidator } from 'convex/server';
import { mutation, query, QueryCtx, MutationCtx } from './_generated/server';
import { Doc, Id } from './_generated/dataModel';
import { internal } from './_generated/api';
import { convexError } from './errors';
import { getEffectivePremiumStatusHelper } from './premium';
import { dataCountryFor } from './countries';
import { CATEGORY_BIT, CATEGORY_KEYS } from './categories';
import {
  contentKeys,
  contentScore,
  mixQueue,
  popScore,
  QUEUE_WEIGHTS,
  smoothedLikeRate,
  zBlend,
  type FeatureCounts,
} from './recommenderEval';

// Cap on selectionIds accepted by the bulk mutations (#203). The dashboard's
// "select all" only ever covers the loaded list, so 200 is generous while
// still bounding the sequential per-item DB calls a single mutation makes.
const BULK_SELECTION_LIMIT = 200;

// Swiping through a partner's likes can match many names in a minute. Only a
// match that follows a quiet spell sends a push.
const MATCH_PUSH_QUIET_MS = 10 * 60 * 1000;

// ---- Selection counter helpers (#183) -------------------------------------

type CounterField = 'likedCount' | 'rejectedCount' | 'skippedCount';

const COUNTER_FIELDS: Record<'like' | 'reject' | 'skip', CounterField> = {
  like: 'likedCount',
  reject: 'rejectedCount',
  skip: 'skippedCount',
};

/**
 * Lazily backfill the running counters from the selections table. Called
 * automatically by adjustCounters before any increment/decrement so users
 * created before this field existed get correct counts on their first
 * counter-touching mutation. Idempotent.
 */
async function ensureCountersBackfilled(
  ctx: MutationCtx,
  user: Doc<'users'>,
): Promise<Doc<'users'>> {
  if (
    user.likedCount !== undefined &&
    user.rejectedCount !== undefined &&
    user.skippedCount !== undefined
  ) {
    return user;
  }
  const [likes, rejects, skips] = await Promise.all([
    ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'like'))
      .collect(),
    ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'reject'))
      .collect(),
    ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'skip'))
      .collect(),
  ]);
  await ctx.db.patch(user._id, {
    likedCount: likes.length,
    rejectedCount: rejects.length,
    skippedCount: skips.length,
  });
  return {
    ...user,
    likedCount: likes.length,
    rejectedCount: rejects.length,
    skippedCount: skips.length,
  };
}

/**
 * Recompute all three counters from the selections table and write them.
 * Unlike ensureCountersBackfilled this ALWAYS recomputes — use it after a
 * bulk mutation where delta tracking is error-prone, and to self-heal any
 * historical drift. Call AFTER the bulk inserts/deletes have run.
 */
async function recomputeCounters(ctx: MutationCtx, userId: Id<'users'>): Promise<void> {
  const [likes, rejects, skips] = await Promise.all([
    ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', userId).eq('selectionType', 'like'))
      .collect(),
    ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', userId).eq('selectionType', 'reject'))
      .collect(),
    ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', userId).eq('selectionType', 'skip'))
      .collect(),
  ]);
  await ctx.db.patch(userId, {
    likedCount: likes.length,
    rejectedCount: rejects.length,
    skippedCount: skips.length,
  });
}

/**
 * Apply a set of delta counter changes to the user row. Pass positive ints
 * for inserts, negative for deletes. Selection types not in deltas are
 * untouched. Floors at 0 to defend against any drift.
 *
 * IMPORTANT: pass the user document as it was *before* the mutation's
 * inserts/deletes ran. Otherwise the counter math is wrong: callers
 * pre-backfill via ensureCountersBackfilled at the TOP of their handler
 * (before any selection writes) and pass that filled user here.
 */
async function adjustCounters(
  ctx: MutationCtx,
  user: Doc<'users'>,
  deltas: Partial<Record<'like' | 'reject' | 'skip', number>>,
): Promise<void> {
  const patch: Partial<Pick<Doc<'users'>, 'likedCount' | 'rejectedCount' | 'skippedCount'>> = {};
  for (const [type, delta] of Object.entries(deltas) as ['like' | 'reject' | 'skip', number][]) {
    if (!delta) continue;
    const field = COUNTER_FIELDS[type];
    patch[field] = Math.max(0, (user[field] ?? 0) + delta);
  }
  if (Object.keys(patch).length > 0) {
    await ctx.db.patch(user._id, patch);
  }
}

// 'hidden' selections aren't counted in stats — they were once a like or
// reject and decremented on transition.
function counterTypeFor(
  selectionType: Doc<'selections'>['selectionType'],
): 'like' | 'reject' | 'skip' | null {
  if (selectionType === 'hidden') return null;
  return selectionType;
}

async function getCurrentUserOrThrow(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw convexError('UNAUTHENTICATED', 'Not authenticated');
  }

  // #164: tolerant read — a stray duplicate clerkId row shouldn't throw here.
  // createOrUpdateUser self-heals duplicates; this keeps the oldest meanwhile.
  const user = await ctx.db
    .query('users')
    .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
    .first();

  if (!user) {
    throw convexError('USER_NOT_FOUND', 'User not found');
  }

  return user;
}

// Delete any match for this name between the user and their partner
async function deleteMatchForName(
  ctx: MutationCtx,
  userId: Id<'users'>,
  partnerId: Id<'users'>,
  nameId: Id<'names'>,
) {
  const [user1Id, user2Id] = userId < partnerId ? [userId, partnerId] : [partnerId, userId];

  // #164: collect + delete-all rather than .unique() + delete-one. A duplicate
  // match row (legacy data) would make .unique() throw and leave an orphan;
  // deleting every matching row is both throw-safe and the correct cleanup.
  const matches = await ctx.db
    .query('matches')
    .withIndex('by_name_users', (q) =>
      q.eq('nameId', nameId).eq('user1Id', user1Id).eq('user2Id', user2Id),
    )
    .collect();

  for (const match of matches) {
    await ctx.db.delete(match._id);
  }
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

// Check for a match when a user likes a name
async function checkForMatchAndCreate(
  ctx: MutationCtx,
  nameId: Id<'names'>,
  likingUserId: Id<'users'>,
  partnerId: Id<'users'>,
): Promise<{
  matchId: Id<'matches'>;
  name: Doc<'names'> | null;
  matchedAt: number;
  isFirstMatch: boolean;
} | null> {
  // Check if partner has liked this name. #164: .first() — a duplicate
  // partner selection row shouldn't throw and block match creation.
  const partnerSelection = await ctx.db
    .query('selections')
    .withIndex('by_user_name', (q) => q.eq('userId', partnerId).eq('nameId', nameId))
    .first();

  if (!partnerSelection || partnerSelection.selectionType !== 'like') {
    return null;
  }

  // Check if match already exists (in either user order)
  const [user1Id, user2Id] =
    likingUserId < partnerId ? [likingUserId, partnerId] : [partnerId, likingUserId];

  // #164: .first() not .unique() — tolerant of a pre-existing duplicate match.
  const existingMatch = await ctx.db
    .query('matches')
    .withIndex('by_name_users', (q) =>
      q.eq('nameId', nameId).eq('user1Id', user1Id).eq('user2Id', user2Id),
    )
    .first();

  if (existingMatch) {
    return null;
  }

  const latestPartnerMatch = await ctx.db
    .query('matches')
    .withIndex('by_user1_user2', (q) => q.eq('user1Id', user1Id).eq('user2Id', user2Id))
    .order('desc')
    .first();

  const now = Date.now();
  const matchId = await ctx.db.insert('matches', {
    nameId,
    user1Id,
    user2Id,
    matchedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  // #164: the highest-impact race — both partners liking the same name at the
  // same instant. Convex OCC should serialize these (both read+write the same
  // by_name_users range), but indexes aren't unique constraints, so re-read
  // and collapse to the oldest match if two rows exist. Return the survivor.
  const afterInsert = await ctx.db
    .query('matches')
    .withIndex('by_name_users', (q) =>
      q.eq('nameId', nameId).eq('user1Id', user1Id).eq('user2Id', user2Id),
    )
    .collect();
  let survivingMatchId = matchId;
  if (afterInsert.length > 1) {
    afterInsert.sort((a, b) => a._creationTime - b._creationTime);
    const survivor = afterInsert[0];
    if (survivor) survivingMatchId = survivor._id;
    for (let i = 1; i < afterInsert.length; i++) {
      const dup = afterInsert[i];
      if (dup) await ctx.db.delete(dup._id);
    }
    // A concurrent writer beat us to it — they already surfaced the match toast.
    if (survivingMatchId !== matchId) {
      return null;
    }
  }

  const name = await ctx.db.get(nameId);

  // The liker sees the match in the app; tell the partner. The name stays out
  // of the text because matches past the first are premium.
  if (!latestPartnerMatch || now - latestPartnerMatch.matchedAt >= MATCH_PUSH_QUIET_MS) {
    const liker = await ctx.db.get(likingUserId);
    await ctx.scheduler.runAfter(0, internal.notifications.sendPushNotification, {
      userId: partnerId,
      title: "It's a match!",
      body: `You and ${liker?.name ?? 'your partner'} liked the same name.`,
      data: { type: 'match', matchId: survivingMatchId },
    });
  }

  return {
    matchId: survivingMatchId,
    name,
    matchedAt: now,
    isFirstMatch: latestPartnerMatch === null,
  };
}

/**
 * New swipes a free user gets per local day (#394). Only Premium (own or the
 * partner's) lifts the limit; linking a partner grants a one-off bonus instead.
 */
export const FREE_DAILY_SWIPE_ALLOWANCE = 100;

/** One-off extra swipes each partner gets the first time they link. */
export const LINK_BONUS_SWIPES = 100;

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Swipes already used today; a stored count for another day doesn't carry over. */
function swipesUsedOn(user: Doc<'users'>, dayKey: string): number {
  return user.swipeAllowanceDay === dayKey ? (user.swipeAllowanceUsed ?? 0) : 0;
}

async function isSwipeLimited(ctx: QueryCtx, user: Doc<'users'>): Promise<boolean> {
  const premium = await getEffectivePremiumStatusHelper(ctx, user._id);
  return !premium.isPremium;
}

export const getSwipeAllowance = query({
  args: { dayKey: v.string() },
  handler: async (ctx, args) => {
    if (!DAY_KEY_PATTERN.test(args.dayKey)) return null;
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return null;
    const limited = await isSwipeLimited(ctx, user);
    const used = swipesUsedOn(user, args.dayKey);
    const bonus = user.swipeBonusRemaining ?? 0;
    return {
      limited,
      allowance: FREE_DAILY_SWIPE_ALLOWANCE,
      used,
      bonus,
      remaining: limited ? Math.max(0, FREE_DAILY_SWIPE_ALLOWANCE - used) + bonus : null,
    };
  },
});

// #291: dwell longer than this (app backgrounded, phone put down) says
// nothing about interest, so it isn't stored.
export const MAX_DECISION_MS = 60_000;

function swipeSignals(args: {
  decisionMs?: number;
  queueSource?: 'ranked' | 'explore' | 'partner';
}): { decisionMs?: number; queueSource?: 'ranked' | 'explore' | 'partner' } {
  const out: { decisionMs?: number; queueSource?: 'ranked' | 'explore' | 'partner' } = {};
  const ms = args.decisionMs;
  if (ms !== undefined && Number.isFinite(ms) && ms >= 0 && ms <= MAX_DECISION_MS) {
    out.decisionMs = Math.round(ms);
  }
  if (args.queueSource) out.queueSource = args.queueSource;
  return out;
}

export const recordSelection = mutation({
  args: {
    nameId: v.id('names'),
    selectionType: v.union(v.literal('like'), v.literal('reject'), v.literal('skip')),
    // The client's local calendar day (YYYY-MM-DD). Sending it opts the
    // client in to the daily swipe allowance (#394); builds that predate it
    // don't send it and stay unlimited, since they can't show the limit sheet.
    dayKey: v.optional(v.string()),
    // #291 / #615: passive ranking signals from the swipe screen.
    decisionMs: v.optional(v.number()),
    queueSource: v.optional(
      v.union(v.literal('ranked'), v.literal('explore'), v.literal('partner')),
    ),
  },
  handler: async (ctx, args) => {
    let user = await getCurrentUserOrThrow(ctx);
    const signals = swipeSignals(args);
    if (args.dayKey !== undefined && !DAY_KEY_PATTERN.test(args.dayKey)) {
      throw convexError('INVALID_DAY_KEY', 'dayKey must be YYYY-MM-DD');
    }
    // Backfill running counters BEFORE any mutation runs — otherwise the
    // backfill's post-mutation collect would double-count this write (#183).
    user = await ensureCountersBackfilled(ctx, user);

    // lifetimeSwipeCount is retained as an analytics counter (#165).
    // Backfill once from the current selection count for users predating the field.
    let lifetimeSwipeCount = user.lifetimeSwipeCount;
    if (lifetimeSwipeCount === undefined) {
      const existing = await ctx.db
        .query('selections')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .collect();
      lifetimeSwipeCount = existing.length;
      await ctx.db.patch(user._id, { lifetimeSwipeCount });
    }

    // #164: collect + heal rather than .unique(). A duplicate (user, name)
    // selection row (legacy data) would make .unique() throw here and in
    // getSwipeQueue's isAlreadySwiped, breaking the swipe screen. Keep the
    // oldest, delete the rest, and treat the oldest as the existing row.
    const existingRows = await ctx.db
      .query('selections')
      .withIndex('by_user_name', (q) => q.eq('userId', user._id).eq('nameId', args.nameId))
      .collect();
    existingRows.sort((a, b) => a._creationTime - b._creationTime);
    const existingSelection = existingRows[0] ?? null;
    for (let i = 1; i < existingRows.length; i++) {
      const dup = existingRows[i];
      if (dup) await ctx.db.delete(dup._id);
    }

    const now = Date.now();

    if (existingSelection) {
      // If changing from like to something else, remove the match
      if (
        existingSelection.selectionType === 'like' &&
        args.selectionType !== 'like' &&
        user.partnerId
      ) {
        await deleteMatchForName(ctx, user._id, user.partnerId, args.nameId);
      }

      // Heal denormalized origin/gender on rows predating that schema
      // change (no-op once backfill has run).
      const patch: {
        selectionType: typeof args.selectionType;
        updatedAt: number;
        origin?: string;
        gender?: string;
        categoryMask?: number;
        decisionMs?: number;
        queueSource?: 'ranked' | 'explore' | 'partner';
      } = {
        selectionType: args.selectionType,
        updatedAt: now,
        ...signals,
      };
      if (
        !existingSelection.origin ||
        !existingSelection.gender ||
        existingSelection.categoryMask === undefined
      ) {
        const nameDoc = await ctx.db.get(args.nameId);
        if (nameDoc) {
          patch.origin = nameDoc.origin;
          patch.gender = nameDoc.gender;
          patch.categoryMask = nameDoc.categoryMask ?? 0;
        }
      }
      await ctx.db.patch(existingSelection._id, patch);

      // (Re-swiping an already-recorded name doesn't consume a new swipe, so
      // lifetimeSwipeCount isn't incremented here. Its backfill was already
      // persisted above.)

      // Counter sync (#183): selection type changed → decrement old, increment new
      const oldCounterType = counterTypeFor(existingSelection.selectionType);
      const newCounterType = counterTypeFor(args.selectionType);
      if (oldCounterType !== newCounterType) {
        const deltas: Partial<Record<'like' | 'reject' | 'skip', number>> = {};
        if (oldCounterType) deltas[oldCounterType] = -1;
        if (newCounterType) deltas[newCounterType] = 1;
        await adjustCounters(ctx, user, deltas);
      }

      if (args.selectionType === 'like' && user.partnerId) {
        const match = await checkForMatchAndCreate(ctx, args.nameId, user._id, user.partnerId);
        return { selectionId: existingSelection._id, match };
      }

      return { selectionId: existingSelection._id, match: null };
    }

    // Daily allowance (#394): only a genuinely new swipe consumes one, so
    // re-swiping an existing selection above is never blocked. The daily
    // allowance is spent first, then any link bonus.
    const dayKey = args.dayKey;
    const swipesUsedToday = dayKey ? swipesUsedOn(user, dayKey) : 0;
    let spendBonus = false;
    if (dayKey && swipesUsedToday >= FREE_DAILY_SWIPE_ALLOWANCE) {
      if (await isSwipeLimited(ctx, user)) {
        if ((user.swipeBonusRemaining ?? 0) > 0) {
          spendBonus = true;
        } else {
          throw convexError(
            'DAILY_SWIPE_LIMIT',
            `You've used today's ${FREE_DAILY_SWIPE_ALLOWANCE} free swipes.`,
            { allowance: FREE_DAILY_SWIPE_ALLOWANCE },
          );
        }
      }
    }

    const nameDoc = await ctx.db.get(args.nameId);
    const selectionId = await ctx.db.insert('selections', {
      userId: user._id,
      nameId: args.nameId,
      selectionType: args.selectionType,
      origin: nameDoc?.origin,
      gender: nameDoc?.gender,
      categoryMask: nameDoc?.categoryMask,
      ...signals,
      createdAt: now,
      updatedAt: now,
    });

    // #164 belt-and-suspenders: re-read by (user, name) and collapse to the
    // oldest if a concurrent insert also won. OCC should prevent this (both
    // touch the same by_user_name range), but indexes aren't unique. If our
    // row lost, delete it and bail without double-counting the swipe.
    const afterInsert = await ctx.db
      .query('selections')
      .withIndex('by_user_name', (q) => q.eq('userId', user._id).eq('nameId', args.nameId))
      .collect();
    if (afterInsert.length > 1) {
      afterInsert.sort((a, b) => a._creationTime - b._creationTime);
      const survivor = afterInsert[0];
      for (let i = 1; i < afterInsert.length; i++) {
        const dup = afterInsert[i];
        if (dup) await ctx.db.delete(dup._id);
      }
      if (survivor && survivor._id !== selectionId) {
        // A concurrent call already recorded this swipe and did its own
        // counting. Don't increment lifetime/counters again.
        return { selectionId: survivor._id, match: null };
      }
    }

    // A genuinely new swipe — advance the monotonic lifetime counter (#165).
    await ctx.db.patch(user._id, {
      lifetimeSwipeCount: lifetimeSwipeCount + 1,
      ...(dayKey && !spendBonus
        ? { swipeAllowanceDay: dayKey, swipeAllowanceUsed: swipesUsedToday + 1 }
        : {}),
      ...(spendBonus ? { swipeBonusRemaining: (user.swipeBonusRemaining ?? 0) - 1 } : {}),
    });

    // Counter sync (#183): new selection of countable type → increment
    const newCounterType = counterTypeFor(args.selectionType);
    if (newCounterType) {
      await adjustCounters(ctx, user, { [newCounterType]: 1 });
    }

    if (args.selectionType === 'like' && user.partnerId) {
      const match = await checkForMatchAndCreate(ctx, args.nameId, user._id, user.partnerId);
      return { selectionId, match };
    }

    return { selectionId, match: null };
  },
});

// Tier-ordered swipe queue: surfaces popular names first, falls back to
// progressively less popular tiers as the user swipes through the top pool.
// Within each tier results are randomly ordered (sortKey shuffle, walking
// from randomSeed forward then wrapping). Names with no popularityTier
// (unranked) come last. They used to be left out altogether, so a user who
// had swiped every ranked name got "seen them all" while Filters still
// counted ~460 unranked names (#780, 2026-12-20 report).
const TIER_ORDER = [0, 1, 2, undefined] as const;

// #615: how many of the partner's newest likes to scan for partner cards,
// and how many of the user's newest swipes shape their taste profile.
const PARTNER_LIKES_SCAN = 300;
const TASTE_SELECTIONS = 200;

function categoriesFromMask(mask: number): string[] {
  return CATEGORY_KEYS.filter((k) => mask & CATEGORY_BIT[k]);
}

// How many per-name "already swiped?" lookups getSwipeQueue makes before
// switching to a single bulk read of the user's selections.
const PER_NAME_LOOKUP_BUDGET = 500;

// #780 (BAMBINO-6 regressed): Convex caps a query at 4,096 index ranges
// (every db.get and db.query counts) and 32,000 scanned documents. With
// narrow filters few names pass, so the walks below can read most of the
// table before the pool fills. The country walk does a db.get per row, so it
// gets its own cap; once spent, the US tiers (one index range per tier) fill
// the rest, since every country-ranked name is in them too. NAME_SCAN_BUDGET
// bounds the documents both walks read. Hitting either cap returns a shorter
// queue instead of failing.
//
// A user who has swiped nearly every name (BAMBINO-6 again on 2026-12-19, a
// US user with ~12,600 swipes and no filters) still made the US walk read
// almost the whole names table plus every one of their selections, close
// enough to Convex's limits to fail now and then. TIER_SCAN_BUDGET caps each
// US tier, so every tier is still sampled from this mount's randomSeed (a new
// seed on each visit reaches other names), at about half the documents.
//
// The UK version of that user (2026-12-19 night, every visit failing) showed
// the real cost was loading every selection (~12,600) on top of the walk. So
// selections are bulk-loaded only for users with at most BULK_SELECTIONS_MAX;
// heavier swipers keep using per-name lookups, and all index ranges the walks
// spend (lookups and db.gets) share WALK_RANGE_BUDGET. With ~90% of names
// swiped, that budget still finds a full pool from the random seed, and the
// query reads a few thousand documents instead of ~25,000.
const BULK_SELECTIONS_MAX = 4000;
// PR 802 cut that user's errors from every visit to 3 in ~140 swipes, so the
// walk budget is halved again (2026-12-20): with ~90% swiped, ~1,500 lookups
// still turn up a full pool, and heavy swipers whose counters already show
// more than BULK_SELECTIONS_MAX skip the bulk-load attempt (it read 4,001
// documents only to throw them away).
const WALK_RANGE_BUDGET = 1500;
// Heavy swipers (more than BULK_SELECTIONS_MAX) use mergeWalk instead of the
// tier walks: candidates in nameId order side by side with the user's
// selections (by_user_name is in nameId order too), so each swiped name costs
// one small selection document, not an index range, and the walk can go as far
// as it needs to fill the deck. HEAVY_DOC_BUDGET bounds the documents it reads.
// The country pass gets at most HEAVY_COUNTRY_DOC_BUDGET of it: names a
// country ranks are the popular ones a heavy swiper has mostly swiped, so an
// uncapped country pass used the whole budget and left a deck of a few cards.
const HEAVY_DOC_BUDGET = 10000;
const HEAVY_COUNTRY_DOC_BUDGET = 3000;
// Partner cards may spend a little more, leaving headroom under 4,096 for the
// ranking reads (nameStats and ranks, about 2 per pooled name).
const PARTNER_RANGE_CEILING = 2000;
const COUNTRY_GET_BUDGET = 1500;
const NAME_SCAN_BUDGET = 10000;
const TIER_SCAN_BUDGET = 2500;

export const getSwipeQueue = query({
  args: {
    limit: v.optional(v.number()),
    randomSeed: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return [];

    const userId = user._id;
    const limit = args.limit ?? 50;
    // #615: gather a pool twice the size in today's popularity-walk order,
    // then rank it (recommenderEval scorer) and interleave explore and
    // partner cards.
    const poolLimit = limit * 2;

    // #422: every origin or every category switched off means no name can
    // match, so show the empty deck instead of falling back to "all".
    if (user.originNone || user.categoryNone) return [];

    // (#160) Per-candidate indexed lookup instead of collecting every prior
    // selection. Read set is bounded by queue size (~50) regardless of how
    // many names the user has swiped, so the subscription doesn't bloat
    // linearly with engagement.
    //
    // Heavy swipers break that bound, though: once most of the top tiers are
    // swiped, the walk below does one lookup per already-swiped name and
    // blows Convex's per-function read limits (BAMBINO-6). So after
    // PER_NAME_LOOKUP_BUDGET lookups, load the user's selections once and
    // check membership in memory — a single index range instead of thousands.
    let lookups = 0;
    // Index ranges spent by the walks and partner cards (#780).
    let ranges = 0;
    const walkRangesLeft = () => ranges < WALK_RANGE_BUDGET;
    // Once selections are in memory, the US tier walk costs no index ranges,
    // so only per-name lookups hold it to the budget.
    let swipedIds: Set<Id<'names'>> | null = null;
    const canCheckSwiped = () => swipedIds !== null || walkRangesLeft();
    const hasCounters =
      user.likedCount !== undefined ||
      user.rejectedCount !== undefined ||
      user.skippedCount !== undefined;
    const knownSwipes =
      (user.likedCount ?? 0) + (user.rejectedCount ?? 0) + (user.skippedCount ?? 0);
    // Heavy swipers take mergeWalk. Counters are backfilled lazily, so a user
    // without them gets one bounded read up front to find out.
    let heavy = knownSwipes > BULK_SELECTIONS_MAX;
    let bulkTried = heavy;
    if (!heavy && !hasCounters) {
      bulkTried = true;
      const some = await ctx.db
        .query('selections')
        .withIndex('by_user', (q) => q.eq('userId', user._id))
        .take(BULK_SELECTIONS_MAX + 1);
      if (some.length > BULK_SELECTIONS_MAX) heavy = true;
      else swipedIds = new Set(some.map((s) => s.nameId));
    }
    const looked = new Map<Id<'names'>, boolean>();
    const isAlreadySwiped = async (nameId: Id<'names'>): Promise<boolean> => {
      const known = looked.get(nameId);
      if (known !== undefined) return known;
      if (!bulkTried && lookups >= PER_NAME_LOOKUP_BUDGET) {
        bulkTried = true;
        ranges++;
        const some = await ctx.db
          .query('selections')
          .withIndex('by_user', (q) => q.eq('userId', user._id))
          .take(BULK_SELECTIONS_MAX + 1);
        if (some.length <= BULK_SELECTIONS_MAX) swipedIds = new Set(some.map((s) => s.nameId));
      }
      if (swipedIds !== null) return swipedIds.has(nameId);

      lookups++;
      ranges++;
      // #164: .first() — a duplicate selection row shouldn't throw and crash
      // the swipe queue. recordSelection self-heals duplicates on next write.
      const existing = await ctx.db
        .query('selections')
        .withIndex('by_user_name', (q) => q.eq('userId', user._id).eq('nameId', nameId))
        .first();
      looked.set(nameId, existing !== null);
      return existing !== null;
    };

    const genders = gendersFor(user.genderFilter);
    const passesGender = (gender: string) => genders === null || genders.includes(gender);
    const originFilter = user.originFilter;
    const originSet = originFilter && originFilter.length > 0 ? new Set(originFilter) : null;
    const categoryFilter = user.categoryFilter;
    const categorySet =
      categoryFilter && categoryFilter.length > 0 ? new Set(categoryFilter) : null;

    const buildTierQuery = (tier: number | undefined, startKey: number) =>
      genders !== null
        ? mergeBySortKey(
            genders.map((gender) =>
              ctx.db
                .query('names')
                .withIndex('by_gender_tier_sort_key', (q) =>
                  q.eq('gender', gender).eq('popularityTier', tier).gte('sortKey', startKey),
                ),
            ),
          )
        : ctx.db
            .query('names')
            .withIndex('by_tier_sort_key', (q) =>
              q.eq('popularityTier', tier).gte('sortKey', startKey),
            );

    const results: Doc<'names'>[] = [];
    const seen = new Set<string>();
    let scanned = 0;
    const scanBudgetLeft = () => scanned < NAME_SCAN_BUDGET;

    async function tryAccept(name: Doc<'names'>): Promise<boolean> {
      if (results.length >= poolLimit) return false;
      if (seen.has(name._id)) return false;
      if (originSet && !originSet.has(name.origin)) return false;
      if (categorySet && !(name.categories ?? []).some((c) => categorySet.has(c))) return false;
      if (await isAlreadySwiped(name._id)) return false;
      seen.add(name._id);
      results.push(name);
      return true;
    }

    // #449: a user who picked Australia or the UK sees that country's popular
    // names first (nameCountryRanks tiers, same seed-and-wrap walk), then the
    // US tiers below fill the rest. Ranks shown on cards are that country's.
    const country = dataCountryFor(user);
    const countryRanks = new Map<Id<'names'>, number | undefined>();
    const poolFull = () => results.length >= poolLimit;

    // #780: one pass of the heavy-swiper walk over the ids in [from, to).
    // `rows` yields candidates in nameId order; selections are read alongside
    // in the same order, so "swiped" is a comparison, not a lookup. A name the
    // merge calls unswiped is still confirmed with one lookup before it joins
    // the pool, so an ordering surprise can cost ranges but never show a name
    // twice.
    let heavyDocs = 0;
    let heavyLimit = HEAVY_DOC_BUDGET;
    const heavyDone = () => poolFull() || heavyDocs >= heavyLimit || !walkRangesLeft();
    async function mergePass<T>(
      rows: AsyncIterable<T>,
      idOf: (row: T) => Id<'names'>,
      onUnswiped: (row: T) => Promise<void>,
      from: Id<'names'> | null,
      to: Id<'names'> | null,
    ) {
      const sels = ctx.db
        .query('selections')
        .withIndex('by_user_name', (q) =>
          from === null ? q.eq('userId', userId) : q.eq('userId', userId).gte('nameId', from),
        )
        [Symbol.asyncIterator]();
      ranges++;
      let sel = await sels.next();
      for await (const row of rows) {
        const id = idOf(row);
        if (to !== null && id >= to) break;
        heavyDocs++;
        while (!sel.done && sel.value.nameId < id) {
          sel = await sels.next();
          heavyDocs++;
        }
        if (!sel.done && sel.value.nameId === id) {
          looked.set(id, true);
        } else if (!seen.has(id)) {
          looked.delete(id);
          await onUnswiped(row);
        }
        if (heavyDone()) return;
      }
    }
    async function mergeWalk<T>(
      query: (from: Id<'names'> | null) => AsyncIterable<T>,
      idOf: (row: T) => Id<'names'>,
      onUnswiped: (row: T) => Promise<void>,
      start: Id<'names'> | null,
    ) {
      ranges++;
      await mergePass(query(start), idOf, onUnswiped, start, null);
      if (heavyDone() || start === null) return;
      ranges++;
      await mergePass(query(null), idOf, onUnswiped, null, start);
    }

    if (heavy) {
      // A random starting name for this mount, from the seed.
      ranges++;
      const startName = await ctx.db
        .query('names')
        .withIndex('by_sort_key', (q) => q.gte('sortKey', args.randomSeed))
        .first();
      const start = startName?._id ?? null;
      if (country) {
        heavyLimit = HEAVY_COUNTRY_DOC_BUDGET;
        await mergeWalk(
          (from) =>
            ctx.db
              .query('nameCountryRanks')
              .withIndex('by_country_name', (q) =>
                from === null
                  ? q.eq('country', country)
                  : q.eq('country', country).gte('nameId', from),
              ),
          (row) => row.nameId,
          async (row) => {
            countryRanks.set(row.nameId, row.currentRank);
            if (!passesGender(row.gender)) return;
            ranges++;
            const name = await ctx.db.get(row.nameId);
            heavyDocs++;
            if (name) await tryAccept(name);
          },
          start,
        );
      }
      // Names the country doesn't rank (or every name, for US users).
      heavyLimit = HEAVY_DOC_BUDGET;
      if (!heavyDone()) {
        await mergeWalk(
          (from) =>
            ctx.db
              .query('names')
              .withIndex('by_id', (q) => (from === null ? q : q.gte('_id', from))),
          (name) => name._id,
          async (name) => {
            if (!passesGender(name.gender)) return;
            await tryAccept(name);
          },
          start,
        );
      }
      if (!poolFull()) {
        console.log(
          `getSwipeQueue heavy walk short: pool ${results.length}/${poolLimit}, docs ${heavyDocs}, ranges ${ranges}`,
        );
      }
    }

    if (country && !heavy) {
      const buildCountryQuery = (tier: number, startKey: number) =>
        genders !== null
          ? mergeBySortKey(
              genders.map((gender) =>
                ctx.db
                  .query('nameCountryRanks')
                  .withIndex('by_country_gender_tier_sort_key', (q) =>
                    q
                      .eq('country', country)
                      .eq('gender', gender)
                      .eq('tier', tier)
                      .gte('sortKey', startKey),
                  ),
              ),
            )
          : ctx.db
              .query('nameCountryRanks')
              .withIndex('by_country_tier_sort_key', (q) =>
                q.eq('country', country).eq('tier', tier).gte('sortKey', startKey),
              );
      let countryGets = 0;
      // Check "already swiped" (cheap once bulk-loaded) before the db.get, so
      // a heavy swiper's country rows mostly cost no index range at all.
      const acceptRow = async (row: Doc<'nameCountryRanks'>) => {
        scanned++;
        countryRanks.set(row.nameId, row.currentRank);
        if (seen.has(row.nameId)) return;
        if (await isAlreadySwiped(row.nameId)) return;
        countryGets++;
        ranges++;
        const name = await ctx.db.get(row.nameId);
        if (name) {
          scanned++;
          await tryAccept(name);
        }
      };
      const countryDone = () =>
        results.length >= poolLimit ||
        countryGets >= COUNTRY_GET_BUDGET ||
        !scanBudgetLeft() ||
        !walkRangesLeft();
      for (const tier of [0, 1]) {
        if (countryDone()) break;
        for await (const row of buildCountryQuery(tier, args.randomSeed)) {
          await acceptRow(row);
          if (countryDone()) break;
        }
        if (countryDone()) break;
        for await (const row of buildCountryQuery(tier, 0)) {
          if (row.sortKey >= args.randomSeed) break;
          await acceptRow(row);
          if (countryDone()) break;
        }
      }
    }

    // Walk each tier in order. Within a tier, scan from randomSeed forward
    // then wrap around to 0..randomSeed. Stop as soon as we hit `limit`.
    let tierScanned = 0;
    let capped = false;
    const tierDone = () => {
      if (poolFull()) return true;
      if (scanBudgetLeft() && canCheckSwiped() && tierScanned < TIER_SCAN_BUDGET) return false;
      capped = true;
      return true;
    };
    for (const tier of heavy ? [] : TIER_ORDER) {
      if (poolFull() || !scanBudgetLeft() || !canCheckSwiped()) break;
      tierScanned = 0;

      // First pass: randomSeed → end of tier
      for await (const name of buildTierQuery(tier, args.randomSeed)) {
        scanned++;
        tierScanned++;
        await tryAccept(name);
        if (tierDone()) break;
      }
      if (tierDone()) continue;

      // Wrap: 0 → randomSeed
      for await (const name of buildTierQuery(tier, 0)) {
        if (name.sortKey >= args.randomSeed) break;
        scanned++;
        tierScanned++;
        await tryAccept(name);
        if (tierDone()) break;
      }
    }
    if (!heavy && !poolFull() && (capped || !scanBudgetLeft() || !canCheckSwiped())) {
      // Shows in the Convex dashboard logs, so a capped walk is visible.
      console.log(
        `getSwipeQueue capped: pool ${results.length}/${poolLimit}, scanned ${scanned}, ranges ${ranges}, swiped ${(swipedIds as Set<Id<'names'>> | null)?.size ?? 'lookup'}`,
      );
    }

    // Country users see the country's rank on each card, not the US one.
    // Names that came from the US tiers may still rank there, so look those up.
    const rankOf = async (name: Doc<'names'>): Promise<number | undefined> => {
      if (!country) return name.currentRank;
      if (!countryRanks.has(name._id)) {
        const row = await ctx.db
          .query('nameCountryRanks')
          .withIndex('by_country_name', (q) => q.eq('country', country).eq('nameId', name._id))
          .first();
        countryRanks.set(name._id, row?.currentRank);
      }
      return countryRanks.get(name._id);
    };

    // Partner cards: names the partner liked that this user hasn't swiped
    // and that pass this user's filters. Newest likes first.
    const partnerNames: Doc<'names'>[] = [];
    const partnerCap = Math.ceil(limit / 5);
    if (user.partnerId) {
      const partnerLikes = await ctx.db
        .query('selections')
        .withIndex('by_user_type', (q) =>
          q.eq('userId', user.partnerId!).eq('selectionType', 'like'),
        )
        .order('desc')
        .take(PARTNER_LIKES_SCAN);
      for (const sel of partnerLikes) {
        if (partnerNames.length >= partnerCap) break;
        if (ranges >= PARTNER_RANGE_CEILING) break;
        if (seen.has(sel.nameId)) {
          // Already in the pool: still give it a partner slot.
          const inPool = results.find((n) => n._id === sel.nameId);
          if (inPool && !partnerNames.includes(inPool)) partnerNames.push(inPool);
          continue;
        }
        if (sel.gender !== undefined && !passesGender(sel.gender)) continue;
        if (originSet && sel.origin !== undefined && !originSet.has(sel.origin)) continue;
        if (await isAlreadySwiped(sel.nameId)) continue;
        ranges++;
        const name = await ctx.db.get(sel.nameId);
        if (!name) continue;
        if (!passesGender(name.gender)) continue;
        if (originSet && !originSet.has(name.origin)) continue;
        if (categorySet && !(name.categories ?? []).some((c) => categorySet.has(c))) continue;
        if (await isAlreadySwiped(name._id)) continue;
        seen.add(name._id);
        partnerNames.push(name);
      }
    }

    // Score the pool: popularity + Bambino-wide like rate + this user's
    // origin/category taste, z-scored and blended (QUEUE_WEIGHTS). Ties keep
    // the walk order (stable sort), so with no signal the queue is today's.
    const model = await ctx.db
      .query('queueModel')
      .withIndex('by_key', (q) => q.eq('key', 'current'))
      .first();
    const p0 = model?.p0 ?? 0.04;
    const featureRate = new Map<string, number>();
    for (const f of model?.features ?? []) {
      featureRate.set(f.key, smoothedLikeRate(f.likes, f.swipes, p0));
    }
    const recent = await ctx.db
      .query('selections')
      .withIndex('by_user_updatedAt', (q) => q.eq('userId', user._id))
      .order('desc')
      .take(TASTE_SELECTIONS);
    const taste: FeatureCounts = new Map();
    for (const sel of recent) {
      if (sel.selectionType !== 'like' && sel.selectionType !== 'reject') continue;
      for (const k of contentKeys(sel.origin, categoriesFromMask(sel.categoryMask ?? 0))) {
        const e = taste.get(k) ?? { like: 0, seen: 0 };
        e.seen++;
        if (sel.selectionType === 'like') e.like++;
        taste.set(k, e);
      }
    }
    const pool = await Promise.all(
      results.map(async (name) => {
        const stats = await ctx.db
          .query('nameStats')
          .withIndex('by_name', (q) => q.eq('nameId', name._id))
          .first();
        return { name, rank: await rankOf(name), stats };
      }),
    );
    const scores = zBlend(
      {
        pop: pool.map((c) => popScore(c.rank)),
        glob: pool.map((c) => smoothedLikeRate(c.stats?.likes ?? 0, c.stats?.swipes ?? 0, p0)),
        content: pool.map((c) =>
          contentScore(
            contentKeys(c.name.origin, c.name.categories ?? []),
            taste,
            (k) => featureRate.get(k) ?? p0,
          ),
        ),
      },
      QUEUE_WEIGHTS,
    );
    const ranked = pool
      .map((c, i) => ({ c, s: scores[i]!, i }))
      .sort((x, y) => y.s - x.s || x.i - y.i)
      .map(({ c }) => c.name);

    const mixed = mixQueue(ranked, results, partnerNames, limit);
    if (!country) return mixed;
    return await Promise.all(
      mixed.map(async (name) => ({ ...name, currentRank: await rankOf(name) })),
    );
  },
});

/**
 * Which of the given names has the current user's PARTNER already liked?
 * Powers optimistic match detection on the swipe screen: if the partner
 * already liked a queued name, the client shows the match banner the instant
 * the user swipes right, instead of waiting for recordSelection. Reactive and
 * bounded to the rendered cards, so it's a handful of indexed reads.
 */
export const getPartnerLikedNames = query({
  args: {
    nameIds: v.array(v.id('names')),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user || !user.partnerId) return [];

    const partnerId = user.partnerId;
    const ids = args.nameIds.slice(0, BULK_SELECTION_LIMIT);

    const results = await Promise.all(
      ids.map(async (nameId) => {
        const sel = await ctx.db
          .query('selections')
          .withIndex('by_user_name', (q) => q.eq('userId', partnerId).eq('nameId', nameId))
          .first();
        return sel?.selectionType === 'like' ? nameId : null;
      }),
    );

    return results.filter((id): id is Id<'names'> => id !== null);
  },
});

/**
 * The partner's newest like, or null with no partner or no likes. The swipe
 * screen watches this to know when to fetch cards again, so it reads two
 * small documents rather than the whole queue. Same order as the partner cards
 * in getSwipeQueue.
 */
export const getLatestPartnerLike = query({
  args: {},
  handler: async (ctx): Promise<Id<'selections'> | null> => {
    const user = await getCurrentUserOrNull(ctx);
    const partnerId = user?.partnerId;
    if (!partnerId) return null;
    const like = await ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', partnerId).eq('selectionType', 'like'))
      .order('desc')
      .first();
    return like?._id ?? null;
  },
});

export const undoLastSelection = mutation({
  args: {},
  handler: async (ctx) => {
    let user = await getCurrentUserOrThrow(ctx);
    user = await ensureCountersBackfilled(ctx, user);

    // Order by updatedAt so "undo" targets the most recently *actioned*
    // selection. Re-swiping an old name patches updatedAt (not createdAt),
    // so ordering by createdAt would undo the wrong row (#225).
    const mostRecent = await ctx.db
      .query('selections')
      .withIndex('by_user_updatedAt', (q) => q.eq('userId', user._id))
      .order('desc')
      .first();

    if (!mostRecent) {
      return null;
    }

    const name = await ctx.db.get(mostRecent.nameId);

    // If undoing a like, remove the corresponding match
    if (mostRecent.selectionType === 'like' && user.partnerId) {
      await deleteMatchForName(ctx, user._id, user.partnerId, mostRecent.nameId);
    }

    await ctx.db.delete(mostRecent._id);

    // Counter sync (#183)
    const counterType = counterTypeFor(mostRecent.selectionType);
    if (counterType) {
      await adjustCounters(ctx, user, { [counterType]: -1 });
    }

    return {
      deletedSelectionId: mostRecent._id,
      nameId: mostRecent.nameId,
      name: name,
      selectionType: mostRecent.selectionType,
    };
  },
});

export const getSelectionStats = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return null;

    // (#183) Read running counters from the user row instead of collecting
    // every selection on every render of the explore screen's count pill.
    // Counters can be undefined for users predating this field — fall back
    // to a one-time count, but the next mutation will backfill.
    if (
      user.likedCount !== undefined &&
      user.rejectedCount !== undefined &&
      user.skippedCount !== undefined
    ) {
      const liked = user.likedCount;
      const rejected = user.rejectedCount;
      const skipped = user.skippedCount;
      return { liked, rejected, skipped, total: liked + rejected + skipped };
    }

    const [likedDocs, rejectedDocs, skippedDocs] = await Promise.all([
      ctx.db
        .query('selections')
        .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'like'))
        .collect(),
      ctx.db
        .query('selections')
        .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'reject'))
        .collect(),
      ctx.db
        .query('selections')
        .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'skip'))
        .collect(),
    ]);

    const liked = likedDocs.length;
    const rejected = rejectedDocs.length;
    const skipped = skippedDocs.length;

    return { liked, rejected, skipped, total: liked + rejected + skipped };
  },
});

/**
 * Selection state for a set of names (#292). Powers the Shortlist
 * search-to-add results: each search hit needs to know whether the current
 * user already has a selection for it (so the row can show a remove vs add
 * affordance) and, if so, the selectionId to act on. Bounded to
 * BULK_SELECTION_LIMIT name ids so a single query can't fan out unboundedly.
 */
export const getSelectionStatesForNames = query({
  args: {
    nameIds: v.array(v.id('names')),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return [];

    const ids = args.nameIds.slice(0, BULK_SELECTION_LIMIT);
    const states = await Promise.all(
      ids.map(async (nameId) => {
        // collect + oldest, mirroring recordSelection's dup-healing read so a
        // legacy duplicate (user, name) row doesn't throw .unique() here (#164).
        const rows = await ctx.db
          .query('selections')
          .withIndex('by_user_name', (q) => q.eq('userId', user._id).eq('nameId', nameId))
          .collect();
        const row = rows.sort((a, b) => a._creationTime - b._creationTime)[0];
        if (!row) return null;
        return {
          nameId,
          selectionType: row.selectionType,
          selectionId: row._id,
        };
      }),
    );

    return states.filter(
      (
        s,
      ): s is {
        nameId: Id<'names'>;
        selectionType: Doc<'selections'>['selectionType'];
        selectionId: Id<'selections'>;
      } => s !== null,
    );
  },
});

/**
 * Paginated liked names (#170). Returns one page at a time so engaged users
 * with hundreds of likes don't blow up Convex's 32k row limit and the
 * dashboard's render footprint stays bounded.
 *
 * Server-side sort: by liked-at via the by_user_type index. Name sort and
 * text search were dropped from the dashboard when pagination landed —
 * they don't fit a streaming-page model.
 *
 * The dashboard has no free-tier cap on liked names — all are returned to
 * the authenticated user. Server-side enforcement is not needed here.
 */
export const getLikedNamesPaginated = query({
  args: {
    paginationOpts: paginationOptsValidator,
    sortBy: v.optional(v.union(v.literal('liked_newest'), v.literal('liked_oldest'))),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) {
      return { page: [], isDone: true, continueCursor: '' };
    }

    const order = args.sortBy === 'liked_oldest' ? 'asc' : 'desc';
    const result = await ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'like'))
      .order(order)
      .paginate(args.paginationOpts);

    const nameIds = [...new Set(result.page.map((s) => s.nameId))];
    const names = await Promise.all(nameIds.map((id) => ctx.db.get(id)));
    const nameMap = new Map(nameIds.map((id, i) => [id, names[i]]));

    const hydrated = result.page
      .map((s) => ({
        selectionId: s._id,
        likedAt: s.createdAt,
        name: nameMap.get(s.nameId) ?? null,
      }))
      .filter(
        (
          item,
        ): item is {
          selectionId: Id<'selections'>;
          likedAt: number;
          name: NonNullable<typeof item.name>;
        } => item.name !== null,
      );

    return {
      page: hydrated,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const removeFromLiked = mutation({
  args: {
    selectionId: v.id('selections'),
  },
  handler: async (ctx, args) => {
    let user = await getCurrentUserOrThrow(ctx);
    user = await ensureCountersBackfilled(ctx, user);

    const selection = await ctx.db.get(args.selectionId);
    if (!selection) {
      throw convexError('SELECTION_NOT_FOUND', 'Selection not found');
    }

    if (selection.userId !== user._id) {
      throw convexError('NOT_AUTHORIZED', 'Not authorized to remove this selection');
    }

    // Delete corresponding match if the user has a partner
    if (user.partnerId) {
      await deleteMatchForName(ctx, user._id, user.partnerId, selection.nameId);
    }

    await ctx.db.delete(args.selectionId);

    // Counter sync (#183)
    const counterType = counterTypeFor(selection.selectionType);
    if (counterType) {
      await adjustCounters(ctx, user, { [counterType]: -1 });
    }

    return { success: true };
  },
});

/**
 * Paginated rejected names (#170). See getLikedNamesPaginated for shape
 * rationale. No free-tier gate — rejected names aren't capped.
 */
export const getRejectedNamesPaginated = query({
  args: {
    paginationOpts: paginationOptsValidator,
    sortBy: v.optional(v.union(v.literal('rejected_newest'), v.literal('rejected_oldest'))),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) {
      return { page: [], isDone: true, continueCursor: '' };
    }

    const order = args.sortBy === 'rejected_oldest' ? 'asc' : 'desc';
    const result = await ctx.db
      .query('selections')
      .withIndex('by_user_type', (q) => q.eq('userId', user._id).eq('selectionType', 'reject'))
      .order(order)
      .paginate(args.paginationOpts);

    const nameIds = [...new Set(result.page.map((s) => s.nameId))];
    const names = await Promise.all(nameIds.map((id) => ctx.db.get(id)));
    const nameMap = new Map(nameIds.map((id, i) => [id, names[i]]));

    const hydrated = result.page
      .map((s) => ({
        selectionId: s._id,
        rejectedAt: s.createdAt,
        name: nameMap.get(s.nameId) ?? null,
      }))
      .filter(
        (
          item,
        ): item is {
          selectionId: Id<'selections'>;
          rejectedAt: number;
          name: NonNullable<typeof item.name>;
        } => item.name !== null,
      );

    return {
      page: hydrated,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const restoreToQueue = mutation({
  args: {
    selectionId: v.id('selections'),
  },
  handler: async (ctx, args) => {
    let user = await getCurrentUserOrThrow(ctx);
    user = await ensureCountersBackfilled(ctx, user);

    const selection = await ctx.db.get(args.selectionId);
    if (!selection) {
      throw convexError('SELECTION_NOT_FOUND', 'Selection not found');
    }

    if (selection.userId !== user._id) {
      throw convexError('NOT_AUTHORIZED', 'Not authorized to restore this selection');
    }

    // Defense in depth (#173): restoreToQueue is only wired up for rejected
    // names today (which have no match), but if it's ever called on a like
    // we must delete the corresponding match — same as removeFromLiked —
    // or we'd leave an orphan match row that breaks match-toast suppression.
    if (selection.selectionType === 'like' && user.partnerId) {
      await deleteMatchForName(ctx, user._id, user.partnerId, selection.nameId);
    }

    await ctx.db.delete(args.selectionId);

    // Counter sync (#183)
    const counterType = counterTypeFor(selection.selectionType);
    if (counterType) {
      await adjustCounters(ctx, user, { [counterType]: -1 });
    }

    return { success: true };
  },
});

// NOTE on atomicity (#230): Convex mutations are a single transaction. If
// any per-item call throws, the WHOLE mutation rolls back — nothing is
// deleted/hidden. The returned count is therefore only meaningful on full
// success; callers should treat a thrown error as "nothing happened", not a
// partial result. We intentionally don't try/catch per item: silently
// swallowing a mid-batch error would leave counts and matches inconsistent.

export const bulkDeleteSelections = mutation({
  args: {
    selectionIds: v.array(v.id('selections')),
  },
  handler: async (ctx, args) => {
    if (args.selectionIds.length > BULK_SELECTION_LIMIT) {
      throw convexError(
        'BULK_LIMIT_EXCEEDED',
        `Cannot delete more than ${BULK_SELECTION_LIMIT} selections at once`,
      );
    }
    const user = await getCurrentUserOrThrow(ctx);

    let deletedCount = 0;
    for (const selectionId of args.selectionIds) {
      const selection = await ctx.db.get(selectionId);
      if (!selection || selection.userId !== user._id) continue;

      if (selection.selectionType === 'like' && user.partnerId) {
        await deleteMatchForName(ctx, user._id, user.partnerId, selection.nameId);
      }

      await ctx.db.delete(selectionId);
      deletedCount++;
    }

    // Recompute counters from scratch after the batch (#183). Bulk ops are
    // rare and already O(n), so the extra collect is cheap relative to the
    // deletes — and recomputing self-heals any historical counter drift
    // instead of compounding it via deltas.
    await recomputeCounters(ctx, user._id);

    return { success: true, deletedCount };
  },
});

export const bulkHideSelections = mutation({
  args: {
    selectionIds: v.array(v.id('selections')),
  },
  handler: async (ctx, args) => {
    if (args.selectionIds.length > BULK_SELECTION_LIMIT) {
      throw convexError(
        'BULK_LIMIT_EXCEEDED',
        `Cannot hide more than ${BULK_SELECTION_LIMIT} selections at once`,
      );
    }
    const user = await getCurrentUserOrThrow(ctx);
    const now = Date.now();

    let hiddenCount = 0;
    for (const selectionId of args.selectionIds) {
      const selection = await ctx.db.get(selectionId);
      if (!selection || selection.userId !== user._id) continue;

      if (selection.selectionType === 'like' && user.partnerId) {
        await deleteMatchForName(ctx, user._id, user.partnerId, selection.nameId);
      }

      await ctx.db.patch(selectionId, {
        selectionType: 'hidden',
        updatedAt: now,
      });
      hiddenCount++;
    }

    // Recompute from scratch after the batch (#183) — see bulkDeleteSelections.
    await recomputeCounters(ctx, user._id);

    return { success: true, hiddenCount };
  },
});

export const hidePermanently = mutation({
  args: {
    selectionId: v.id('selections'),
  },
  handler: async (ctx, args) => {
    let user = await getCurrentUserOrThrow(ctx);
    user = await ensureCountersBackfilled(ctx, user);

    const selection = await ctx.db.get(args.selectionId);
    if (!selection) {
      throw convexError('SELECTION_NOT_FOUND', 'Selection not found');
    }

    if (selection.userId !== user._id) {
      throw convexError('NOT_AUTHORIZED', 'Not authorized to hide this selection');
    }

    if (selection.selectionType === 'like' && user.partnerId) {
      await deleteMatchForName(ctx, user._id, user.partnerId, selection.nameId);
    }

    // Counter sync (#183) — hidden doesn't count toward stats.
    const counterType = counterTypeFor(selection.selectionType);
    if (counterType) {
      await adjustCounters(ctx, user, { [counterType]: -1 });
    }

    await ctx.db.patch(args.selectionId, {
      selectionType: 'hidden',
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});
