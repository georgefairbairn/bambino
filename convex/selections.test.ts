import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import { allMatches, getUser, newTest, seedName, seedPair, seedUser } from './test.helpers';

// A new match schedules a push notification. Fake timers keep those scheduled
// functions from firing after a test has finished.
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('recordSelection', () => {
  test('a like with no partner records the selection and no match', async () => {
    const t = newTest();
    const userId = await seedUser(t, { clerkId: 'clerk_solo' });
    const nameId = await seedName(t, 'Iris');

    const result = await t
      .withIdentity({ subject: 'clerk_solo' })
      .mutation(api.selections.recordSelection, { nameId, selectionType: 'like' });

    expect(result.match).toBeNull();
    const user = await getUser(t, userId);
    expect(user?.likedCount).toBe(1);
    expect(user?.lifetimeSwipeCount).toBe(1);
    expect(await allMatches(t)).toHaveLength(0);
  });

  test('both partners liking a name creates one canonical match', async () => {
    const t = newTest();
    const { aId, bId, asA, asB } = await seedPair(t);
    const nameId = await seedName(t, 'Juno');

    const first = await asA.mutation(api.selections.recordSelection, {
      nameId,
      selectionType: 'like',
    });
    expect(first.match).toBeNull();

    const second = await asB.mutation(api.selections.recordSelection, {
      nameId,
      selectionType: 'like',
    });
    expect(second.match).not.toBeNull();
    expect(second.match?.isFirstMatch).toBe(true);
    expect(second.match?.name?.name).toBe('Juno');

    const matches = await allMatches(t);
    expect(matches).toHaveLength(1);
    expect(matches[0]!.user1Id < matches[0]!.user2Id).toBe(true);
    expect([matches[0]!.user1Id, matches[0]!.user2Id].sort()).toEqual([aId, bId].sort());
  });

  test('a later match is not reported as the first', async () => {
    const t = newTest();
    const { asA, asB } = await seedPair(t);
    for (const name of ['Ada', 'Bea']) {
      const nameId = await seedName(t, name);
      await asA.mutation(api.selections.recordSelection, { nameId, selectionType: 'like' });
      const res = await asB.mutation(api.selections.recordSelection, {
        nameId,
        selectionType: 'like',
      });
      expect(res.match?.isFirstMatch).toBe(name === 'Ada');
    }
  });

  test('a reject by the partner makes no match', async () => {
    const t = newTest();
    const { asA, asB } = await seedPair(t);
    const nameId = await seedName(t, 'Cleo');

    await asA.mutation(api.selections.recordSelection, { nameId, selectionType: 'like' });
    await asB.mutation(api.selections.recordSelection, { nameId, selectionType: 'reject' });

    expect(await allMatches(t)).toHaveLength(0);
  });

  test('changing a like to a reject removes the match and moves the counters', async () => {
    const t = newTest();
    const { aId, asA, asB } = await seedPair(t);
    const nameId = await seedName(t, 'Dora');
    await asA.mutation(api.selections.recordSelection, { nameId, selectionType: 'like' });
    await asB.mutation(api.selections.recordSelection, { nameId, selectionType: 'like' });
    expect(await allMatches(t)).toHaveLength(1);

    await asA.mutation(api.selections.recordSelection, { nameId, selectionType: 'reject' });

    expect(await allMatches(t)).toHaveLength(0);
    const a = await getUser(t, aId);
    expect(a?.likedCount).toBe(0);
    expect(a?.rejectedCount).toBe(1);
    // Re-swiping an existing name is not a new swipe.
    expect(a?.lifetimeSwipeCount).toBe(1);
  });

  test('requires sign-in', async () => {
    const t = newTest();
    const nameId = await seedName(t, 'Esme');
    await expect(
      t.mutation(api.selections.recordSelection, { nameId, selectionType: 'like' }),
    ).rejects.toThrow(/UNAUTHENTICATED/);
  });
});

