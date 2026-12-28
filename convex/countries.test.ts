/// <reference types="vite/client" />
import { describe, expect, test } from 'vitest';
import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { countryTier, pickSeries } from './countries';
import { newTest, seedUser, type TestConvex } from './test.helpers';

const as = (t: TestConvex, subject = 'clerk_country') => t.withIdentity({ subject });

async function seedNames(t: TestConvex, specs: { name: string; tier: number; sortKey: number }[]) {
  const now = Date.now();
  return await t.run(async (ctx) => {
    const ids: Record<string, Id<'names'>> = {};
    for (const s of specs) {
      ids[s.name] = await ctx.db.insert('names', {
        name: s.name,
        gender: 'female',
        origin: 'Latin',
        meaning: 'test fixture',
        phonetic: s.name.toLowerCase(),
        length: s.name.length,
        firstLetter: s.name[0]!,
        popularityTier: s.tier,
        currentRank: 10,
        sortKey: s.sortKey,
        createdAt: now,
      });
    }
    return ids;
  });
}

async function importCountry(
  t: TestConvex,
  records: { name: string; gender: string; year: number; rank: number; count: number }[],
) {
  await t.mutation(internal.countries.upsertCountryPopularity, { country: 'au', records });
  let cursor: string | null = null;
  for (;;) {
    const page: { isDone: boolean; continueCursor: string } = await t.mutation(
      internal.countries.rebuildCountryRanks,
      { country: 'au', latestYear: 2025, cursor },
    );
    if (page.isDone) break;
    cursor = page.continueCursor;
  }
}

describe('countryTier', () => {
  test('top 1000 in the last three years is tier 0, older ranks tier 1, ancient none', () => {
    expect(countryTier([{ year: 2025, rank: 5 }], 2025)).toEqual({ tier: 0, currentRank: 5 });
    expect(countryTier([{ year: 2023, rank: 900 }], 2025)).toEqual({
      tier: 0,
      currentRank: undefined,
    });
    expect(countryTier([{ year: 2015, rank: 40 }], 2025)).toEqual({
      tier: 1,
      currentRank: undefined,
    });
    expect(countryTier([{ year: 2025, rank: 2000 }], 2025)).toEqual({ tier: 1, currentRank: 2000 });
    expect(countryTier([{ year: 1990, rank: 1 }], 2025)).toBeNull();
  });

  test('pickSeries follows the name gender, and recency for neutral names', () => {
    const m = [{ year: 2020 }];
    const f = [{ year: 2025 }];
    expect(pickSeries('male', m, f)).toBe(m);
    expect(pickSeries('female', m, f)).toBe(f);
    expect(pickSeries('neutral', m, f)).toBe(f);
  });
});

