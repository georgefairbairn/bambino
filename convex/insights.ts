import { v } from 'convex/values';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { internalAction, internalQuery } from './_generated/server';

/**
 * Swipe study for data-led PR and content (growth). Reads every like and
 * reject, and returns only aggregates: like rates per name and how often
 * linked couples split on a name. No user ids, emails or per-user rows leave
 * this file, so the output is safe to print in a (public) Actions log.
 * alsoLiked (people who liked X also liked Y) feeds the website's name pages;
 * every pair in it rests on at least MIN_COLIKERS people.
 *
 * Run: npx convex run insights:swipeStudy   (scripts/swipe-study.ts on prod)
 */

// A name needs this many deciding users (or couples) before it's reported,
// so no figure can be traced back to a handful of people.
export const MIN_USERS = 25;
export const MIN_COUPLES = 8;
// "Also liked" pairs: a name needs MIN_ALSO_LIKED_LIKERS people who liked it,
// and each suggested name must have been liked by at least MIN_COLIKERS of
// them. The pair count is what keeps a suggestion from pointing at a few
// people, so the base can sit below MIN_USERS (no like rate is published).
export const MIN_ALSO_LIKED_LIKERS = 10;
export const MIN_COLIKERS = 5;
// The website keeps only names it has pages for (and of the right gender),
// so return more than it shows.
const ALSO_LIKED_PER_NAME = 12;
const COVERAGE_STEPS = [5, 10, 15, 20, 25];
const PAGE = 6000;

export const selectionsPage = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query('selections').paginate({ cursor, numItems: PAGE });
    return {
      rows: page.page
        .filter((s) => s.selectionType === 'like' || s.selectionType === 'reject')
        .map((s) => [s.userId, s.nameId, s.selectionType === 'like' ? 1 : 0] as const),
      cursor: page.continueCursor,
      done: page.isDone,
    };
  },
});

// Real users only: E2E/test accounts (+clerk_test, App Review demo) are left out.
export const studyUsers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query('users').collect();
    const isTest = (email: string) =>
      email.includes('clerk_test') ||
      email.endsWith('@bambinobaby.xyz') ||
      email.includes('appreview');
    return users
      .filter((u) => !isTest(u.email.toLowerCase()))
      .map((u) => ({ id: u._id, partnerId: u.partnerId ?? null }));
  },
});

export const namesByIds = internalQuery({
  args: { ids: v.array(v.id('names')) },
  handler: async (ctx, { ids }) => {
    const out = [];
    for (const id of ids) {
      const n = await ctx.db.get(id);
      if (n)
        out.push({
          id,
          name: n.name,
          gender: n.primaryGender ?? n.gender,
          rank: n.currentRank ?? null,
        });
    }
    return out;
  },
});

type NameRow = { name: string; gender: string; usRank: number | null };

