import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import {
  internalAction,
  internalMutation,
  internalQuery,
  type ActionCtx,
} from './_generated/server';
import {
  contentKeys,
  runReplay,
  type NameFeatures,
  type ReplayResult,
  type Swipe,
} from './recommenderEval';

/**
 * Smarter swipe queue, phase 0 (#145): an offline replay that measures how
 * well each candidate signal (popularity, Bambino-wide like rate, co-like
 * similarity, per-user content taste, partner's likes) would have ordered
 * users' real past swipes. Read-only; returns aggregates only, so the output
 * is safe to print in a public Actions log. Nothing here changes the queue.
 *
 * Run: npx convex run recommender:replay   (.github/workflows/queue-replay.yml on prod)
 *
 * rebuildModel (weekly cron, and after each replay run) refreshes the two
 * small tables the live queue reads: nameStats and queueModel.
 */

const PAGE = 6000;

export const swipesPage = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query('selections').paginate({ cursor, numItems: PAGE });
    return {
      rows: page.page
        .filter((s) => s.selectionType === 'like' || s.selectionType === 'reject')
        .map((s) => [s.userId, s.nameId, s.selectionType === 'like' ? 1 : 0, s.createdAt] as const),
      cursor: page.continueCursor,
      done: page.isDone,
    };
  },
});

export const namesPage = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query('names').paginate({ cursor, numItems: 4000 });
    return {
      rows: page.page.map((n) => ({
        id: n._id,
        rank: n.currentRank ?? null,
        origin: n.origin,
        firstLetter: n.firstLetter,
        length: n.length,
        categories: n.categories ?? [],
      })),
      cursor: page.continueCursor,
      done: page.isDone,
    };
  },
});

// Real users only: E2E/test accounts (+clerk_test, App Review demo) are left out.
export const replayUsers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query('users').collect();
    const isTest = (email: string) =>
      email.includes('clerk_test') ||
      email.endsWith('@bambinobaby.xyz') ||
      email.includes('appreview');
    return users
      .filter((u) => !isTest(u.email.toLowerCase()))
      .map((u) => ({ id: u._id as string, partnerId: (u.partnerId ?? null) as string | null }));
  },
});

type Loaded = {
  names: (NameFeatures & { id: string })[];
  swipes: Swipe[];
  partnerOf: (number | null)[];
  users: number;
};

async function loadAll(ctx: ActionCtx): Promise<Loaded> {
  const users: { id: string; partnerId: string | null }[] = await ctx.runQuery(
    internal.recommender.replayUsers,
    {},
  );
  const userIdx = new Map<string, number>();
  users.forEach((u, i) => userIdx.set(u.id, i));
  const partnerOf = users.map((u) =>
    u.partnerId !== null && userIdx.has(u.partnerId) ? userIdx.get(u.partnerId)! : null,
  );

  const names: (NameFeatures & { id: string })[] = [];
  const nameIdx = new Map<string, number>();
  let cursor: string | null = null;
  for (;;) {
    const page: { rows: (NameFeatures & { id: string })[]; cursor: string; done: boolean } =
      await ctx.runQuery(internal.recommender.namesPage, { cursor });
    for (const row of page.rows) {
      nameIdx.set(row.id, names.length);
      names.push(row);
    }
    if (page.done) break;
    cursor = page.cursor;
  }

  const swipes: Swipe[] = [];
  cursor = null;
  for (;;) {
    const page: {
      rows: (readonly [string, string, number, number])[];
      cursor: string;
      done: boolean;
    } = await ctx.runQuery(internal.recommender.swipesPage, { cursor });
    for (const [userId, nameId, like, t] of page.rows) {
      const u = userIdx.get(userId);
      const n = nameIdx.get(nameId);
      if (u === undefined || n === undefined) continue;
      swipes.push({ u, n, like: like ? 1 : 0, t });
    }
    if (page.done) break;
    cursor = page.cursor;
  }
  return { names, swipes, partnerOf, users: users.length };
}

export const replay = internalAction({
  args: {},
  handler: async (ctx): Promise<ReplayResult> => {
    const { names, swipes, partnerOf } = await loadAll(ctx);
    return runReplay({ swipes, names, partnerOf });
  },
});

const STATS_BATCH = 500;

export const writeNameStats = internalMutation({
  args: {
    rows: v.array(v.object({ nameId: v.id('names'), likes: v.number(), swipes: v.number() })),
  },
  handler: async (ctx, { rows }) => {
    let changed = 0;
    for (const r of rows) {
      const existing = await ctx.db
        .query('nameStats')
        .withIndex('by_name', (q) => q.eq('nameId', r.nameId))
        .first();
      if (!existing) {
        if (r.swipes === 0) continue;
        await ctx.db.insert('nameStats', r);
        changed++;
      } else if (existing.likes !== r.likes || existing.swipes !== r.swipes) {
        await ctx.db.patch(existing._id, { likes: r.likes, swipes: r.swipes });
        changed++;
      }
    }
    return changed;
  },
});

export const writeQueueModel = internalMutation({
  args: {
    p0: v.number(),
    features: v.array(v.object({ key: v.string(), likes: v.number(), swipes: v.number() })),
    users: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('queueModel')
      .withIndex('by_key', (q) => q.eq('key', 'current'))
      .first();
    const doc = { key: 'current', ...args, builtAt: Date.now() };
    if (existing) await ctx.db.replace(existing._id, doc);
    else await ctx.db.insert('queueModel', doc);
  },
});

/** Refresh nameStats and queueModel from every real user's likes and rejects. */
export const rebuildModel = internalAction({
  args: {},
  handler: async (ctx): Promise<{ users: number; swipes: number; namesChanged: number }> => {
    const { names, swipes } = await loadAll(ctx);
    const likes = new Float64Array(names.length);
    const seen = new Float64Array(names.length);
    const featLikes = new Map<string, number>();
    const featSeen = new Map<string, number>();
    const swipers = new Set<number>();
    let totalLikes = 0;
    for (const s of swipes) {
      seen[s.n]!++;
      likes[s.n]! += s.like;
      totalLikes += s.like;
      swipers.add(s.u);
      const f = names[s.n]!;
      for (const k of contentKeys(f.origin, f.categories)) {
        featSeen.set(k, (featSeen.get(k) ?? 0) + 1);
        if (s.like) featLikes.set(k, (featLikes.get(k) ?? 0) + 1);
      }
    }

    let namesChanged = 0;
    for (let i = 0; i < names.length; i += STATS_BATCH) {
      const rows = names.slice(i, i + STATS_BATCH).map((n, j) => ({
        nameId: n.id as Id<'names'>,
        likes: likes[i + j]!,
        swipes: seen[i + j]!,
      }));
      namesChanged += await ctx.runMutation(internal.recommender.writeNameStats, { rows });
    }
    await ctx.runMutation(internal.recommender.writeQueueModel, {
      p0: swipes.length ? totalLikes / swipes.length : 0.04,
      features: [...featSeen].map(([key, sw]) => ({
        key,
        likes: featLikes.get(key) ?? 0,
        swipes: sw,
      })),
      users: swipers.size,
    });
    return { users: swipers.size, swipes: Math.round(swipes.length / 100) * 100, namesChanged };
  },
});
