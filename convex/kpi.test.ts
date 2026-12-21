import { describe, expect, test } from 'vitest';
import { internal } from './_generated/api';
import { summarise, weekStart } from './kpi';
import { newTest, seedMatch, seedName, seedUser } from './test.helpers';

const DAY = 24 * 60 * 60 * 1000;
// Monday 14 Dec 2026, 00:00 in Vancouver (UTC-8).
const MON_14 = Date.UTC(2026, 11, 14, 8);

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
      { id: 'a', partnerId: 'b', test: false },
      { id: 'b', partnerId: 'a', test: false },
      { id: 'c', partnerId: 'd', test: false },
      { id: 'd', partnerId: 'c', test: false },
      { id: 'e', partnerId: 'f', test: false }, // linked, no match yet
      { id: 'f', partnerId: 'e', test: false },
      { id: 't', partnerId: 'u', test: true },
      { id: 'u', partnerId: 't', test: false },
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
});
