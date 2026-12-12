import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { FREE_DAILY_SWIPES, LINK_BONUS_SWIPES as APP_LINK_BONUS } from '../constants/purchases';
import { FREE_DAILY_SWIPE_ALLOWANCE, LINK_BONUS_SWIPES } from './selections';
import { getUser, newTest, seedName, seedPair, seedUser, type TestConvex } from './test.helpers';

const DAY = '2026-12-11';

async function seedNames(t: TestConvex, count: number): Promise<Id<'names'>[]> {
  const ids: Id<'names'>[] = [];
  for (let i = 0; i < count; i++) ids.push(await seedName(t, `Name${i}`));
  return ids;
}

describe('daily swipe allowance (#394)', () => {
  test('the app shows the same allowance the server enforces', () => {
    expect(FREE_DAILY_SWIPES).toBe(FREE_DAILY_SWIPE_ALLOWANCE);
    expect(APP_LINK_BONUS).toBe(LINK_BONUS_SWIPES);
  });

  test('a free user is stopped after the allowance, and nothing is recorded', async () => {
    const t = newTest();
    const userId = await seedUser(t, {
      clerkId: 'clerk_solo',
      swipeAllowanceDay: DAY,
      swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE - 1,
    });
    const [last, over] = await seedNames(t, 2);
    const asUser = t.withIdentity({ subject: 'clerk_solo' });

    const ok = await asUser.mutation(api.selections.recordSelection, {
      nameId: last!,
      selectionType: 'like',
      dayKey: DAY,
    });
    expect(ok.selectionId).not.toBeNull();
    expect((await getUser(t, userId))?.swipeAllowanceUsed).toBe(FREE_DAILY_SWIPE_ALLOWANCE);

    await expect(
      asUser.mutation(api.selections.recordSelection, {
        nameId: over!,
        selectionType: 'like',
        dayKey: DAY,
      }),
    ).rejects.toThrow(/DAILY_SWIPE_LIMIT/);
    const user = await getUser(t, userId);
    expect(user?.likedCount).toBe(1);
    expect(user?.swipeAllowanceUsed).toBe(FREE_DAILY_SWIPE_ALLOWANCE);

    const allowance = await asUser.query(api.selections.getSwipeAllowance, { dayKey: DAY });
    expect(allowance).toMatchObject({ limited: true, remaining: 0 });
  });

  test('a new day starts a fresh allowance', async () => {
    const t = newTest();
    const userId = await seedUser(t, {
      clerkId: 'clerk_solo',
      swipeAllowanceDay: DAY,
      swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE,
    });
    const [nameId] = await seedNames(t, 1);
    const asUser = t.withIdentity({ subject: 'clerk_solo' });

    const result = await asUser.mutation(api.selections.recordSelection, {
      nameId: nameId!,
      selectionType: 'reject',
      dayKey: '2026-12-12',
    });
    expect(result.selectionId).not.toBeNull();
    const user = await getUser(t, userId);
    expect(user?.swipeAllowanceDay).toBe('2026-12-12');
    expect(user?.swipeAllowanceUsed).toBe(1);
  });

  test('re-swiping an existing selection is allowed at the limit and uses no allowance', async () => {
    const t = newTest();
    const userId = await seedUser(t, { clerkId: 'clerk_solo' });
    const [nameId] = await seedNames(t, 1);
    const asUser = t.withIdentity({ subject: 'clerk_solo' });
    await asUser.mutation(api.selections.recordSelection, {
      nameId: nameId!,
      selectionType: 'reject',
      dayKey: DAY,
    });
    await t.run((ctx) => ctx.db.patch(userId, { swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE }));

    const result = await asUser.mutation(api.selections.recordSelection, {
      nameId: nameId!,
      selectionType: 'like',
      dayKey: DAY,
    });
    expect(result.selectionId).not.toBeNull();
    expect((await getUser(t, userId))?.swipeAllowanceUsed).toBe(FREE_DAILY_SWIPE_ALLOWANCE);
  });

  test('linked partners are limited too, unless one of them has Premium', async () => {
    const t = newTest();
    const { aId, asA } = await seedPair(t);
    await t.run((ctx) =>
      ctx.db.patch(aId, { swipeAllowanceDay: DAY, swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE }),
    );
    const [nameId] = await seedNames(t, 1);

    await expect(
      asA.mutation(api.selections.recordSelection, {
        nameId: nameId!,
        selectionType: 'like',
        dayKey: DAY,
      }),
    ).rejects.toThrow(/DAILY_SWIPE_LIMIT/);

    const paid = newTest();
    const pair = await seedPair(paid, { bPremium: true });
    await paid.run((ctx) =>
      ctx.db.patch(pair.aId, {
        swipeAllowanceDay: DAY,
        swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE,
      }),
    );
    const [paidName] = await seedNames(paid, 1);
    const result = await pair.asA.mutation(api.selections.recordSelection, {
      nameId: paidName!,
      selectionType: 'like',
      dayKey: DAY,
    });
    expect(result.selectionId).not.toBeNull();
    const allowance = await pair.asA.query(api.selections.getSwipeAllowance, { dayKey: DAY });
    expect(allowance).toMatchObject({ limited: false, remaining: null });
  });

  test('bonus swipes are spent after the daily allowance runs out', async () => {
    const t = newTest();
    const userId = await seedUser(t, {
      clerkId: 'clerk_bonus',
      swipeAllowanceDay: DAY,
      swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE,
      swipeBonusRemaining: 1,
    });
    const [first, second] = await seedNames(t, 2);
    const asUser = t.withIdentity({ subject: 'clerk_bonus' });

    expect(await asUser.query(api.selections.getSwipeAllowance, { dayKey: DAY })).toMatchObject({
      limited: true,
      bonus: 1,
      remaining: 1,
    });
    await asUser.mutation(api.selections.recordSelection, {
      nameId: first!,
      selectionType: 'like',
      dayKey: DAY,
    });
    const user = await getUser(t, userId);
    expect(user?.swipeBonusRemaining).toBe(0);
    expect(user?.swipeAllowanceUsed).toBe(FREE_DAILY_SWIPE_ALLOWANCE);

    await expect(
      asUser.mutation(api.selections.recordSelection, {
        nameId: second!,
        selectionType: 'like',
        dayKey: DAY,
      }),
    ).rejects.toThrow(/DAILY_SWIPE_LIMIT/);
  });

  test('a fresh day uses the daily allowance before any bonus', async () => {
    const t = newTest();
    const userId = await seedUser(t, { clerkId: 'clerk_bonus', swipeBonusRemaining: 5 });
    const [nameId] = await seedNames(t, 1);
    await t.withIdentity({ subject: 'clerk_bonus' }).mutation(api.selections.recordSelection, {
      nameId: nameId!,
      selectionType: 'like',
      dayKey: DAY,
    });
    const user = await getUser(t, userId);
    expect(user?.swipeBonusRemaining).toBe(5);
    expect(user?.swipeAllowanceUsed).toBe(1);
  });

  test('premium users without a partner are never limited', async () => {
    const t = newTest();
    await seedUser(t, {
      clerkId: 'clerk_paid',
      isPremium: true,
      swipeAllowanceDay: DAY,
      swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE,
    });
    const [nameId] = await seedNames(t, 1);

    const result = await t
      .withIdentity({ subject: 'clerk_paid' })
      .mutation(api.selections.recordSelection, {
        nameId: nameId!,
        selectionType: 'like',
        dayKey: DAY,
      });
    expect(result.selectionId).not.toBeNull();
  });

  test('older app builds that send no dayKey stay unlimited and untracked', async () => {
    const t = newTest();
    const userId = await seedUser(t, {
      clerkId: 'clerk_old',
      swipeAllowanceDay: DAY,
      swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE,
    });
    const [nameId] = await seedNames(t, 1);

    const result = await t
      .withIdentity({ subject: 'clerk_old' })
      .mutation(api.selections.recordSelection, { nameId: nameId!, selectionType: 'like' });
    expect(result.selectionId).not.toBeNull();
    expect((await getUser(t, userId))?.swipeAllowanceUsed).toBe(FREE_DAILY_SWIPE_ALLOWANCE);
  });

  test('a malformed dayKey is rejected', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_solo' });
    const [nameId] = await seedNames(t, 1);

    await expect(
      t.withIdentity({ subject: 'clerk_solo' }).mutation(api.selections.recordSelection, {
        nameId: nameId!,
        selectionType: 'like',
        dayKey: 'tomorrow',
      }),
    ).rejects.toThrow(/INVALID_DAY_KEY/);
  });
});

