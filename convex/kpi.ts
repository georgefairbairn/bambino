import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalAction, internalQuery } from './_generated/server';
import type { Id } from './_generated/dataModel';
import type { GenderFilter } from './genderFilter';

/**
 * Product & Eng KPI: matched couples per week (issue #815). A couple counts in
 * a week when at least one of its matches was made that week (by swiping, or
 * by the backfill when they linked). Test accounts are left out, the same way
 * as the swipe study. Returns counts only, no ids, so the output is safe to
 * print in a (public) Actions log: kpi-readout.yml runs it on production.
 *
 * Run: npx convex run kpi:matchedCouples '{"weeks": 6}'
 */

const PAGE = 8000;
const DAY = 24 * 60 * 60 * 1000;

export const isTestEmail = (email: string) => {
  const e = email.toLowerCase();
  return e.includes('clerk_test') || e.endsWith('@bambinobaby.xyz') || e.includes('appreview');
};

export const matchesPage = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query('matches').paginate({ cursor, numItems: PAGE });
    return {
      rows: page.page.map((m) => [m.user1Id, m.user2Id, m.matchedAt] as const),
      cursor: page.continueCursor,
      done: page.isDone,
    };
  },
});

export const kpiUsers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query('users').collect();
    return users.map((u) => ({
      id: u._id,
      partnerId: u.partnerId ?? null,
      test: isTestEmail(u.email),
      genderFilter: u.genderFilter ?? 'both',
    }));
  },
});

/** Which of these users have liked at least one name. One index read each. */
export const usersWithLikes = internalQuery({
  args: { userIds: v.array(v.id('users')) },
  handler: async (ctx, { userIds }) => {
    const liked = await Promise.all(
      userIds.map((userId) =>
        ctx.db
          .query('selections')
          .withIndex('by_user_type', (q) => q.eq('userId', userId).eq('selectionType', 'like'))
          .first(),
      ),
    );
    return userIds.filter((_, i) => liked[i] !== null);
  },
});

/** Start (ms) of the Monday-to-Sunday week holding `ts`, in a fixed UTC offset. */
export function weekStart(ts: number, utcOffsetHours: number): number {
  const local = ts + utcOffsetHours * 3600 * 1000;
  const day = Math.floor(local / DAY);
  // 1970-01-01 was a Thursday: (day + 3) % 7 is days since Monday.
  const monday = day - ((day + 3) % 7);
  return monday * DAY - utcOffsetHours * 3600 * 1000;
}

const isoDate = (ms: number, utcOffsetHours: number) =>
  new Date(ms + utcOffsetHours * 3600 * 1000).toISOString().slice(0, 10);

type Week = {
  week: string; // Monday, local date
  matchedCouples: number; // couples with 1+ match made this week
  newMatchedCouples: number; // of those, couples whose first match it was
  matches: number;
};

type KpiUser = {
  id: Id<'users'>;
  partnerId: Id<'users'> | null;
  test: boolean;
  genderFilter: GenderFilter;
};

/** Couples linked right now, both real accounts, each listed once. */
export function linkedCouples(users: KpiUser[]): [KpiUser, KpiUser][] {
  const byId = new Map(users.map((u) => [u.id, u]));
  const couples: [KpiUser, KpiUser][] = [];
  for (const u of users) {
    const partner = u.partnerId ? byId.get(u.partnerId) : undefined;
    // user1Id < user2Id, the same order matches are stored in.
    if (!partner || u.test || partner.test || u.id >= partner.id) continue;
    couples.push([u, partner]);
  }
  return couples;
}

type FilterPair = 'same' | 'oneIsBoth' | 'opposite';

function filterPair([a, b]: [KpiUser, KpiUser]): FilterPair {
  if (a.genderFilter === b.genderFilter) return 'same';
  return a.genderFilter === 'both' || b.genderFilter === 'both' ? 'oneIsBoth' : 'opposite';
}

/**
 * Why some linked couples have no match (#902): a partner who hasn't liked
 * anything can't match, and of the rest, do differing Boy/Girl/Both filters
 * go with having no match? Filters are as set now, not when they swiped.
 */
