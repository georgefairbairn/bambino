import { describe, expect, test } from 'vitest';
import { api, internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { maskFor } from './categories';
import { mergeBySortKey } from './genderFilter';
import { LATEST_SSA_YEAR } from './nameData';
import { newTest, seedUser, type TestConvex } from './test.helpers';

const YEARS = { au: 2025, gb: 2025, ca: 2025, ie: 2025 };

async function addName(
  t: TestConvex,
  name: string,
  gender: string,
  sortKey: number,
  country?: 'gb',
): Promise<Id<'names'>> {
  return await t.run(async (ctx) => {
    const id = await ctx.db.insert('names', {
      name,
      gender,
      origin: 'Latin',
      meaning: 'test fixture',
      phonetic: name.toLowerCase(),
      length: name.length,
      firstLetter: name[0]!,
      popularityTier: 0,
      categories: gender === 'neutral' ? ['unisex'] : [],
      categoryMask: maskFor(gender === 'neutral' ? ['unisex'] : []),
      sortKey,
      createdAt: 0,
    });
    if (country) {
      await ctx.db.insert('nameCountryRanks', { country, nameId: id, gender, tier: 0, sortKey });
    }
    return id;
  });
}

describe('mergeBySortKey', () => {
  async function* list(...keys: number[]) {
    for (const sortKey of keys) yield { sortKey };
  }
  test('interleaves sorted lists, including empty ones', async () => {
    const out: number[] = [];
    for await (const r of mergeBySortKey([list(1, 4, 5), list(), list(2, 3, 9)])) {
      out.push(r.sortKey);
    }
    expect(out).toEqual([1, 2, 3, 4, 5, 9]);
  });
});

describe('Boy and Girl filters (#864)', () => {
  // A light US user, a UK user, and a heavy swiper each take a different walk.
  for (const [label, user] of [
    ['US', {}],
    ['UK', { popularityCountry: 'gb' as const }],
    ['heavy', { rejectedCount: 5000 }],
    ['heavy UK', { rejectedCount: 5000, popularityCountry: 'gb' as const }],
  ] as const) {
    test(`${label}: a neutral name shows under either filter, the other sex never does`, async () => {
      const t = newTest();
      await addName(t, 'Jacob', 'male', 0.1, 'gb');
      await addName(t, 'Avery', 'neutral', 0.5, 'gb');
      await addName(t, 'Sarah', 'female', 0.9, 'gb');
      for (const [filter, expected] of [
        ['boy', ['Avery', 'Jacob']],
        ['girl', ['Avery', 'Sarah']],
        ['both', ['Avery', 'Jacob', 'Sarah']],
      ] as const) {
        await seedUser(t, { clerkId: `u_${filter}`, genderFilter: filter, ...user });
        const queue = await t
          .withIdentity({ subject: `u_${filter}` })
          .query(api.selections.getSwipeQueue, { limit: 50, randomSeed: 0.3 });
        expect(queue.map((n) => n.name).sort()).toEqual(expected);
      }
    });
  }

  test("a partner's neutral like reaches someone filtering on one sex", async () => {
    const t = newTest();
    const me = await seedUser(t, { clerkId: 'me', genderFilter: 'boy' });
    const partner = await seedUser(t, { clerkId: 'partner' });
    const ids = [
      await addName(t, 'Avery', 'neutral', 0.5),
      await addName(t, 'Sarah', 'female', 0.9),
    ];
    await t.run(async (ctx) => {
      await ctx.db.patch(me, { partnerId: partner });
      await ctx.db.patch(partner, { partnerId: me });
      for (const [i, nameId] of ids.entries()) {
        await ctx.db.insert('selections', {
          userId: partner,
          nameId,
          selectionType: 'like',
          gender: i === 0 ? 'neutral' : 'female',
          origin: 'Latin',
          createdAt: 0,
          updatedAt: 0,
        });
      }
    });
    const queue = await t
      .withIdentity({ subject: 'me' })
      .query(api.selections.getSwipeQueue, { limit: 10, randomSeed: 0 });
    expect(queue.map((n) => n.name)).toEqual(['Avery']);
  });
});

describe('applyGenderCorrections', () => {
  async function seedSarah(t: TestConvex) {
    const id = await addName(t, 'Sarah', 'neutral', 0.5, 'gb');
    const userId = await seedUser(t, { clerkId: 'swiper' });
    await t.run(async (ctx) => {
      // A better boys' rank, so the neutral label had picked the wrong one.
      await ctx.db.patch(id, { currentRank: 900, primaryGender: 'male' });
      for (const [gender, rank, count] of [
        ['M', 900, 10],
        ['F', 1200, 3000],
      ] as const) {
        await ctx.db.insert('namePopularity', {
          name: 'Sarah',
          gender,
          year: LATEST_SSA_YEAR,
          rank,
          count,
          createdAt: 0,
        });
      }
      await ctx.db.insert('countryPopularity', {
        country: 'gb',
        name: 'Sarah',
        gender: 'F',
        year: 2025,
        rank: 77,
        count: 500,
      });
      await ctx.db.insert('selections', {
        userId,
        nameId: id,
        selectionType: 'like',
        gender: 'neutral',
        origin: 'Latin',
        categoryMask: maskFor(['unisex']),
        createdAt: 0,
        updatedAt: 0,
      });
    });
    await t.mutation(internal.names.populateOriginStats, {});
    await t.mutation(internal.names.rebuildNameCategoryStats, {});
    return id;
  }
  const state = (t: TestConvex, id: Id<'names'>) =>
    t.run(async (ctx) => ({
      name: (await ctx.db.get(id))!,
      origin: (await ctx.db.query('nameOriginStats').collect()).map((r) => [r.gender, r.count]),
      mask: (await ctx.db.query('nameCategoryStats').collect()).map((r) => [
        r.gender,
        r.categoryMask,
        r.count,
      ]),
      ranks: await ctx.db.query('nameCountryRanks').collect(),
      swipes: await ctx.db.query('selections').collect(),
    }));
  const correct = (t: TestConvex, gender: 'female' | 'neutral') =>
    t.mutation(internal.nameGender.applyGenderCorrections, {
      corrections: [
        { name: 'Sarah', gender },
        { name: 'Nobody', gender },
      ],
      countryYears: YEARS,
    });

  test('moves the label and everything copied from it, and keeps the like', async () => {
    const t = newTest();
    const id = await seedSarah(t);
    expect(await correct(t, 'female')).toEqual({
      applied: 1,
      noop: 0,
      notFound: ['Nobody'],
      selectionsUpdated: 1,
    });

    const s = await state(t, id);
    expect(s.name).toMatchObject({
      gender: 'female',
      primaryGender: 'female',
      currentRank: 1200,
      popularityTier: 1,
    });
    expect(s.name.categories).not.toContain('unisex');
    const mask = s.name.categoryMask!;
    expect(s.origin).toEqual([['female', 1]]);
    expect(s.mask).toEqual([['female', mask, 1]]);
    expect(s.ranks).toHaveLength(1);
    expect(s.ranks[0]).toMatchObject({ gender: 'female', currentRank: 77 });
    expect(s.swipes).toHaveLength(1);
    expect(s.swipes[0]).toMatchObject({
      selectionType: 'like',
      gender: 'female',
      categoryMask: mask,
    });

    expect(await correct(t, 'female')).toMatchObject({ applied: 0, noop: 1 });
  });

  test('correcting back to neutral undoes it', async () => {
    const t = newTest();
    const id = await seedSarah(t);
    await correct(t, 'female');
    await correct(t, 'neutral');
    const s = await state(t, id);
    expect(s.name).toMatchObject({ gender: 'neutral', primaryGender: 'male', currentRank: 900 });
    expect(s.name.categories).toContain('unisex');
    expect(s.origin).toEqual([['neutral', 1]]);
    expect(s.swipes[0]!.gender).toBe('neutral');
  });
});
