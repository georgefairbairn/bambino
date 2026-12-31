import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import { nudgeText } from './partnerNudge';
import { newTest, seedName, seedPair, seedUser, type TestConvex } from './test.helpers';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2027, 0, 5, 20);
const TOKEN = 'ExponentPushToken[abc123]';

async function swipe(
  t: TestConvex,
  userId: Id<'users'>,
  nameId: Id<'names'>,
  at: number,
  extra: Partial<Doc<'selections'>> = {},
) {
  await t.run((ctx) =>
    ctx.db.insert('selections', {
      userId,
      nameId,
      selectionType: 'like',
      gender: 'female',
      origin: 'Latin',
      createdAt: at,
      updatedAt: at,
      ...extra,
    }),
  );
}

const pushes = (t: TestConvex) =>
  t.run(async (ctx) => {
    const rows = await ctx.db.system.query('_scheduled_functions').collect();
    return rows.filter((r) => r.name.includes('sendPushNotification')).map((r) => r.args[0]);
  });

const patchUser = (t: TestConvex, id: Id<'users'>, patch: Partial<Doc<'users'>>) =>
  t.run((ctx) => ctx.db.patch(id, patch));

/** Alex has been away two days; Blair liked two names an hour ago. */
async function setup() {
  const t = newTest();
  const { aId, bId, asA } = await seedPair(t);
  await patchUser(t, aId, { pushToken: TOKEN, updatedAt: NOW - 2 * DAY });
  const names = [await seedName(t, 'Aurora'), await seedName(t, 'Hazel')];
  for (const n of names) await swipe(t, bId, n, NOW - HOUR);
  const nudge = () => t.mutation(internal.partnerNudge.nudgeOne, { userId: aId });
  return { t, aId, bId, asA, names, nudge };
}

describe('partner nudge', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('says how many names the partner liked, without naming them', async () => {
    const { t, aId, nudge } = await setup();
    expect(await nudge()).toBe(2);
    expect(await pushes(t)).toEqual([
      {
        userId: aId,
        title: 'Blair liked 2 new names',
        body: 'Swipe to see if you like any of them too.',
        data: { type: 'partner_nudge' },
      },
    ]);
  });

  test('wording for one name and for a partner with no name', () => {
    expect(nudgeText('Blake', 1)).toEqual({
      title: 'Blake liked a new name',
      body: 'Swipe to see if you like it too.',
    });
    expect(nudgeText(undefined, 3).title).toBe('Your partner liked 3 new names');
  });

  test('leaves out names already swiped, passes, old likes and filtered-out names', async () => {
    const { t, aId, bId, names, nudge } = await setup();
    await swipe(t, aId, names[0]!, NOW - 2 * DAY, { selectionType: 'reject' });
    await swipe(t, bId, await seedName(t, 'Ivy'), NOW - HOUR, { selectionType: 'reject' });
    await swipe(t, bId, await seedName(t, 'Iris'), NOW - 8 * DAY);
    await swipe(t, bId, await seedName(t, 'Felix'), NOW - HOUR, { gender: 'male' });
    await patchUser(t, aId, { genderFilter: 'girl' });
    expect(await nudge()).toBe(1);
  });

  type Case = [string, { swipedAt?: number; user?: Partial<Doc<'users'>> }];
  const cases: Case[] = [
    ['swiped in the last day', { swipedAt: NOW - 23 * HOUR }],
    ['opened the app in the last day', { user: { updatedAt: NOW - 23 * HOUR } }],
    ['turned notifications off', { user: { pushNotificationsEnabled: false } }],
    ['never allowed notifications', { user: { pushToken: undefined } }],
    ['unlinked', { user: { partnerId: undefined } }],
  ];
  test.each(cases)('sends nothing to someone who %s', async (_, { swipedAt, user }) => {
    const { t, aId, nudge } = await setup();
    if (user) await patchUser(t, aId, user);
    if (swipedAt) await swipe(t, aId, await seedName(t, 'Ivy'), swipedAt);
    expect(await nudge()).toBe(0);
    expect(await pushes(t)).toHaveLength(0);
  });

  test('waits three days, then counts only likes since the last nudge', async () => {
    const { t, bId, nudge } = await setup();
    await nudge();
    await swipe(t, bId, await seedName(t, 'Ivy'), NOW + HOUR);

    vi.setSystemTime(NOW + 2 * DAY);
    expect(await nudge()).toBe(0);
    // The cron can run a little earlier in the day than last time.
    vi.setSystemTime(NOW + 3 * DAY - 60_000);
    expect(await nudge()).toBe(1);
    // Nothing new since: silence, however long they stay away.
    vi.setSystemTime(NOW + 6 * DAY);
    expect(await nudge()).toBe(0);
  });

  test('each daily run covers only its own part of the world', async () => {
    const { t, aId } = await setup();
    await seedUser(t, { clerkId: 'clerk_solo', pushToken: TOKEN, updatedAt: NOW - 2 * DAY });
    await patchUser(t, aId, { popularityCountry: 'au' });
    const queued = () =>
      t.run(async (ctx) => {
        const rows = await ctx.db.system.query('_scheduled_functions').collect();
        return rows.map((r) => r.args[0].userId);
      });
    await t.mutation(internal.partnerNudge.run, { region: 'americas' });
    await t.mutation(internal.partnerNudge.run, { region: 'uk' });
    expect(await queued()).toEqual([]);
    await t.mutation(internal.partnerNudge.run, { region: 'australia' });
    expect(await queued()).toEqual([aId]);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test('readout counts who came back, and deleting the account clears the rows', async () => {
    const { t, aId, asA, nudge } = await setup();
    await nudge();
    expect((await t.query(internal.partnerNudge.readout, {})).nudges).toBe(0);
    await swipe(t, aId, await seedName(t, 'Ivy'), NOW + HOUR);
    vi.setSystemTime(NOW + 2 * DAY);
    expect(await t.query(internal.partnerNudge.readout, {})).toEqual({
      nudges: 1,
      people: 1,
      swipedWithinDay: 1,
      matchedWithinDay: 0,
    });
    await asA.mutation(api.users.deleteAccount, {});
    expect(await t.run((ctx) => ctx.db.query('partnerNudges').collect())).toEqual([]);
  });
});