export function matchBreakdown(
  couples: [KpiUser, KpiUser][],
  matched: Set<string>,
  withLikes: Set<string>,
) {
  const byFilters: Record<FilterPair, { couples: number; withMatch: number }> = {
    same: { couples: 0, withMatch: 0 },
    oneIsBoth: { couples: 0, withMatch: 0 },
    opposite: { couples: 0, withMatch: 0 },
  };
  let waitingForLikes = 0;
  for (const couple of couples) {
    const [a, b] = couple;
    const hasMatch = matched.has(`${a.id}|${b.id}`);
    if (!hasMatch && !(withLikes.has(a.id) && withLikes.has(b.id))) {
      waitingForLikes += 1;
      continue;
    }
    const entry = byFilters[filterPair(couple)];
    entry.couples += 1;
    if (hasMatch) entry.withMatch += 1;
  }
  return { waitingForLikes, byFilters };
}

export function summarise(
  users: KpiUser[],
  matches: (readonly [string, string, number])[],
  opts: { weeks: number; utcOffsetHours: number; now: number },
) {
  const test = new Set<string>(users.filter((u) => u.test).map((u) => u.id));
  const byWeek = new Map<number, { couples: Set<string>; matches: number }>();
  const firstMatch = new Map<string, number>();
  for (const [a, b, at] of matches) {
    if (test.has(a) || test.has(b)) continue;
    const couple = a < b ? `${a}|${b}` : `${b}|${a}`;
    const wk = weekStart(at, opts.utcOffsetHours);
    const entry = byWeek.get(wk) ?? { couples: new Set<string>(), matches: 0 };
    entry.couples.add(couple);
    entry.matches += 1;
    byWeek.set(wk, entry);
    firstMatch.set(couple, Math.min(firstMatch.get(couple) ?? Infinity, at));
  }
  const firstWeekCounts = new Map<number, number>();
  for (const at of firstMatch.values()) {
    const wk = weekStart(at, opts.utcOffsetHours);
    firstWeekCounts.set(wk, (firstWeekCounts.get(wk) ?? 0) + 1);
  }

  const current = weekStart(opts.now, opts.utcOffsetHours);
  const weeks: Week[] = [];
  for (let i = 0; i < opts.weeks; i++) {
    // Step back a week at a time; +12h absorbs a DST hour if an offset shifts.
    const wk = weekStart(current - i * 7 * DAY + 12 * 3600 * 1000, opts.utcOffsetHours);
    const entry = byWeek.get(wk);
    weeks.push({
      week: isoDate(wk, opts.utcOffsetHours),
      matchedCouples: entry?.couples.size ?? 0,
      newMatchedCouples: firstWeekCounts.get(wk) ?? 0,
      matches: entry?.matches ?? 0,
    });
  }

  // Couples linked right now (both real), and how many have 1+ match.
  const linked = linkedCouples(users);
  const linkedWithMatch = linked.filter(([a, b]) => firstMatch.has(`${a.id}|${b.id}`)).length;

  return {
    timezoneUtcOffsetHours: opts.utcOffsetHours,
    currentWeekPartial: true,
    weeks, // newest first; weeks[0] is the week in progress
    linkedCouplesNow: linked.length,
    linkedCouplesWithMatchNow: linkedWithMatch,
    couplesEverMatched: firstMatch.size,
  };
}

type Summary = ReturnType<typeof summarise>;
type Breakdown = ReturnType<typeof matchBreakdown>;

