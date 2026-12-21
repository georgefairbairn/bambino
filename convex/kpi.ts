import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalAction, internalQuery } from './_generated/server';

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
    }));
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

type KpiUser = { id: string; partnerId: string | null; test: boolean };

export function summarise(
  users: KpiUser[],
  matches: (readonly [string, string, number])[],
  opts: { weeks: number; utcOffsetHours: number; now: number },
) {
  const test = new Set(users.filter((u) => u.test).map((u) => u.id));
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
  const linked = new Set<string>();
  for (const u of users) {
    if (u.test || !u.partnerId || test.has(u.partnerId)) continue;
    linked.add(u.id < u.partnerId ? `${u.id}|${u.partnerId}` : `${u.partnerId}|${u.id}`);
  }
  let linkedWithMatch = 0;
  for (const c of linked) if (firstMatch.has(c)) linkedWithMatch += 1;

  return {
    timezoneUtcOffsetHours: opts.utcOffsetHours,
    currentWeekPartial: true,
    weeks, // newest first; weeks[0] is the week in progress
    linkedCouplesNow: linked.size,
    linkedCouplesWithMatchNow: linkedWithMatch,
    couplesEverMatched: firstMatch.size,
  };
}

export const matchedCouples = internalAction({
  // Vancouver is UTC-8 (UTC-7 in summer); weeks run Monday to Sunday there.
  args: { weeks: v.optional(v.number()), utcOffsetHours: v.optional(v.number()) },
  handler: async (ctx, args): Promise<ReturnType<typeof summarise>> => {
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
    return summarise(users, matches, {
      weeks: args.weeks ?? 6,
      utcOffsetHours: args.utcOffsetHours ?? -8,
      now: Date.now(),
    });
  },
});
