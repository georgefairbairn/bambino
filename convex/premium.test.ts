import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import { newTest, seedPair, seedUser } from './test.helpers';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('getEffectivePremiumStatus', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('signed out is not premium', async () => {
    const t = newTest();
    expect(await t.query(api.premium.getEffectivePremiumStatus, {})).toEqual({
      isPremium: false,
      isOwnPremium: false,
      isPartnerPremium: false,
    });
  });

  test('own purchase', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_paid', isPremium: true });
    const status = await t
      .withIdentity({ subject: 'clerk_paid' })
      .query(api.premium.getEffectivePremiumStatus, {});
    expect(status).toEqual({ isPremium: true, isOwnPremium: true, isPartnerPremium: false });
  });

  test("shared from a partner's purchase", async () => {
    const t = newTest();
    const { asB } = await seedPair(t, { aPremium: true });
    const status = await asB.query(api.premium.getEffectivePremiumStatus, {});
    expect(status).toEqual({
      isPremium: true,
      isOwnPremium: false,
      isPartnerPremium: true,
      partnerName: 'Alex',
    });
  });

  test('a grace period lasts 24 hours after losing shared premium', async () => {
    const t = newTest();
    const revokedAt = Date.now();
    await seedUser(t, { clerkId: 'clerk_grace', premiumRevokedAt: revokedAt });
    const asUser = t.withIdentity({ subject: 'clerk_grace' });

    vi.advanceTimersByTime(DAY_MS - 1000);
    expect(await asUser.query(api.premium.getEffectivePremiumStatus, {})).toEqual({
      isPremium: true,
      isOwnPremium: false,
      isPartnerPremium: false,
      gracePeriodEndsAt: revokedAt + DAY_MS,
    });

    vi.advanceTimersByTime(2000);
    expect((await asUser.query(api.premium.getEffectivePremiumStatus, {})).isPremium).toBe(false);
  });

  test('a free couple is not premium', async () => {
    const t = newTest();
    const { asA } = await seedPair(t);
    expect((await asA.query(api.premium.getEffectivePremiumStatus, {})).isPremium).toBe(false);
  });
});
