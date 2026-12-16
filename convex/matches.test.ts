import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { newTest, seedMatch, seedName, seedPair, seedUser, type TestConvex } from './test.helpers';

// Proposal mutations schedule pushes; drain them on fake timers in each test.
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function readMatch(t: TestConvex, id: Id<'matches'>) {
  return await t.run((ctx) => ctx.db.get(id));
}

async function scheduledPushes(t: TestConvex) {
  const rows = await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect());
  return rows.map((r) => r.args[0] as { userId: Id<'users'>; data: { type: string } });
}

/** A premium couple with two matches, so proposals are allowed. */
async function premiumCouple(t: TestConvex) {
  const pair = await seedPair(t, { aPremium: true });
  const first = await seedMatch(t, pair.aId, pair.bId, await seedName(t, 'Ada'));
  const second = await seedMatch(t, pair.aId, pair.bId, await seedName(t, 'Bea'));
  return { ...pair, first, second };
}

describe('proposals', () => {
  test('accepting a proposal makes it the only chosen name and tells the proposer', async () => {
    const t = newTest();
    const { aId, asA, asB, first, second } = await premiumCouple(t);
    await t.run((ctx) => ctx.db.patch(second, { isChosen: true }));

    await asA.mutation(api.matches.proposeName, { matchId: first, message: 'This one?' });
    const pending = await asB.query(api.matches.getPendingProposal, {});
    expect(pending?._id).toBe(first);
    expect(pending?.proposerName).toBe('Alex');
    expect(pending?.isCurrentUserProposer).toBe(false);

    await asB.mutation(api.matches.respondToProposal, { matchId: first, accept: true });

    expect(await readMatch(t, first)).toMatchObject({ proposalStatus: 'accepted', isChosen: true });
    expect((await readMatch(t, second))?.isChosen).toBe(false);
    expect((await asA.query(api.matches.getChosenName, {}))?._id).toBe(first);
    const pushes = await scheduledPushes(t);
    expect(pushes[pushes.length - 1]).toMatchObject({
      userId: aId,
      data: { type: 'proposal_accepted' },
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test('a free couple with an old proposal can decline it but needs Premium to accept', async () => {
    const t = newTest();
    const { aId, bId, asB } = await seedPair(t, {});
    const first = await seedMatch(t, aId, bId, await seedName(t, 'Ada'));
    // Proposed before 1.5.0, when proposing was free.
    await t.run((ctx) =>
      ctx.db.patch(first, { proposalStatus: 'pending', proposedBy: aId, proposedAt: Date.now() }),
    );

    await expect(
      asB.mutation(api.matches.respondToProposal, { matchId: first, accept: true }),
    ).rejects.toThrow(/PREMIUM_REQUIRED/);
    await asB.mutation(api.matches.respondToProposal, { matchId: first, accept: false });
    expect((await readMatch(t, first))?.proposalStatus).toBe('declined');
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test('declining with a note shows the proposer a banner until dismissed', async () => {
    const t = newTest();
    const { asA, asB, first } = await premiumCouple(t);
    await asA.mutation(api.matches.proposeName, { matchId: first });

    await asB.mutation(api.matches.respondToProposal, {
      matchId: first,
      accept: false,
      message: 'Not for us',
    });

    const banner = await asA.query(api.matches.getLatestDeclinedProposal, {});
    expect(banner).toMatchObject({
      matchId: first,
      declineMessage: 'Not for us',
      declinerName: 'Blair',
    });

    await asA.mutation(api.matches.dismissDeclinedNote, { matchId: first });
    expect(await asA.query(api.matches.getLatestDeclinedProposal, {})).toBeNull();
    expect((await readMatch(t, first))?.proposalStatus).toBe('declined');
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test('a proposer cannot answer their own proposal and only they can withdraw it', async () => {
    const t = newTest();
    const { asA, asB, first } = await premiumCouple(t);
    await asA.mutation(api.matches.proposeName, { matchId: first });

    await expect(
      asA.mutation(api.matches.respondToProposal, { matchId: first, accept: true }),
    ).rejects.toThrow(/CANNOT_RESPOND_OWN_PROPOSAL/);
    await expect(asB.mutation(api.matches.withdrawProposal, { matchId: first })).rejects.toThrow(
      /NOT_PROPOSER/,
    );

    await asA.mutation(api.matches.withdrawProposal, { matchId: first });
    expect((await readMatch(t, first))?.proposalStatus).toBeUndefined();
    await expect(
      asB.mutation(api.matches.respondToProposal, { matchId: first, accept: true }),
    ).rejects.toThrow(/NO_PENDING_PROPOSAL/);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test('proposing over a partner proposal warns first, and force replaces it', async () => {
    const t = newTest();
    const { bId, asA, asB, first, second } = await premiumCouple(t);
    await asB.mutation(api.matches.proposeName, { matchId: first });

    const warning = await asA.mutation(api.matches.proposeName, { matchId: second });
    expect(warning).toMatchObject({
      error: 'PARTNER_HAS_PENDING_PROPOSAL',
      partnerProposalMatchId: first,
      partnerProposalName: 'Ada',
    });
    expect((await readMatch(t, first))?.proposalStatus).toBe('pending');

    await asA.mutation(api.matches.proposeName, { matchId: second, force: true });

    expect((await readMatch(t, first))?.proposalStatus).toBeUndefined();
    expect((await readMatch(t, second))?.proposalStatus).toBe('pending');
    const pushes = await scheduledPushes(t);
    expect(pushes.some((p) => p.userId === bId && p.data.type === 'proposal_replaced')).toBe(true);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test('a message over 200 characters is refused', async () => {
    const t = newTest();
    const { asA, first } = await premiumCouple(t);
    await expect(
      asA.mutation(api.matches.proposeName, { matchId: first, message: 'x'.repeat(201) }),
    ).rejects.toThrow(/MESSAGE_TOO_LONG/);
  });

  test('clearing the chosen name resets it and tells the partner', async () => {
    const t = newTest();
    const { bId, asA, first } = await premiumCouple(t);
    await t.run((ctx) =>
      ctx.db.patch(first, { isChosen: true, proposalStatus: 'accepted', proposedBy: bId }),
    );

    await asA.mutation(api.matches.clearChosenName, {});

    const match = await readMatch(t, first);
    expect(match?.isChosen).toBe(false);
    expect(match?.proposalStatus).toBeUndefined();
    expect(await asA.query(api.matches.getChosenName, {})).toBeNull();
    expect((await scheduledPushes(t)).slice(-1)[0]).toMatchObject({
      userId: bId,
      data: { type: 'chosen_cleared' },
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });
});

describe('updateMatch', () => {
  test('marking a match chosen unmarks the previous one', async () => {
    const t = newTest();
    const { asB, first, second } = await premiumCouple(t);
    await t.run((ctx) => ctx.db.patch(first, { isChosen: true }));

    await asB.mutation(api.matches.updateMatch, {
      matchId: second,
      isChosen: true,
      isFavorite: true,
      notes: 'top pick',
    });

    expect((await readMatch(t, first))?.isChosen).toBe(false);
    expect(await readMatch(t, second)).toMatchObject({
      isChosen: true,
      isFavorite: true,
      notes: 'top pick',
    });
  });

  test('notes over 2000 characters are refused', async () => {
    const t = newTest();
    const { asA, first } = await premiumCouple(t);
    await expect(
      asA.mutation(api.matches.updateMatch, { matchId: first, notes: 'x'.repeat(2001) }),
    ).rejects.toThrow(/NOTES_TOO_LONG/);
  });

  test('an outsider cannot touch a match', async () => {
    const t = newTest();
    const { first } = await premiumCouple(t);
    await seedUser(t, { clerkId: 'clerk_outsider' });
    const asOutsider = t.withIdentity({ subject: 'clerk_outsider' });

    await expect(
      asOutsider.mutation(api.matches.updateMatch, { matchId: first, isFavorite: true }),
    ).rejects.toThrow(/NOT_AUTHORIZED/);
    await expect(asOutsider.mutation(api.matches.deleteMatch, { matchId: first })).rejects.toThrow(
      /NOT_AUTHORIZED/,
    );
  });

  test('an ex-partner cannot edit a leftover match', async () => {
    const t = newTest();
    const { aId, bId, asA, first } = await premiumCouple(t);
    // Simulate a match row that survived an unlink.
    await t.run(async (ctx) => {
      await ctx.db.patch(aId, { partnerId: undefined });
      await ctx.db.patch(bId, { partnerId: undefined });
    });

    await expect(
      asA.mutation(api.matches.updateMatch, { matchId: first, notes: 'still here?' }),
    ).rejects.toThrow(/MATCH_FROM_PREVIOUS_PARTNERSHIP/);
  });
});

describe('getMatches', () => {
  test('pins the chosen name, then pending, and sinks declined', async () => {
    const t = newTest();
    const { aId, bId, asA } = await seedPair(t, { aPremium: true });
    const declined = await seedMatch(t, aId, bId, await seedName(t, 'Cleo'), {
      matchedAt: 4,
      proposalStatus: 'declined',
    });
    const plain = await seedMatch(t, aId, bId, await seedName(t, 'Dora'), { matchedAt: 3 });
    const pending = await seedMatch(t, aId, bId, await seedName(t, 'Esme'), {
      matchedAt: 2,
      proposalStatus: 'pending',
    });
    const chosen = await seedMatch(t, aId, bId, await seedName(t, 'Fern'), {
      matchedAt: 1,
      isChosen: true,
    });

    const results = await asA.query(api.matches.getMatches, { sortBy: 'newest' });

    expect(results.map((m) => m._id)).toEqual([chosen, pending, plain, declined]);
  });

  test('is empty without a partner', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_alone', isPremium: true });
    const results = await t
      .withIdentity({ subject: 'clerk_alone' })
      .query(api.matches.getMatches, {});
    expect(results).toEqual([]);
  });
});