describe('link bonus (#394)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('both partners get the bonus the first time they link, and only once', async () => {
    const t = newTest();
    const aId = await seedUser(t, { clerkId: 'clerk_a', name: 'Alex', shareCode: 'ABCD2345' });
    const bId = await seedUser(t, {
      clerkId: 'clerk_b',
      name: 'Blair',
      swipeBonusRemaining: 3,
    });
    const asB = t.withIdentity({ subject: 'clerk_b' });

    const result = await asB.mutation(api.partners.linkPartner, { code: 'ABCD2345' });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(result).toMatchObject({ success: true, bonusSwipes: LINK_BONUS_SWIPES });
    expect((await getUser(t, aId))?.swipeBonusRemaining).toBe(LINK_BONUS_SWIPES);
    expect((await getUser(t, bId))?.swipeBonusRemaining).toBe(LINK_BONUS_SWIPES + 3);

    // Unlink and relink: no second bonus for either account.
    await asB.mutation(api.partners.unlinkPartner, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const code = (await getUser(t, aId))?.shareCode;
    const again = await asB.mutation(api.partners.linkPartner, { code: code! });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(again).toMatchObject({ success: true, bonusSwipes: 0 });
    expect((await getUser(t, aId))?.swipeBonusRemaining).toBe(LINK_BONUS_SWIPES);
    expect((await getUser(t, bId))?.swipeBonusRemaining).toBe(LINK_BONUS_SWIPES + 3);
  });
});
