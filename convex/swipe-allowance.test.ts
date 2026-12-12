import { describe, expect, test } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { FREE_DAILY_SWIPES } from '../constants/purchases';
import { FREE_DAILY_SWIPE_ALLOWANCE } from './selections';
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
  });

  test('an unlinked free user is stopped after the allowance, and nothing is recorded', async () => {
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

  test('linked partners are never limited', async () => {
    const t = newTest();
    const { aId, asA } = await seedPair(t);
    await t.run((ctx) =>
      ctx.db.patch(aId, { swipeAllowanceDay: DAY, swipeAllowanceUsed: FREE_DAILY_SWIPE_ALLOWANCE }),
    );
    const [nameId] = await seedNames(t, 1);

    const result = await asA.mutation(api.selections.recordSelection, {
      nameId: nameId!,
      selectionType: 'like',
      dayKey: DAY,
    });
    expect(result.selectionId).not.toBeNull();
    const allowance = await asA.query(api.selections.getSwipeAllowance, { dayKey: DAY });
    expect(allowance).toMatchObject({ limited: false, remaining: null });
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