describe('undoLastSelection', () => {
  test('undoes the most recently actioned selection and its match', async () => {
    const t = newTest();
    const { bId, asA, asB } = await seedPair(t);
    const older = await seedName(t, 'Fern');
    const newer = await seedName(t, 'Gia');

    await asA.mutation(api.selections.recordSelection, { nameId: newer, selectionType: 'like' });
    await asB.mutation(api.selections.recordSelection, { nameId: older, selectionType: 'reject' });
    await asB.mutation(api.selections.recordSelection, { nameId: newer, selectionType: 'like' });
    expect(await allMatches(t)).toHaveLength(1);

    const undone = await asB.mutation(api.selections.undoLastSelection, {});

    expect(undone?.nameId).toBe(newer);
    expect(undone?.selectionType).toBe('like');
    expect(await allMatches(t)).toHaveLength(0);
    const b = await getUser(t, bId);
    expect(b?.likedCount).toBe(0);
    expect(b?.rejectedCount).toBe(1);
  });

  test('returns null when there is nothing to undo', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_empty' });
    const result = await t
      .withIdentity({ subject: 'clerk_empty' })
      .mutation(api.selections.undoLastSelection, {});
    expect(result).toBeNull();
  });
});

describe('liked and rejected list actions', () => {
  test('removeFromLiked deletes the selection and the match', async () => {
    const t = newTest();
    const { aId, asA, asB } = await seedPair(t);
    const nameId = await seedName(t, 'Hana');
    const { selectionId } = await asA.mutation(api.selections.recordSelection, {
      nameId,
      selectionType: 'like',
    });
    await asB.mutation(api.selections.recordSelection, { nameId, selectionType: 'like' });

    await asA.mutation(api.selections.removeFromLiked, { selectionId });

    expect(await allMatches(t)).toHaveLength(0);
    expect((await getUser(t, aId))?.likedCount).toBe(0);
    const stats = await asA.query(api.selections.getSelectionStats, {});
    expect(stats).toEqual({ liked: 0, rejected: 0, skipped: 0, total: 0 });
  });

  test("a user cannot remove someone else's selection", async () => {
    const t = newTest();
    const { asA, asB } = await seedPair(t);
    const nameId = await seedName(t, 'Ivy');
    const { selectionId } = await asA.mutation(api.selections.recordSelection, {
      nameId,
      selectionType: 'like',
    });

    await expect(asB.mutation(api.selections.removeFromLiked, { selectionId })).rejects.toThrow(
      /NOT_AUTHORIZED/,
    );
    await expect(asB.mutation(api.selections.hidePermanently, { selectionId })).rejects.toThrow(
      /NOT_AUTHORIZED/,
    );
    await expect(asB.mutation(api.selections.restoreToQueue, { selectionId })).rejects.toThrow(
      /NOT_AUTHORIZED/,
    );
  });

  test('hidePermanently stops counting the name', async () => {
    const t = newTest();
    const userId = await seedUser(t, { clerkId: 'clerk_hide' });
    const asUser = t.withIdentity({ subject: 'clerk_hide' });
    const nameId = await seedName(t, 'Jade');
    const { selectionId } = await asUser.mutation(api.selections.recordSelection, {
      nameId,
      selectionType: 'reject',
    });

    await asUser.mutation(api.selections.hidePermanently, { selectionId });

    const row = await t.run((ctx) => ctx.db.get(selectionId));
    expect(row?.selectionType).toBe('hidden');
    expect((await getUser(t, userId))?.rejectedCount).toBe(0);
  });

  test('restoreToQueue puts a rejected name back in play', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_restore' });
    const asUser = t.withIdentity({ subject: 'clerk_restore' });
    const nameId = await seedName(t, 'Kira');
    const { selectionId } = await asUser.mutation(api.selections.recordSelection, {
      nameId,
      selectionType: 'reject',
    });

    await asUser.mutation(api.selections.restoreToQueue, { selectionId });

    expect(await t.run((ctx) => ctx.db.get(selectionId))).toBeNull();
    const states = await asUser.query(api.selections.getSelectionStatesForNames, {
      nameIds: [nameId],
    });
    expect(states).toEqual([]);
  });

  test('bulk delete skips other users, removes matches and recounts', async () => {
    const t = newTest();
    const { aId, asA, asB } = await seedPair(t);
    const shared = await seedName(t, 'Lena');
    const mine = await seedName(t, 'Mila');
    const sharedSel = await asA.mutation(api.selections.recordSelection, {
      nameId: shared,
      selectionType: 'like',
    });
    const mineSel = await asA.mutation(api.selections.recordSelection, {
      nameId: mine,
      selectionType: 'reject',
    });
    const theirs = await asB.mutation(api.selections.recordSelection, {
      nameId: shared,
      selectionType: 'like',
    });

    const result = await asA.mutation(api.selections.bulkDeleteSelections, {
      selectionIds: [sharedSel.selectionId, mineSel.selectionId, theirs.selectionId],
    });

    expect(result.deletedCount).toBe(2);
    expect(await t.run((ctx) => ctx.db.get(theirs.selectionId))).not.toBeNull();
    expect(await allMatches(t)).toHaveLength(0);
    const a = await getUser(t, aId);
    expect(a?.likedCount).toBe(0);
    expect(a?.rejectedCount).toBe(0);
  });

  test('bulk actions refuse more than 200 ids', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_bulk' });
    const asUser = t.withIdentity({ subject: 'clerk_bulk' });
    const nameId = await seedName(t, 'Nia');
    const { selectionId } = await asUser.mutation(api.selections.recordSelection, {
      nameId,
      selectionType: 'like',
    });
    const ids = Array.from({ length: 201 }, () => selectionId);

    await expect(
      asUser.mutation(api.selections.bulkDeleteSelections, { selectionIds: ids }),
    ).rejects.toThrow(/BULK_LIMIT_EXCEEDED/);
    await expect(
      asUser.mutation(api.selections.bulkHideSelections, { selectionIds: ids }),
    ).rejects.toThrow(/BULK_LIMIT_EXCEEDED/);
  });
});

