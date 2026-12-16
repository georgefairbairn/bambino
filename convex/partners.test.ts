import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import {
  allMatches,
  getUser,
  newTest,
  seedMatch,
  seedName,
  seedPair,
  seedUser,
} from './test.helpers';

// linkPartner schedules a push; drain it on fake timers inside each test.
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('linkPartner', () => {
  test('links both sides, rotates the used code and backfills shared likes as matches', async () => {
    const t = newTest();
    const joinerId = await seedUser(t, { clerkId: 'clerk_joiner' });
    const ownerId = await seedUser(t, { clerkId: 'clerk_owner', shareCode: 'ABCD2345' });
    const both = await seedName(t, 'Ada');
    const onlyJoiner = await seedName(t, 'Bea');
    const asJoiner = t.withIdentity({ subject: 'clerk_joiner' });
    const asOwner = t.withIdentity({ subject: 'clerk_owner' });
    await asJoiner.mutation(api.selections.recordSelection, {
      nameId: both,
      selectionType: 'like',
    });
    await asJoiner.mutation(api.selections.recordSelection, {
      nameId: onlyJoiner,
      selectionType: 'like',
    });
    await asOwner.mutation(api.selections.recordSelection, { nameId: both, selectionType: 'like' });

    // Lowercase with spaces still works.
    const result = await asJoiner.mutation(api.partners.linkPartner, { code: 'abcd 2345' });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(result).toEqual({ success: true, bonusSwipes: 100 });
    const joiner = await getUser(t, joinerId);
    const owner = await getUser(t, ownerId);
    expect(joiner?.partnerId).toBe(ownerId);
    expect(owner?.partnerId).toBe(joinerId);
    expect(owner?.shareCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(owner?.shareCode).not.toBe('ABCD2345');

    const matches = await allMatches(t);
    expect(matches).toHaveLength(1);
    expect(matches[0]!.nameId).toBe(both);
    expect(matches[0]!.user1Id < matches[0]!.user2Id).toBe(true);
  });

  test('refuses bad codes, own code and existing partners', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_me', shareCode: 'MEME2345' });
    const asMe = t.withIdentity({ subject: 'clerk_me' });

    await expect(asMe.mutation(api.partners.linkPartner, { code: 'short' })).rejects.toThrow(
      /INVALID_SHARE_CODE/,
    );
    await expect(asMe.mutation(api.partners.linkPartner, { code: 'ZZZZ9999' })).rejects.toThrow(
      /CODE_NOT_FOUND/,
    );
    await expect(asMe.mutation(api.partners.linkPartner, { code: 'MEME2345' })).rejects.toThrow(
      /CANNOT_LINK_SELF/,
    );
  });

  test('refuses to link when either side already has a partner', async () => {
    const t = newTest();
    const { asA } = await seedPair(t);
    await seedUser(t, { clerkId: 'clerk_free', shareCode: 'FREE2345' });
    await expect(asA.mutation(api.partners.linkPartner, { code: 'FREE2345' })).rejects.toThrow(
      /PARTNER_ALREADY_LINKED/,
    );

    await t.run(async (ctx) => {
      const a = await ctx.db
        .query('users')
        .withIndex('by_clerk_id', (q) => q.eq('clerkId', 'clerk_a'))
        .first();
      await ctx.db.patch(a!._id, { shareCode: 'AAAA2345' });
    });
    await expect(
      t
        .withIdentity({ subject: 'clerk_free' })
        .mutation(api.partners.linkPartner, { code: 'AAAA2345' }),
    ).rejects.toThrow(/TARGET_ALREADY_HAS_PARTNER/);
  });

  test('asks the joiner to confirm their name first', async () => {
    const t = newTest();
    const joinerId = await seedUser(t, { clerkId: 'clerk_unnamed', nameConfirmed: false });
    await seedUser(t, { clerkId: 'clerk_owner', shareCode: 'ABCD2345' });

    const result = await t
      .withIdentity({ subject: 'clerk_unnamed' })
      .mutation(api.partners.linkPartner, { code: 'ABCD2345' });

    expect(result).toEqual({ error: 'NAME_NOT_CONFIRMED' });
    expect((await getUser(t, joinerId))?.partnerId).toBeUndefined();
  });

  test('locks out a user after 10 attempts in a minute', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_guesser' });
    const asGuesser = t.withIdentity({ subject: 'clerk_guesser' });

    for (let i = 0; i < 10; i++) {
      const res = await asGuesser.mutation(api.partners.previewPartnerByCode, { code: 'ZZZZ9999' });
      expect(res).toEqual({ error: 'not_found' });
    }
    await expect(
      asGuesser.mutation(api.partners.previewPartnerByCode, { code: 'ZZZZ9999' }),
    ).rejects.toThrow(/RATE_LIMITED/);
    // Locked out of linking too.
    await expect(
      asGuesser.mutation(api.partners.linkPartner, { code: 'ZZZZ9999' }),
    ).rejects.toThrow(/RATE_LIMITED/);

    // The lock lifts after a minute.
    vi.advanceTimersByTime(61 * 1000);
    const res = await asGuesser.mutation(api.partners.previewPartnerByCode, { code: 'ZZZZ9999' });
    expect(res).toEqual({ error: 'not_found' });
  });
});

