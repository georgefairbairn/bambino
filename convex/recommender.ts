import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalAction, internalQuery } from './_generated/server';
import { runReplay, type NameFeatures, type ReplayResult, type Swipe } from './recommenderEval';

/**
 * Smarter swipe queue, phase 0 (#145): an offline replay that measures how
 * well each candidate signal (popularity, Bambino-wide like rate, co-like
 * similarity, per-user content taste, partner's likes) would have ordered
 * users' real past swipes. Read-only; returns aggregates only, so the output
 * is safe to print in a public Actions log. Nothing here changes the queue.
 *
 * Run: npx convex run recommender:replay   (.github/workflows/queue-replay.yml on prod)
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

export const replay = internalAction({
  args: {},
  handler: async (ctx): Promise<ReplayResult> => {
    const users = await ctx.runQuery(internal.recommender.replayUsers, {});
    const userIdx = new Map<string, number>();
    users.forEach((u, i) => userIdx.set(u.id, i));
    const partnerOf = users.map((u) =>
      u.partnerId !== null && userIdx.has(u.partnerId) ? userIdx.get(u.partnerId)! : null,
    );

    const names: NameFeatures[] = [];
    const nameIdx = new Map<string, number>();
    let cursor: string | null = null;
    for (;;) {
      const page: {
        rows: (NameFeatures & { id: string })[];
        cursor: string;
        done: boolean;
      } = await ctx.runQuery(internal.recommender.namesPage, { cursor });
      for (const { id, ...f } of page.rows) {
        nameIdx.set(id, names.length);
        names.push(f);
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

    return runReplay({ swipes, names, partnerOf });
  },
});
