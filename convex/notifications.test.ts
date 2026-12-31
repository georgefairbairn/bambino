/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import schema from './schema';
import { internal } from './_generated/api';

const modules = import.meta.glob('./**/*.ts');
const TOKEN = 'ExponentPushToken[abc123]';
const SENTRY_DSN = 'https://abc123@o42.ingest.us.sentry.io/4507';

const fetchMock = vi.fn();
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const calls = (part: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(part));

async function setup() {
  const t = convexTest(schema, modules);
  const userId = await t.run((ctx) =>
    ctx.db.insert('users', {
      clerkId: 'clerk_a',
      email: 'a@example.test',
      pushToken: TOKEN,
      pushTokenPlatform: 'ios',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  );
  const send = () =>
    t.action(internal.notifications.sendPushNotification, { userId, title: 'Hi', body: 'There' });
  const token = () => t.run(async (ctx) => (await ctx.db.get(userId))?.pushToken ?? null);
  return { t, userId, send, token };
}

/** Expo's answers: one for the send, one for the receipt check. */
function expoAnswers(ticket: unknown, receipt?: unknown) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.includes('getReceipts')) return json({ data: receipt ? { t1: receipt } : {} });
    if (url.includes('push/send')) return json({ data: ticket });
    return json({});
  });
}

describe('push delivery', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('SENTRY_DSN', SENTRY_DSN);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  test('a delivered notification keeps the token and reports nothing', async () => {
    const { t, send, token } = await setup();
    expoAnswers({ status: 'ok', id: 't1' }, { status: 'ok' });
    expect(await send()).toEqual({ sent: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls('getReceipts')).toHaveLength(1);
    expect(await token()).toBe(TOKEN);
    expect(calls('sentry')).toHaveLength(0);
  });

  test('a dead token in the ticket is cleared, not reported', async () => {
    const { send, token } = await setup();
    expoAnswers({ status: 'error', details: { error: 'DeviceNotRegistered' } });
    expect(await send()).toEqual({ sent: false, reason: 'DeviceNotRegistered' });
    expect(await token()).toBeNull();
    expect(calls('sentry')).toHaveLength(0);
  });

  test('a dead token in the receipt is cleared', async () => {
    const { t, send, token } = await setup();
    expoAnswers(
      { status: 'ok', id: 't1' },
      { status: 'error', details: { error: 'DeviceNotRegistered' } },
    );
    await send();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await token()).toBeNull();
  });

  test('a token registered since the send survives a late receipt', async () => {
    const { t, userId, send, token } = await setup();
    expoAnswers(
      { status: 'ok', id: 't1' },
      { status: 'error', details: { error: 'DeviceNotRegistered' } },
    );
    await send();
    await t.run((ctx) => ctx.db.patch(userId, { pushToken: 'ExponentPushToken[new]' }));
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await token()).toBe('ExponentPushToken[new]');
  });

  test('bad push credentials reach Sentry without the token', async () => {
    const { t, send, token } = await setup();
    expoAnswers(
      { status: 'ok', id: 't1' },
      {
        status: 'error',
        message: `${TOKEN} could not be reached`,
        details: { error: 'InvalidCredentials' },
      },
    );
    await send();
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const reports = calls('sentry');
    expect(reports).toHaveLength(1);
    const envelope = String(reports[0]![1].body);
    expect(envelope).toContain('InvalidCredentials');
    expect(envelope).not.toContain(TOKEN);
    expect(await token()).toBe(TOKEN);
  });
});