describe('partner like hints', () => {
  test('getPartnerLikedNames returns only names the partner liked', async () => {
    const t = newTest();
    const { asA, asB } = await seedPair(t);
    const liked = await seedName(t, 'Opal');
    const rejected = await seedName(t, 'Pia');
    const untouched = await seedName(t, 'Quinn');
    await asB.mutation(api.selections.recordSelection, { nameId: liked, selectionType: 'like' });
    await asB.mutation(api.selections.recordSelection, {
      nameId: rejected,
      selectionType: 'reject',
    });

    const result = await asA.query(api.selections.getPartnerLikedNames, {
      nameIds: [liked, rejected, untouched],
    });
    expect(result).toEqual([liked]);
  });
});

describe('counters for users predating them', () => {
  test('the first swipe backfills counters from existing selections', async () => {
    const t = newTest();
    const userId = await seedUser(t, { clerkId: 'clerk_legacy' });
    const old = await seedName(t, 'Rhea');
    await t.run((ctx) =>
      ctx.db.insert('selections', {
        userId,
        nameId: old,
        selectionType: 'like',
        createdAt: 1,
        updatedAt: 1,
      }),
    );
    const fresh = await seedName(t, 'Sage');

    await t
      .withIdentity({ subject: 'clerk_legacy' })
      .mutation(api.selections.recordSelection, { nameId: fresh, selectionType: 'like' });

    const user = await getUser(t, userId);
    expect(user?.likedCount).toBe(2);
    expect(user?.lifetimeSwipeCount).toBe(2);
  });
});

describe('getLatestPartnerLike', () => {
  test('changes when the partner likes a name, not on passes or own swipes', async () => {
    const t = newTest();
    const { asA, asB } = await seedPair(t);
    const [one, two, three] = [
      await seedName(t, 'Ada'),
      await seedName(t, 'Bea'),
      await seedName(t, 'Cleo'),
    ];
    const latest = () => asA.query(api.selections.getLatestPartnerLike, {});
    expect(await latest()).toBeNull();

    await asB.mutation(api.selections.recordSelection, { nameId: one, selectionType: 'like' });
    const first = await latest();
    expect(first).not.toBeNull();

    await asB.mutation(api.selections.recordSelection, { nameId: two, selectionType: 'reject' });
    await asA.mutation(api.selections.recordSelection, { nameId: three, selectionType: 'like' });
    expect(await latest()).toBe(first);

    await asB.mutation(api.selections.recordSelection, { nameId: three, selectionType: 'like' });
    expect(await latest()).not.toBe(first);
  });

  test('is null without a partner or signed out', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_solo' });
    const solo = t.withIdentity({ subject: 'clerk_solo' });
    expect(await solo.query(api.selections.getLatestPartnerLike, {})).toBeNull();
    expect(await t.query(api.selections.getLatestPartnerLike, {})).toBeNull();
  });
});
