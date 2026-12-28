import { afterEach, describe, expect, test, vi } from 'vitest';
import { api } from './_generated/api';
import { E2E_DEPLOYMENTS, STORE_MATCH_NAMES } from './e2e';
import { allMatches, getUser, newTest, seedName, seedUser } from './test.helpers';

const email = 'e2e-1+clerk_test@example.com';

afterEach(() => vi.unstubAllEnvs());

describe('e2e.setSwipesRemaining', () => {
  test('refuses when the hooks are off (any other deployment, e.g. production)', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://prod-example-123.convex.cloud');
    const t = newTest();
    await seedUser(t, { clerkId: 'c1', email, swipeAllowanceDay: '2026-12-12' });
    await expect(t.mutation(api.e2e.setSwipesRemaining, { email, remaining: 1 })).rejects.toThrow(
      'hooks are off',
    );
  });

  test('refuses accounts that are not Clerk test accounts', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', E2E_DEPLOYMENTS[0]);
    const t = newTest();
    await seedUser(t, {
      clerkId: 'c1',
      email: 'real@example.com',
      swipeAllowanceDay: '2026-12-12',
    });
    await expect(
      t.mutation(api.e2e.setSwipesRemaining, { email: 'real@example.com', remaining: 1 }),
    ).rejects.toThrow('Not a Clerk test account');
  });

  test('leaves a test account with the given swipes for its current day', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', E2E_DEPLOYMENTS[0]);
    const t = newTest();
    const id = await seedUser(t, {
      clerkId: 'c1',
      email,
      swipeAllowanceDay: '2026-12-12',
      swipeAllowanceUsed: 3,
    });
    const result = await t.mutation(api.e2e.setSwipesRemaining, { email, remaining: 1 });
    expect(result.day).toBe('2026-12-12');
    expect((await getUser(t, id))?.swipeAllowanceUsed).toBe(99);
  });
});

describe('e2e.setSwipeTotal', () => {
  test('refuses when the hooks are off', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://prod-example-123.convex.cloud');
    const t = newTest();
    await seedUser(t, { clerkId: 'c1', email });
    await expect(t.mutation(api.e2e.setSwipeTotal, { email, total: 39 })).rejects.toThrow(
      'hooks are off',
    );
  });

  test('tops the count up with passes and keeps the likes', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', E2E_DEPLOYMENTS[0]);
    const t = newTest();
    const id = await seedUser(t, { clerkId: 'c1', email, likedCount: 2, rejectedCount: 1 });
    await t.mutation(api.e2e.setSwipeTotal, { email, total: 39 });
    const user = await getUser(t, id);
    expect(user?.likedCount).toBe(2);
    expect(user?.rejectedCount).toBe(37);
  });
});

describe('e2e.setPopularityCountry', () => {
  test('refuses when the hooks are off', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://prod-example-123.convex.cloud');
    const t = newTest();
    await seedUser(t, { clerkId: 'c1', email });
    await expect(
      t.mutation(api.e2e.setPopularityCountry, { email, country: 'gb' }),
    ).rejects.toThrow('hooks are off');
  });

  test("sets a test account's country", async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', E2E_DEPLOYMENTS[0]);
    const t = newTest();
    const id = await seedUser(t, { clerkId: 'c1', email });
    await t.mutation(api.e2e.setPopularityCountry, { email, country: 'gb' });
    expect((await getUser(t, id))?.popularityCountry).toBe('gb');
  });
});

describe('e2e.showNameFirst', () => {
  test('refuses when the hooks are off', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://prod-example-123.convex.cloud');
    const t = newTest();
    await seedUser(t, { clerkId: 'c1', email });
    await expect(t.mutation(api.e2e.showNameFirst, { email, name: 'Isla' })).rejects.toThrow(
      'hooks are off',
    );
  });

  test('puts the named card first whatever the seed, without touching stats', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', E2E_DEPLOYMENTS[0]);
    const t = newTest();
    await seedUser(t, { clerkId: 'c1', email, genderFilter: 'boy', popularityCountry: 'gb' });
    const now = Date.now();
    await t.run(async (ctx) => {
      const specs = [
        { name: 'Amelia', gender: 'female', tier: 0, sortKey: 0.1 },
        { name: 'Isla', gender: 'female', tier: 0, sortKey: 0.5 },
        { name: 'Olivia', gender: 'female', tier: 0, sortKey: 0.9 },
        { name: 'Matilda', gender: 'female', tier: 2, sortKey: 0.2 },
        { name: 'Leo', gender: 'male', tier: 0, sortKey: 0.3 },
      ];
      for (const s of specs) {
        await ctx.db.insert('names', {
          name: s.name,
          gender: s.gender,
          origin: 'Latin',
          meaning: 'test fixture',
          phonetic: s.name.toLowerCase(),
          length: s.name.length,
          firstLetter: s.name[0]!,
          popularityTier: s.tier,
          sortKey: s.sortKey,
          createdAt: now,
        });
      }
    });

    const result = await t.mutation(api.e2e.showNameFirst, { email, name: 'Isla' });
    expect(result.hidden).toBe(3);
    const as = t.withIdentity({ subject: 'c1' });
    for (const randomSeed of [0, 0.3, 0.7]) {
      const queue = await as.query(api.selections.getSwipeQueue, { randomSeed });
      expect(queue.map((n) => n.name)).toEqual(['Isla', 'Matilda']);
    }
  });
});

describe('e2e.buildId', () => {
  test('reports the unstamped build outside the E2E workflow', async () => {
    const t = newTest();
    expect(await t.query(api.e2e.buildId, {})).toBe('unstamped');
  });
});

describe('e2e.seedStoreScreenshots', () => {
  test('refuses when the hooks are off', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', 'https://prod-example-123.convex.cloud');
    const t = newTest();
    await seedUser(t, { clerkId: 'c1', email });
    await expect(t.mutation(api.e2e.seedStoreScreenshots, { email })).rejects.toThrow(
      'hooks are off',
    );
  });

  test('refuses accounts that are not Clerk test accounts', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', E2E_DEPLOYMENTS[0]);
    const t = newTest();
    await seedUser(t, { clerkId: 'c1', email: 'real@example.com' });
    await expect(
      t.mutation(api.e2e.seedStoreScreenshots, { email: 'real@example.com' }),
    ).rejects.toThrow('Not a Clerk test account');
  });

  test('links a Premium partner and matches on the store names, once', async () => {
    vi.stubEnv('CONVEX_CLOUD_URL', E2E_DEPLOYMENTS[0]);
    const t = newTest();
    const id = await seedUser(t, { clerkId: 'c1', email });
    for (const name of STORE_MATCH_NAMES.slice(0, 3)) await seedName(t, name);

    const first = await t.mutation(api.e2e.seedStoreScreenshots, { email });
    expect(first.matches).toBe(3);
    const user = await getUser(t, id);
    expect(user?.partnerId).toBe(first.partnerId);
    expect(user?.isPremium).toBe(true);
    const partner = await getUser(t, first.partnerId);
    expect(partner?.partnerId).toBe(id);
    expect(partner?.name).toBe('Sam');

    const again = await t.mutation(api.e2e.seedStoreScreenshots, { email });
    expect(again.partnerId).toBe(first.partnerId);
    expect(await allMatches(t)).toHaveLength(3);
  });
});