describe('previewPartnerByCode', () => {
  test('shows the code owner name without linking', async () => {
    const t = newTest();
    const meId = await seedUser(t, { clerkId: 'clerk_me' });
    await seedUser(t, { clerkId: 'clerk_owner', name: 'Robin', shareCode: 'ABCD2345' });

    const res = await t
      .withIdentity({ subject: 'clerk_me' })
      .mutation(api.partners.previewPartnerByCode, { code: 'ABCD2345' });

    expect(res).toMatchObject({ name: 'Robin' });
    expect((await getUser(t, meId))?.partnerId).toBeUndefined();
  });
});

describe('unlinkPartner', () => {
  test('clears both sides and deletes the couple matches', async () => {
    const t = newTest();
    const { aId, bId, asA } = await seedPair(t);
    await seedMatch(t, aId, bId, await seedName(t, 'Cleo'), { isChosen: true, notes: 'love it' });

    await asA.mutation(api.partners.unlinkPartner, {});

    expect((await getUser(t, aId))?.partnerId).toBeUndefined();
    expect((await getUser(t, bId))?.partnerId).toBeUndefined();
    expect(await allMatches(t)).toHaveLength(0);
  });

  test('starts a grace period for the partner who was sharing premium', async () => {
    const t = newTest();
    const { aId, bId, asA } = await seedPair(t, { aPremium: true });

    await asA.mutation(api.partners.unlinkPartner, {});

    expect((await getUser(t, bId))?.premiumRevokedAt).toBeTypeOf('number');
    expect((await getUser(t, aId))?.premiumRevokedAt).toBeUndefined();
  });

  test('fails without a partner', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_alone' });
    await expect(
      t.withIdentity({ subject: 'clerk_alone' }).mutation(api.partners.unlinkPartner, {}),
    ).rejects.toThrow(/NO_PARTNER_LINKED/);
  });
});

describe('regenerateShareCode', () => {
  test('mints a new valid code', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_code', shareCode: 'ABCD2345' });
    const { shareCode } = await t
      .withIdentity({ subject: 'clerk_code' })
      .mutation(api.partners.regenerateShareCode, {});
    expect(shareCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(shareCode).not.toBe('ABCD2345');
  });

  test('is refused once partnered', async () => {
    const t = newTest();
    const { asA } = await seedPair(t);
    await expect(asA.mutation(api.partners.regenerateShareCode, {})).rejects.toThrow(
      /PARTNER_ALREADY_LINKED/,
    );
  });
});

describe('getPartnerInfo', () => {
  test('returns the partner and drops a non-Clerk image url', async () => {
    const t = newTest();
    const { bId, asA } = await seedPair(t);
    await t.run((ctx) => ctx.db.patch(bId, { imageUrl: 'https://evil.example/track.png' }));

    const info = await asA.query(api.partners.getPartnerInfo, {});

    expect(info?.partner?._id).toBe(bId);
    expect(info?.partner?.name).toBe('Blair');
    expect(info?.partner?.imageUrl).toBeUndefined();
  });

  test('is null when signed out', async () => {
    const t = newTest();
    expect(await t.query(api.partners.getPartnerInfo, {})).toBeNull();
  });
});

describe('link celebration', () => {
  test('both partners get one, with their own bonus, until they dismiss it', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_joiner', name: 'Alex' });
    await seedUser(t, {
      clerkId: 'clerk_owner',
      name: 'Sam',
      shareCode: 'ABCD2345',
      isPremium: true,
      // Owner already used their one-off bonus on an earlier link.
      linkBonusGranted: true,
    });
    const asJoiner = t.withIdentity({ subject: 'clerk_joiner' });
    const asOwner = t.withIdentity({ subject: 'clerk_owner' });

    expect(await asJoiner.query(api.partners.getLinkCelebration, {})).toBeNull();
    await asJoiner.mutation(api.partners.linkPartner, { code: 'ABCD2345' });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await asJoiner.query(api.partners.getLinkCelebration, {})).toEqual({
      partnerName: 'Sam',
      partnerImageUrl: null,
      bonusSwipes: 100,
      partnerHasPremium: true,
    });
    expect(await asOwner.query(api.partners.getLinkCelebration, {})).toEqual({
      partnerName: 'Alex',
      partnerImageUrl: null,
      bonusSwipes: 0,
      partnerHasPremium: false,
    });

    await asJoiner.mutation(api.partners.dismissLinkCelebration, {});
    expect(await asJoiner.query(api.partners.getLinkCelebration, {})).toBeNull();
    expect(await asOwner.query(api.partners.getLinkCelebration, {})).not.toBeNull();
  });

  test('unlinking clears an unseen celebration on both sides', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_joiner' });
    await seedUser(t, { clerkId: 'clerk_owner', shareCode: 'ABCD2345' });
    const asJoiner = t.withIdentity({ subject: 'clerk_joiner' });
    const asOwner = t.withIdentity({ subject: 'clerk_owner' });
    await asJoiner.mutation(api.partners.linkPartner, { code: 'ABCD2345' });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    await asJoiner.mutation(api.partners.unlinkPartner, {});
    expect(await asJoiner.query(api.partners.getLinkCelebration, {})).toBeNull();
    expect(await asOwner.query(api.partners.getLinkCelebration, {})).toBeNull();
  });
});
