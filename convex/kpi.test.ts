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

describe('kpi.coupleReturn', () => {
  test('counts couples who swipe again in their first week, and the quiet ones', async () => {
    const t = newTest();
    const ivy = await seedName(t, 'Ivy');
    const now = Date.now();
    const couple = async (key: string, startDaysAgo: number, opts: { test?: boolean } = {}) => {
      const email = (side: string) =>
        opts.test ? `${key}${side}+clerk_test@example.com` : `${key}${side}@example.test`;
      // The first partner signed up two days before the couple was complete.
      const first = await seedUser(t, {
        clerkId: `${key}1`,
        email: email('1'),
        createdAt: now - (startDaysAgo + 2) * DAY,
        pushToken: key === 'back' ? 'token' : undefined,
      });
      const second = await seedUser(t, {
        clerkId: `${key}2`,
        email: email('2'),
        createdAt: now - startDaysAgo * DAY,
        // Has a token but switched notifications off: can't be reached.
        pushToken: 'token',
        pushNotificationsEnabled: false,
      });
      await t.run(async (ctx) => {
        await ctx.db.patch(first, { partnerId: second });
        await ctx.db.patch(second, { partnerId: first });
      });
      await seedMatch(t, first, second, ivy);
      return { first, second };
    };
    const swipe = (userId: Id<'users'>, daysAgo: number) =>
      t.run(async (ctx) => {
        const at = now - daysAgo * DAY;
        await ctx.db.insert('selections', {
          userId,
          nameId: ivy,
          selectionType: 'like',
          createdAt: at,
          updatedAt: at,
        });
      });

    const back = await couple('back', 10);
    await swipe(back.first, 10.5); // before they were a couple
    await swipe(back.first, 8);
    const gone = await couple('gone', 10);
    await swipe(gone.first, 9.9); // first day only
    await swipe(gone.second, 1); // back, but after their first week
    const fresh = await couple('fresh', 2); // first week not over
    await swipe(fresh.first, 1);
    const tester = await couple('tester', 10, { test: true });
    await swipe(tester.first, 8);

    expect(await t.query(internal.kpi.coupleReturn, {})).toEqual({
      firstWeek: {
        couples: 2,
        matched: 2,
        someoneSwipedAgain: 1,
        bothSwipedAgain: 0,
        someoneHasPush: 1,
      },
      quietNow: { couples: 1, someoneHasPush: 1 },
    });
  });
});
