import { describe, expect, test } from 'vitest';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import type { GenderFilter } from './genderFilter';
import { linkedCouples, matchBreakdown, summarise, weekStart } from './kpi';
import { newTest, seedMatch, seedName, seedUser } from './test.helpers';

const DAY = 24 * 60 * 60 * 1000;
// Monday 14 Dec 2026, 00:00 in Vancouver (UTC-8).
const MON_14 = Date.UTC(2026, 11, 14, 8);

const uid = (id: string) => id as Id<'users'>;
const kpiUser = (
  id: string,
  partnerId: string,
  opts: { test?: boolean; genderFilter?: GenderFilter } = {},
) => ({
  id: uid(id),
  partnerId: uid(partnerId),
  test: opts.test ?? false,
  genderFilter: opts.genderFilter ?? ('both' as const),
});

describe('kpi.weekStart', () => {
  test('finds the local Monday', () => {
    expect(weekStart(MON_14, -8)).toBe(MON_14);
    expect(weekStart(MON_14 + 6 * DAY + 23 * 3600 * 1000, -8)).toBe(MON_14); // Sun 23:00
    expect(weekStart(MON_14 - 1000, -8)).toBe(MON_14 - 7 * DAY); // Sun 23:59:59 before
  });
});

describe('kpi.summarise', () => {
  test('counts each couple once per week and skips test accounts', () => {
    const users = [
      kpiUser('a', 'b'),
      kpiUser('b', 'a'),
      kpiUser('c', 'd'),
      kpiUser('d', 'c'),
      kpiUser('e', 'f'), // linked, no match yet
      kpiUser('f', 'e'),
      kpiUser('t', 'u', { test: true }),
      kpiUser('u', 't'),
    ];
    const matches = [
      ['a', 'b', MON_14 - 3 * DAY], // a+b first matched the week before
      ['a', 'b', MON_14 + DAY],
      ['b', 'a', MON_14 + 2 * DAY],
      ['c', 'd', MON_14 + 5 * DAY],
      ['t', 'u', MON_14 + DAY], // test account
    ] as const;
    const out = summarise(users, [...matches], {
      weeks: 2,
      utcOffsetHours: -8,
      now: MON_14 + 7 * DAY + 3600 * 1000,
    });
    expect(out.weeks).toEqual([
      { week: '2026-12-21', matchedCouples: 0, newMatchedCouples: 0, matches: 0 },
      { week: '2026-12-14', matchedCouples: 2, newMatchedCouples: 1, matches: 3 },
    ]);
    expect(out.linkedCouplesNow).toBe(3);
    expect(out.linkedCouplesWithMatchNow).toBe(2);
    expect(out.couplesEverMatched).toBe(2);
  });
});

describe('kpi.matchBreakdown', () => {
  test('splits linked couples by filters, and sets aside those still waiting for likes', () => {
    const users = [
      kpiUser('a', 'b', { genderFilter: 'boy' }), // opposite, no match
      kpiUser('b', 'a', { genderFilter: 'girl' }),
      kpiUser('c', 'd', { genderFilter: 'boy' }), // one is both, matched
      kpiUser('d', 'c'),
      kpiUser('e', 'f', { genderFilter: 'girl' }), // same, no match
      kpiUser('f', 'e', { genderFilter: 'girl' }),
      kpiUser('g', 'h'), // h hasn't liked anything
      kpiUser('h', 'g'),
      kpiUser('t', 'u', { test: true }), // test account
      kpiUser('u', 't'),
    ];
    const couples = linkedCouples(users);
    expect(couples.map(([x, y]) => `${x.id}|${y.id}`)).toEqual(['a|b', 'c|d', 'e|f', 'g|h']);
    const out = matchBreakdown(couples, new Set(['c|d']), new Set(['a', 'b', 'e', 'f', 'g']));
    expect(out).toEqual({
      waitingForLikes: 1,
      byFilters: {
        same: { couples: 1, withMatch: 0 },
        oneIsBoth: { couples: 1, withMatch: 1 },
        opposite: { couples: 1, withMatch: 0 },
      },
    });
  });
});

describe('kpi.matchedCouples', () => {
  test('reads matches and users from the database', async () => {
    const t = newTest();
    const ivy = await seedName(t, 'Ivy');
    const a = await seedUser(t, { clerkId: 'a' });
    const b = await seedUser(t, { clerkId: 'b' });
    const x = await seedUser(t, { clerkId: 'x', email: 'x+clerk_test@example.com' });
    await t.run(async (ctx) => {
      await ctx.db.patch(a, { partnerId: b });
      await ctx.db.patch(b, { partnerId: a });
    });
    await seedMatch(t, a, b, ivy);
    await seedMatch(t, a, x, ivy);
    const out = await t.action(internal.kpi.matchedCouples, { weeks: 1 });
    expect(out.weeks[0]!.matchedCouples).toBe(1);
    expect(out.weeks[0]!.matches).toBe(1);
    expect(out.linkedCouplesWithMatchNow).toBe(1);
  });

  test('tells a couple with no likes yet from one that both like names', async () => {
    const t = newTest();
    const ivy = await seedName(t, 'Ivy');
    const rose = await seedName(t, 'Rose');
    const [a, b, c, d] = [
      await seedUser(t, { clerkId: 'a', genderFilter: 'boy' }),
      await seedUser(t, { clerkId: 'b', genderFilter: 'girl' }),
      await seedUser(t, { clerkId: 'c' }),
      await seedUser(t, { clerkId: 'd' }),
    ];
    await t.run(async (ctx) => {
      await ctx.db.patch(a, { partnerId: b });
      await ctx.db.patch(b, { partnerId: a });
      await ctx.db.patch(c, { partnerId: d });
      await ctx.db.patch(d, { partnerId: c });
      const now = Date.now();
      const swipe = (userId: Id<'users'>, nameId: Id<'names'>, selectionType: 'like' | 'reject') =>
        ctx.db.insert('selections', {
          userId,
          nameId,
          selectionType,
          createdAt: now,
          updatedAt: now,
        });
      await swipe(a, ivy, 'like');
      await swipe(b, rose, 'like');
      await swipe(c, ivy, 'like');
      await swipe(d, ivy, 'reject'); // d has swiped but liked nothing
    });
    const out = await t.action(internal.kpi.matchedCouples, { weeks: 1 });
    expect(out.linkedCoupleBreakdown).toEqual({
      waitingForLikes: 1,
      byFilters: {
        same: { couples: 0, withMatch: 0 },
        oneIsBoth: { couples: 0, withMatch: 0 },
        opposite: { couples: 1, withMatch: 0 },
      },
    });
  });
});
