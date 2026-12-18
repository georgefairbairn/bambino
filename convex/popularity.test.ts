import { describe, expect, test } from 'vitest';
import { api, internal } from './_generated/api';
import { LATEST_SSA_YEAR } from './nameData';
import { newTest, seedName, type TestConvex } from './test.helpers';

async function seedRecords(
  t: TestConvex,
  name: string,
  gender: 'M' | 'F',
  rows: [year: number, rank: number][],
) {
  await t.mutation(internal.popularity.seedPopularity, {
    records: rows.map(([year, rank]) => ({ name, gender, year, rank, count: 1000 - rank })),
  });
}

async function setGender(t: TestConvex, id: Awaited<ReturnType<typeof seedName>>, g: string) {
  await t.run((ctx) => ctx.db.patch(id, { gender: g }));
}

describe('updateNamesWithCurrentRank', () => {
  test('uses the target year, and falls back to the most recent year without it', async () => {
    const t = newTest();
    const ava = await seedName(t, 'Ava');
    const ida = await seedName(t, 'Ida');
    await setGender(t, ava, 'female');
    await setGender(t, ida, 'female');
    await seedRecords(t, 'Ava', 'F', [
      [2023, 9],
      [2025, 7],
    ]);
    // Ida drops out of the 2025 list; her latest rank is 2024's, not 2023's.
    await seedRecords(t, 'Ida', 'F', [
      [2023, 900],
      [2024, 950],
    ]);
    await t.run((ctx) => ctx.db.patch(ida, { currentRank: 900 }));

    await t.mutation(internal.popularity.updateNamesWithCurrentRank, { year: 2025 });

    const [a, i] = await t.run(async (ctx) => [await ctx.db.get(ava), await ctx.db.get(ida)]);
    expect(a?.currentRank).toBe(7);
    expect(i?.currentRank).toBe(950);
  });

  test('neutral names fall back to the gender with the more recent record', async () => {
    const t = newTest();
    const rio = await seedName(t, 'Rio');
    await setGender(t, rio, 'neutral');
    await seedRecords(t, 'Rio', 'M', [[2022, 300]]);
    await seedRecords(t, 'Rio', 'F', [[2024, 800]]);

    await t.mutation(internal.popularity.updateNamesWithCurrentRank, { year: 2025 });

    const r = await t.run((ctx) => ctx.db.get(rio));
    expect(r?.currentRank).toBe(800);
    expect(r?.primaryGender).toBe('female');
  });
});

describe('getNamePopularity', () => {
  test('slides a window from an older client forward to LATEST_SSA_YEAR', async () => {
    const t = newTest();
    const rows: [number, number][] = [];
    for (let y = LATEST_SSA_YEAR - 25; y <= LATEST_SSA_YEAR; y++) rows.push([y, 10]);
    await seedRecords(t, 'Ava', 'F', rows);
    const asUser = t.withIdentity({ subject: 'clerk_user' });

    const stale = LATEST_SSA_YEAR - 2;
    const res = await asUser.query(api.popularity.getNamePopularity, {
      name: 'Ava',
      gender: 'female',
      startYear: stale - 19,
      endYear: stale,
    });
    expect(res).toHaveLength(20);
    expect(res[0]?.year).toBe(LATEST_SSA_YEAR - 19);
    expect(res[res.length - 1]?.year).toBe(LATEST_SSA_YEAR);
  });
});

describe('country tabs on the popularity sheet (#534)', () => {
  test('lists only the countries with data, and an explicit country overrides the setting', async () => {
    const t = newTest();
    await seedRecords(t, 'Neythan', 'M', [[LATEST_SSA_YEAR, 922]]);
    await t.mutation(internal.countries.upsertCountryPopularity, {
      country: 'gb',
      records: [{ name: 'Ivy', gender: 'F', year: LATEST_SSA_YEAR, rank: 5, count: 900 }],
    });
    const asUser = t.withIdentity({ subject: 'clerk_user' });

    expect(
      await asUser.query(api.popularity.getNameDataCountries, { name: 'Neythan', gender: 'male' }),
    ).toEqual(['us']);
    expect(
      await asUser.query(api.popularity.getNameDataCountries, { name: 'Ivy', gender: 'neutral' }),
    ).toEqual(['gb']);

    const us = await asUser.query(api.popularity.getNamePopularitySummary, {
      name: 'Neythan',
      gender: 'male',
      country: 'us',
    });
    expect(us.currentRank).toBe(922);
    const uk = await asUser.query(api.popularity.getNamePopularitySummary, {
      name: 'Neythan',
      gender: 'male',
      country: 'gb',
    });
    expect(uk.currentRank).toBeNull();
    const ukChart = await asUser.query(api.popularity.getNamePopularity, {
      name: 'Ivy',
      gender: 'female',
      country: 'gb',
    });
    expect(ukChart).toEqual([{ year: LATEST_SSA_YEAR, rank: 5, count: 900 }]);
  });
});

describe('country list on the popularity sheet (#698)', () => {
  test('gives each country its newest rank, and keeps Ireland from older apps', async () => {
    const t = newTest();
    await seedRecords(t, 'Fiadh', 'F', [
      [LATEST_SSA_YEAR - 1, 990],
      [LATEST_SSA_YEAR, 980],
    ]);
    await t.mutation(internal.countries.upsertCountryPopularity, {
      country: 'ie',
      records: [
        { name: 'Fiadh', gender: 'F', year: 2024, rank: 2, count: 500 },
        { name: 'Fiadh', gender: 'F', year: 2025, rank: 1, count: 520 },
        { name: 'Fiadh', gender: 'M', year: 2025, rank: 900, count: 3 },
      ],
    });
    const asUser = t.withIdentity({ subject: 'clerk_user' });

    expect(
      await asUser.query(api.popularity.getNameCountryRanks, { name: 'Fiadh', gender: 'female' }),
    ).toEqual([
      { country: 'us', rank: 980, year: LATEST_SSA_YEAR },
      { country: 'ie', rank: 1, year: 2025 },
    ]);
    expect(
      await asUser.query(api.popularity.getNameDataCountries, { name: 'Fiadh', gender: 'female' }),
    ).toEqual(['us']);
  });
});