export const swipeStudy = internalAction({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.runQuery(internal.insights.studyUsers, {});
    const real = new Set<string>(users.map((u) => u.id));
    const partnerOf = new Map<string, string>();
    for (const u of users)
      if (u.partnerId && real.has(u.partnerId)) partnerOf.set(u.id, u.partnerId);

    // decisions[nameId][userId] = 1 like / 0 reject
    const decisions = new Map<string, Map<string, number>>();
    let swipes = 0;
    let likes = 0;
    let cursor: string | null = null;
    for (;;) {
      const page: { rows: (readonly [string, string, number])[]; cursor: string; done: boolean } =
        await ctx.runQuery(internal.insights.selectionsPage, { cursor });
      for (const [userId, nameId, like] of page.rows) {
        if (!real.has(userId)) continue;
        swipes++;
        likes += like;
        let m = decisions.get(nameId);
        if (!m) decisions.set(nameId, (m = new Map()));
        m.set(userId, like);
      }
      if (page.done) break;
      cursor = page.cursor;
    }

    const perName: {
      nameId: string;
      deciders: number;
      likeRate: number;
      couples: number;
      splitRate: number;
      bothLike: number;
    }[] = [];
    let couplePairs = 0;
    let oneLiked = 0;
    let bothLiked = 0;
    for (const [nameId, m] of decisions) {
      let couples = 0;
      let split = 0;
      let both = 0;
      for (const [userId, like] of m) {
        const p = partnerOf.get(userId);
        if (!p || userId > p) continue; // count each couple once
        const pl = m.get(p);
        if (pl === undefined) continue;
        couples++;
        if (like !== pl) split++;
        if (like && pl) both++;
      }
      couplePairs += couples;
      bothLiked += both;
      oneLiked += split + both;
      let liked = 0;
      for (const l of m.values()) liked += l;
      perName.push({
        nameId,
        deciders: m.size,
        likeRate: liked / m.size,
        couples,
        splitRate: couples ? split / couples : 0,
        bothLike: couples ? both / couples : 0,
      });
    }

    // People who liked X also liked: cosine similarity over shared likers.
    const likedBy = new Map<string, string[]>();
    const userLikes = new Map<string, string[]>();
    for (const [nameId, m] of decisions) {
      for (const [userId, like] of m) {
        if (!like) continue;
        let a = likedBy.get(nameId);
        if (!a) likedBy.set(nameId, (a = []));
        a.push(userId);
        let b = userLikes.get(userId);
        if (!b) userLikes.set(userId, (b = []));
        b.push(nameId);
      }
    }
    const alsoLikedIds = new Map<string, string[]>();
    for (const [nameId, likers] of likedBy) {
      if (likers.length < MIN_ALSO_LIKED_LIKERS) continue;
      const shared = new Map<string, number>();
      for (const u of likers)
        for (const other of userLikes.get(u)!)
          if (other !== nameId) shared.set(other, (shared.get(other) ?? 0) + 1);
      const ranked = [...shared]
        .filter(([, c]) => c >= MIN_COLIKERS)
        .map(
          ([other, c]) =>
            [other, c / Math.sqrt(likers.length * likedBy.get(other)!.length)] as const,
        )
        .sort((a, b) => b[1] - a[1])
        .slice(0, ALSO_LIKED_PER_NAME)
        .map(([other]) => other);
      if (ranked.length) alsoLikedIds.set(nameId, ranked);
    }

    const keep = perName.filter((r) => r.deciders >= MIN_USERS || r.couples >= MIN_COUPLES);
    const metaIds = new Set<string>(keep.map((r) => r.nameId));
    for (const [nameId, others] of alsoLikedIds) {
      metaIds.add(nameId);
      for (const o of others) metaIds.add(o);
    }
    const allIds = [...metaIds];
    const meta = new Map<string, NameRow>();
    for (let i = 0; i < allIds.length; i += 500) {
      const ids = allIds.slice(i, i + 500) as Id<'names'>[];
      for (const n of await ctx.runQuery(internal.insights.namesByIds, { ids })) {
        meta.set(n.id, { name: n.name, gender: n.gender, usRank: n.rank });
      }
    }
    const pct = (x: number) => Math.round(x * 1000) / 10;
    const row = (r: (typeof perName)[number]) => ({
      ...meta.get(r.nameId)!,
      likePct: pct(r.likeRate),
      splitPct: pct(r.splitRate),
      bothLikePct: pct(r.bothLike),
    });
    const byUsers = keep.filter((r) => r.deciders >= MIN_USERS && meta.has(r.nameId));
    const byCouples = keep.filter((r) => r.couples >= MIN_COUPLES && meta.has(r.nameId));
    const isGender = (g: string) => (r: (typeof perName)[number]) =>
      meta.get(r.nameId)!.gender === g;
    const top = (rows: typeof perName, by: (r: (typeof perName)[number]) => number, n = 25) =>
      [...rows]
        .sort((a, b) => by(b) - by(a))
        .slice(0, n)
        .map(row);

    return {
      generatedAt: new Date().toISOString(),
      thresholds: {
        minUsers: MIN_USERS,
        minCouples: MIN_COUPLES,
        minAlsoLikedLikers: MIN_ALSO_LIKED_LIKERS,
        minCoLikers: MIN_COLIKERS,
      },
      // How many names have at least N people who liked them (counts only),
      // to judge how far "also liked" can reach at each threshold.
      namesWithLikers: Object.fromEntries(
        COVERAGE_STEPS.map((n) => [n, [...likedBy.values()].filter((l) => l.length >= n).length]),
      ),
      totals: {
        swipesRounded: Math.round(swipes / 1000) * 1000,
        likePct: swipes ? pct(likes / swipes) : 0,
        // Of names one partner liked (couples who both decided), how often the other did too.
        partnerAlsoLikedPct: oneLiked ? pct(bothLiked / oneLiked) : 0,
        namesReported: byUsers.length,
        namesReportedForCouples: byCouples.length,
        couplePairsCompared: couplePairs >= 1000 ? Math.round(couplePairs / 1000) * 1000 : null,
      },
      mostLiked: {
        girls: top(byUsers.filter(isGender('female')), (r) => r.likeRate),
        boys: top(byUsers.filter(isGender('male')), (r) => r.likeRate),
      },
      leastLikedTop100: top(
        byUsers.filter((r) => (meta.get(r.nameId)!.usRank ?? 9999) <= 100),
        (r) => -r.likeRate,
      ),
      // Liked far more than their US rank suggests (outside the US top 300).
      underrated: top(
        byUsers.filter((r) => (meta.get(r.nameId)!.usRank ?? 9999) > 300),
        (r) => r.likeRate,
      ),
      mostDivisive: top(byCouples, (r) => r.splitRate),
      couplesAgreeMost: top(byCouples, (r) => r.bothLike),
      // Name -> up to 8 names most often liked by the same people, most similar first.
      alsoLiked: Object.fromEntries(
        [...alsoLikedIds]
          .filter(([id]) => meta.has(id))
          .map(([id, others]) => [
            meta.get(id)!.name,
            others.filter((o) => meta.has(o)).map((o) => meta.get(o)!.name),
          ])
          .sort((a, b) => (a[0] as string).localeCompare(b[0] as string)),
      ),
    };
  },
});
