import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { internal } from './_generated/api';
import { E2E_DEPLOYMENTS } from './e2e';
import { WAIT_TTL_MS } from './e2eLock';
import { newTest } from './test.helpers';

const TTL = 20 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-17T12:00:00Z'));
  vi.stubEnv('CONVEX_CLOUD_URL', E2E_DEPLOYMENTS[0]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const acquire = (t: ReturnType<typeof newTest>, holder: string, backend: string) =>
  t.mutation(internal.e2eLock.acquire, { holder, backend, ttlMs: TTL });

describe('e2eLock', () => {
  test('refuses on any other deployment', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://prod-example-123.convex.cloud');
    const t = newTest();
    await expect(acquire(t, 'a', 'x')).rejects.toThrow('off on this deployment');
  });

  test('jobs with the same backend share the lease', async () => {
    const t = newTest();
    expect((await acquire(t, 'a', 'x')).ok).toBe(true);
    expect((await acquire(t, 'b', 'x')).ok).toBe(true);
  });

  test('a different backend waits until the holders release', async () => {
    const t = newTest();
    await acquire(t, 'a', 'x');
    const waiting = await acquire(t, 'b', 'y');
    expect(waiting.ok).toBe(false);
    expect(waiting.others).toEqual([expect.objectContaining({ holder: 'a', state: 'held' })]);
    await t.mutation(internal.e2eLock.release, { holder: 'a' });
    expect((await acquire(t, 'b', 'y')).ok).toBe(true);
  });

  test('an older waiter goes before newer jobs that share the current backend', async () => {
    const t = newTest();
    await acquire(t, 'a', 'x');
    vi.advanceTimersByTime(1000);
    expect((await acquire(t, 'b', 'y')).ok).toBe(false);
    vi.advanceTimersByTime(1000);
    // c shares a's backend, but b has waited longer.
    expect((await acquire(t, 'c', 'x')).ok).toBe(false);
    // a can still renew.
    expect((await acquire(t, 'a', 'x')).ok).toBe(true);
    await t.mutation(internal.e2eLock.release, { holder: 'a' });
    expect((await acquire(t, 'c', 'x')).ok).toBe(false);
    expect((await acquire(t, 'b', 'y')).ok).toBe(true);
  });

  test('expired leases and abandoned waiters stop blocking', async () => {
    const t = newTest();
    await acquire(t, 'a', 'x');
    expect((await acquire(t, 'b', 'y')).ok).toBe(false);
    vi.advanceTimersByTime(TTL + 1);
    // a expired; b's place in the queue lapsed too, so c can go.
    expect((await acquire(t, 'c', 'z')).ok).toBe(true);
    vi.advanceTimersByTime(WAIT_TTL_MS + 1);
    expect((await acquire(t, 'b', 'y')).ok).toBe(false);
  });
});