export const matchedCouples = internalAction({
  // Vancouver is UTC-8 (UTC-7 in summer); weeks run Monday to Sunday there.
  args: { weeks: v.optional(v.number()), utcOffsetHours: v.optional(v.number()) },
  handler: async (ctx, args): Promise<Summary & { linkedCoupleBreakdown: Breakdown }> => {
    const users: KpiUser[] = await ctx.runQuery(internal.kpi.kpiUsers, {});
    const matches: (readonly [string, string, number])[] = [];
    let cursor: string | null = null;
    for (;;) {
      const page: {
        rows: (readonly [string, string, number])[];
        cursor: string;
        done: boolean;
      } = await ctx.runQuery(internal.kpi.matchesPage, { cursor });
      matches.push(...page.rows);
      if (page.done) break;
      cursor = page.cursor;
    }
    const couples = linkedCouples(users);
    const matched = new Set(matches.map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`)));
    const unmatched = couples.filter(([a, b]) => !matched.has(`${a.id}|${b.id}`));
    const withLikes: string[] = await ctx.runQuery(internal.kpi.usersWithLikes, {
      userIds: unmatched.flatMap(([a, b]) => [a.id, b.id]),
    });
    return {
      ...summarise(users, matches, {
        weeks: args.weeks ?? 6,
        utcOffsetHours: args.utcOffsetHours ?? -8,
        now: Date.now(),
      }),
      linkedCoupleBreakdown: matchBreakdown(couples, matched, new Set(withLikes)),
    };
  },
});

const BACK_FROM_MS = 20 * 60 * 60 * 1000;
const BACK_TO_MS = 7 * DAY;
const QUIET_MS = 3 * DAY;

/**
 * Do couples come back after their first day (#987)? Nothing stores when a
 * couple linked, so a couple starts when its second partner signed up: most
 * people link during sign-up. Counts only, so it's safe in a public log.
 *
 * Run: npx convex run kpi:coupleReturn
 */
export const coupleReturn = internalQuery({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const users = await ctx.db.query('users').collect();
    const byId = new Map(users.map((u) => [u._id, u]));
    const couples = linkedCouples(
      users.map((u) => ({
        id: u._id,
        partnerId: u.partnerId ?? null,
        test: isTestEmail(u.email),
        genderFilter: u.genderFilter ?? 'both',
      })),
    );

    const rows = await Promise.all(
      couples.map(async ([a, b]) => {
        const pair = [byId.get(a.id)!, byId.get(b.id)!];
        const start = Math.max(...pair.map((u) => u.createdAt));
        const [match, back, recent] = await Promise.all([
          ctx.db
            .query('matches')
            .withIndex('by_user1_user2', (q) => q.eq('user1Id', a.id).eq('user2Id', b.id))
            .first(),
          Promise.all(
            pair.map((u) =>
              ctx.db
                .query('selections')
                .withIndex('by_user_createdAt', (q) =>
                  q
                    .eq('userId', u._id)
                    .gt('createdAt', start + BACK_FROM_MS)
                    .lt('createdAt', start + BACK_TO_MS),
                )
                .first(),
            ),
          ),
          Promise.all(
            pair.map((u) =>
              ctx.db
                .query('selections')
                .withIndex('by_user_createdAt', (q) =>
                  q.eq('userId', u._id).gt('createdAt', now - QUIET_MS),
                )
                .first(),
            ),
          ),
        ]);
        return {
          start,
          matched: match !== null,
          peopleBack: back.filter(Boolean).length,
          quiet: recent.every((s) => s === null),
          peopleWithPush: pair.filter((u) => u.pushToken && u.pushNotificationsEnabled !== false)
            .length,
        };
      }),
    );

    // Their first week has to be over, so nobody is counted too early.
    const since = now - (args.days ?? 30) * DAY;
    const cohort = rows.filter((r) => r.start > since && r.start <= now - BACK_TO_MS);
    const quiet = rows.filter((r) => r.quiet && r.matched);
    return {
      firstWeek: {
        couples: cohort.length,
        matched: cohort.filter((r) => r.matched).length,
        someoneSwipedAgain: cohort.filter((r) => r.peopleBack > 0).length,
        bothSwipedAgain: cohort.filter((r) => r.peopleBack === 2).length,
        someoneHasPush: cohort.filter((r) => r.peopleWithPush > 0).length,
      },
      // Matched couples where neither has swiped for three days. A nudge about
      // the other's likes (#968) can't reach these.
      quietNow: {
        couples: quiet.length,
        someoneHasPush: quiet.filter((r) => r.peopleWithPush > 0).length,
      },
    };
  },
});