describe('popularity country', () => {
  test('auto only fills an empty setting; a user choice sticks', async () => {
    const t = newTest();
    const userId = await seedUser(t, { clerkId: 'clerk_country' });
    await as(t).mutation(api.countries.setPopularityCountry, { country: 'au', auto: true });
    await as(t).mutation(api.countries.setPopularityCountry, { country: 'gb', auto: true });
    expect((await t.run((ctx) => ctx.db.get(userId)))?.popularityCountry).toBe('au');
    await as(t).mutation(api.countries.setPopularityCountry, { country: 'gb' });
    expect((await t.run((ctx) => ctx.db.get(userId)))?.popularityCountry).toBe('gb');
  });

  test('auto moves an unpicked US fallback to a newly added country, never a choice', async () => {
    const t = newTest();
    const get = async (id: Id<'users'>) =>
      (await t.run((ctx) => ctx.db.get(id)))?.popularityCountry;
    // A Canadian set to the US fallback before Canada had data moves to Canada.
    const a = await seedUser(t, { clerkId: 'clerk_a', popularityCountry: 'us' });
    await as(t, 'clerk_a').mutation(api.countries.setPopularityCountry, {
      country: 'ca',
      auto: true,
    });
    expect(await get(a)).toBe('ca');
    // Someone who picked the US by hand stays there.
    const b = await seedUser(t, { clerkId: 'clerk_b' });
    await as(t, 'clerk_b').mutation(api.countries.setPopularityCountry, { country: 'us' });
    await as(t, 'clerk_b').mutation(api.countries.setPopularityCountry, {
      country: 'ca',
      auto: true,
    });
    expect(await get(b)).toBe('us');
    // A country other than the US fallback is never replaced automatically.
    const c = await seedUser(t, { clerkId: 'clerk_c', popularityCountry: 'gb' });
    await as(t, 'clerk_c').mutation(api.countries.setPopularityCountry, {
      country: 'ca',
      auto: true,
    });
    expect(await get(c)).toBe('gb');
  });

  test('requests are logged once per user and country', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_country' });
    await as(t).mutation(api.countries.requestCountry, { country: 'nz' });
    await as(t).mutation(api.countries.requestCountry, { country: 'NZ' });
    const rows = await t.run((ctx) => ctx.db.query('countryRequests').collect());
    expect(rows.map((r) => r.country)).toEqual(['NZ']);
    await expect(
      as(t).mutation(api.countries.requestCountry, { country: 'Narnia' }),
    ).rejects.toThrow();
  });

  test('re-importing the same records changes nothing', async () => {
    const t = newTest();
    const records = [{ name: 'Isla', gender: 'F', year: 2025, rank: 1, count: 900 }];
    const first = await t.mutation(internal.countries.upsertCountryPopularity, {
      country: 'au',
      records,
    });
    const again = await t.mutation(internal.countries.upsertCountryPopularity, {
      country: 'au',
      records,
    });
    expect(first).toEqual({ inserted: 1, updated: 0, unchanged: 0 });
    expect(again).toEqual({ inserted: 0, updated: 0, unchanged: 1 });
  });

  test('a row missing from the new file is kept but hidden, and comes back if re-imported', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_country' });
    await seedNames(t, [
      { name: 'Isla', tier: 0, sortKey: 0.1 },
      { name: 'Baker', tier: 0, sortKey: 0.2 },
    ]);
    const isla = { name: 'Isla', gender: 'F', year: 2025, rank: 1, count: 900 };
    const baker = { name: 'Baker', gender: 'F', year: 2025, rank: 2, count: 30 };
    await importCountry(t, [isla, baker]);

    const retire = () =>
      t.mutation(internal.countries.retireMissingCountryPopularity, {
        country: 'au',
        lists: [{ year: 2025, gender: 'F', names: ['Isla'] }],
      });
    expect(await retire()).toEqual({ retired: 1 });
    expect(await retire()).toEqual({ retired: 0 });
    await importCountry(t, [isla]);

    const auRank = async (name: string) =>
      (await as(t).query(api.popularity.getNameCountryRanks, { name, gender: 'female' })).find(
        (r) => r.country === 'au',
      )?.rank;
    expect(await auRank('Baker')).toBeUndefined();
    expect(await auRank('Isla')).toBe(1);
    expect(
      await as(t).query(api.popularity.getNameDataCountries, { name: 'Baker', gender: 'female' }),
    ).not.toContain('au');
    const summary = await as(t).query(api.popularity.getNamePopularitySummary, {
      name: 'Isla',
      gender: 'female',
      country: 'au',
    });
    expect(summary?.totalRankedNames).toBe(1);
    const stored = await t.run((ctx) => ctx.db.query('countryPopularity').collect());
    expect(stored.find((r) => r.name === 'Baker')).toMatchObject({ rank: 2, retired: true });
    const ranked = await t.run((ctx) => ctx.db.query('nameCountryRanks').collect());
    expect(ranked).toHaveLength(1);

    await importCountry(t, [isla, baker]);
    expect(await auRank('Baker')).toBe(2);
  });
});

describe('getSwipeQueue with a country', () => {
  test('country favourites come first with their local rank; US order fills the rest', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_country' });
    // US: Amelia and Olivia are tier 0; Isla and Matilda are US long tail.
    const ids = await seedNames(t, [
      { name: 'Amelia', tier: 0, sortKey: 0.1 },
      { name: 'Olivia', tier: 0, sortKey: 0.2 },
      { name: 'Isla', tier: 2, sortKey: 0.3 },
      { name: 'Matilda', tier: 2, sortKey: 0.4 },
    ]);
    await importCountry(t, [
      { name: 'Isla', gender: 'F', year: 2025, rank: 2, count: 800 },
      { name: 'Olivia', gender: 'F', year: 2025, rank: 7, count: 500 },
      { name: 'Matilda', gender: 'F', year: 2010, rank: 30, count: 300 },
    ]);

    const us = await as(t).query(api.selections.getSwipeQueue, { randomSeed: 0 });
    expect(us.map((n) => n.name)).toEqual(['Amelia', 'Olivia', 'Isla', 'Matilda']);

    await as(t).mutation(api.countries.setPopularityCountry, { country: 'au' });
    const au = await as(t).query(api.selections.getSwipeQueue, { randomSeed: 0 });
    // AU-ranked names first, most popular there first (#615 ranks the pool
    // by popularity: Isla #2, Olivia #7), then AU tier 1 (Matilda), then US.
    expect(au.map((n) => n.name)).toEqual(['Isla', 'Olivia', 'Matilda', 'Amelia']);
    expect(au.map((n) => n.currentRank)).toEqual([2, 7, undefined, undefined]);
    expect(au[0]?._id).toBe(ids.Isla);
  });

  test('charts and summary follow the country', async () => {
    const t = newTest();
    await seedUser(t, { clerkId: 'clerk_country', popularityCountry: 'au' });
    await seedNames(t, [{ name: 'Isla', tier: 2, sortKey: 0.3 }]);
    await importCountry(t, [
      { name: 'Isla', gender: 'F', year: 2024, rank: 3, count: 700 },
      { name: 'Isla', gender: 'F', year: 2025, rank: 2, count: 800 },
    ]);
    const series = await as(t).query(api.popularity.getNamePopularity, {
      name: 'Isla',
      gender: 'female',
    });
    expect(series.map((r) => r.rank)).toEqual([3, 2]);
    const summary = await as(t).query(api.popularity.getNamePopularitySummary, {
      name: 'Isla',
      gender: 'female',
    });
    expect(summary.currentRank).toBe(2);
    expect(summary.totalRankedNames).toBe(2);
  });
});
