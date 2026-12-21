/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { describe, expect, test } from 'vitest';
import schema from './schema';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';

const modules = import.meta.glob('./**/*.ts');

async function seedUser(t: ReturnType<typeof convexTest>, clerkId: string) {
  const now = Date.now();
  return await t.run(async (ctx) =>
    ctx.db.insert('users', {
      clerkId,
      email: `${clerkId}@example.test`,
      createdAt: now,
      updatedAt: now,
    }),
  );
}

async function seedTierZeroNames(t: ReturnType<typeof convexTest>, count: number) {
  const now = Date.now();
  return await t.run(async (ctx) => {
    const ids: Id<'names'>[] = [];
    for (let i = 0; i < count; i++) {
      ids.push(
        await ctx.db.insert('names', {
          name: `Name${i}`,
          gender: 'female',
          origin: 'Latin',
          meaning: 'test fixture',
          phonetic: `name${i}`,
          length: 5,
          firstLetter: 'N',
          popularityTier: 0,
          sortKey: i / count,
          createdAt: now,
        }),
      );
    }
    return ids;
  });
}

async function seedRejections(
  t: ReturnType<typeof convexTest>,
  userId: Id<'users'>,
  nameIds: Id<'names'>[],
) {
  const now = Date.now();
  await t.run(async (ctx) => {
    for (const nameId of nameIds) {
      await ctx.db.insert('selections', {
        userId,
        nameId,
        selectionType: 'reject',
        createdAt: now,
        updatedAt: now,
      });
    }
  });
}

describe('getSwipeQueue', () => {
  test('excludes swiped names for a light swiper', async () => {
    const t = convexTest(schema, modules);
    const userId = await seedUser(t, 'clerk_light');
    const nameIds = await seedTierZeroNames(t, 20);
    await seedRejections(t, userId, nameIds.slice(0, 5));

    const queue = await t
      .withIdentity({ subject: 'clerk_light' })
      .query(api.selections.getSwipeQueue, { limit: 50, randomSeed: 0 });

    expect(queue.map((n) => n._id)).toEqual(nameIds.slice(5));
  });

  // #780: names with no popularity tier come last, but they do come.
  test('shows unranked names once every ranked one is swiped', async () => {
    const t = convexTest(schema, modules);
    const userId = await seedUser(t, 'clerk_unranked');
    const ranked = await seedTierZeroNames(t, 3);
    await seedRejections(t, userId, ranked);
    const now = Date.now();
    const unranked = await t.run(async (ctx) =>
      Promise.all(
        ['Ione', 'Oriel'].map((name, i) =>
          ctx.db.insert('names', {
            name,
            gender: 'female',
            origin: 'Latin',
            meaning: 'test fixture',
            phonetic: name.toLowerCase(),
            length: name.length,
            firstLetter: name[0]!,
            sortKey: 0.3 + i / 10,
            createdAt: now,
          }),
        ),
      ),
    );

    const queue = await t
      .withIdentity({ subject: 'clerk_unranked' })
      .query(api.selections.getSwipeQueue, { limit: 50, randomSeed: 0 });

    expect(queue.map((n) => n._id).sort()).toEqual([...unranked].sort());
  });

  // BAMBINO-6: a user who has swiped past the per-name lookup budget must still
  // get the names they haven't seen (via the bulk selections read).
  test('still finds unswiped names for a heavy swiper', async () => {
    const t = convexTest(schema, modules);
    const userId = await seedUser(t, 'clerk_heavy');
    const nameIds = await seedTierZeroNames(t, 1210);
    await seedRejections(t, userId, nameIds.slice(0, 1200));

    const queue = await t
      .withIdentity({ subject: 'clerk_heavy' })
      .query(api.selections.getSwipeQueue, { limit: 50, randomSeed: 0 });

    expect(queue.map((n) => n._id)).toEqual(nameIds.slice(1200));
  });
});

// #422: an empty origin/category list means "all", so turning every option off
// is stored as a separate flag and must empty the deck, not reset it to "all".
describe('filters with nothing selected', () => {
  const as = (t: ReturnType<typeof convexTest>) => t.withIdentity({ subject: 'clerk_none' });

  test('every origin off empties the queue; picking one brings names back', async () => {
    const t = convexTest(schema, modules);
    await seedUser(t, 'clerk_none');
    await seedTierZeroNames(t, 5);

    await as(t).mutation(api.users.updateFilters, { originFilter: [], originNone: true });
    expect(await as(t).query(api.selections.getSwipeQueue, { randomSeed: 0 })).toEqual([]);

    await as(t).mutation(api.users.updateFilters, { originFilter: ['Latin'], originNone: false });
    expect(await as(t).query(api.selections.getSwipeQueue, { randomSeed: 0 })).toHaveLength(5);
  });

  test('every category off empties the queue', async () => {
    const t = convexTest(schema, modules);
    await seedUser(t, 'clerk_none');
    await seedTierZeroNames(t, 5);

    await as(t).mutation(api.users.updateFilters, { categoryFilter: [], categoryNone: true });
    expect(await as(t).query(api.selections.getSwipeQueue, { randomSeed: 0 })).toEqual([]);
  });

  test('an older app saving [] for "all" clears a stale none flag', async () => {
    const t = convexTest(schema, modules);
    const userId = await seedUser(t, 'clerk_none');
    await seedTierZeroNames(t, 5);

    await as(t).mutation(api.users.updateFilters, { originFilter: [], originNone: true });
    await as(t).mutation(api.users.updateFilters, { originFilter: [] });

    const user = await t.run((ctx) => ctx.db.get(userId));
    expect(user?.originNone).toBe(false);
    expect(await as(t).query(api.selections.getSwipeQueue, { randomSeed: 0 })).toHaveLength(5);
  });
});

// #615: the smarter queue ranks a pool by popularity, Bambino-wide like rate
// and the user's taste, keeps explore cards in walk order, and gives linked
// users some of their partner's likes.
describe('getSwipeQueue ranking', () => {
  async function seedRanked(t: ReturnType<typeof convexTest>, ranks: (number | undefined)[]) {
    const now = Date.now();
    return await t.run(async (ctx) => {
      const ids: Id<'names'>[] = [];
      for (let i = 0; i < ranks.length; i++) {
        ids.push(
          await ctx.db.insert('names', {
            name: `R${i}`,
            gender: 'female',
            origin: i % 2 ? 'Irish' : 'Latin',
            meaning: 'test fixture',
            phonetic: `r${i}`,
            length: 2,
            firstLetter: 'R',
            popularityTier: 0,
            currentRank: ranks[i],
            sortKey: i / ranks.length,
            createdAt: now,
          }),
        );
      }
      return ids;
    });
  }

  test('ranks by popularity and tags every card with its source', async () => {
    const t = convexTest(schema, modules);
    await seedUser(t, 'clerk_rank');
    // Walk order is R0..R7; popularity is the reverse.
    const ids = await seedRanked(t, [800, 700, 600, 500, 400, 300, 200, 100]);
    const queue = await t
      .withIdentity({ subject: 'clerk_rank' })
      .query(api.selections.getSwipeQueue, { limit: 8, randomSeed: 0 });
    expect(queue).toHaveLength(8);
    expect(new Set(queue.map((n) => n._id))).toEqual(new Set(ids));
    // Most popular first; position 3 is an explore card in walk order.
    expect(queue[0]?._id).toBe(ids[7]);
    expect(queue[1]?._id).toBe(ids[6]);
    expect(queue[3]).toMatchObject({ _id: ids[0], queueSource: 'explore' });
    expect(queue.filter((n) => n.queueSource === 'ranked').length).toBeGreaterThan(4);
  });

  test('Bambino-wide like rate lifts a name among equally popular ones', async () => {
    const t = convexTest(schema, modules);
    await seedUser(t, 'clerk_glob');
    const ids = await seedRanked(t, [10, 10, 10, 10]);
    await t.run(async (ctx) => {
      await ctx.db.insert('nameStats', { nameId: ids[3]!, likes: 400, swipes: 1000 });
      for (const id of ids.slice(0, 3)) {
        await ctx.db.insert('nameStats', { nameId: id, likes: 10, swipes: 1000 });
      }
      await ctx.db.insert('queueModel', {
        key: 'current',
        p0: 0.04,
        features: [],
        users: 100,
        builtAt: 0,
      });
    });
    const queue = await t
      .withIdentity({ subject: 'clerk_glob' })
      .query(api.selections.getSwipeQueue, { limit: 4, randomSeed: 0 });
    expect(queue[0]?._id).toBe(ids[3]);
  });

  test("a linked user gets the partner's likes in partner slots", async () => {
    const t = convexTest(schema, modules);
    const me = await seedUser(t, 'clerk_me');
    const partner = await seedUser(t, 'clerk_partner');
    await t.run(async (ctx) => {
      await ctx.db.patch(me, { partnerId: partner });
      await ctx.db.patch(partner, { partnerId: me });
    });
    // 30 names; the partner liked the least popular one, far down the walk.
    const ranks = Array.from({ length: 30 }, (_, i) => i + 1);
    const ids = await seedRanked(t, ranks);
    const now = Date.now();
    await t.run(async (ctx) => {
      await ctx.db.insert('selections', {
        userId: partner,
        nameId: ids[29]!,
        selectionType: 'like',
        gender: 'female',
        origin: 'Irish',
        createdAt: now,
        updatedAt: now,
      });
    });
    const queue = await t
      .withIdentity({ subject: 'clerk_me' })
      .query(api.selections.getSwipeQueue, { limit: 10, randomSeed: 0 });
    expect(queue[2]).toMatchObject({ _id: ids[29], queueSource: 'partner' });
    expect(queue.filter((n) => n.queueSource === 'partner')).toHaveLength(1);
  });

  test("never offers a partner's like the user already swiped", async () => {
    const t = convexTest(schema, modules);
    const me = await seedUser(t, 'clerk_me2');
    const partner = await seedUser(t, 'clerk_partner2');
    await t.run(async (ctx) => {
      await ctx.db.patch(me, { partnerId: partner });
      await ctx.db.patch(partner, { partnerId: me });
    });
    const ids = await seedRanked(t, [1, 2, 3, 4, 5, 6]);
    await seedRejections(t, me, [ids[5]!]);
    const now = Date.now();
    await t.run(async (ctx) => {
      await ctx.db.insert('selections', {
        userId: partner,
        nameId: ids[5]!,
        selectionType: 'like',
        createdAt: now,
        updatedAt: now,
      });
    });
    const queue = await t
      .withIdentity({ subject: 'clerk_me2' })
      .query(api.selections.getSwipeQueue, { limit: 10, randomSeed: 0 });
    expect(queue.map((n) => n._id)).not.toContain(ids[5]);
    expect(queue).toHaveLength(5);
  });
});

// #291 / #615: passive signals stored with each swipe.
describe('recordSelection swipe signals', () => {
  test('stores decision time and queue source, drops out-of-range times', async () => {
    const t = convexTest(schema, modules);
    const userId = await seedUser(t, 'clerk_signals');
    const [a, b, c] = await seedTierZeroNames(t, 3);
    const as = t.withIdentity({ subject: 'clerk_signals' });
    await as.mutation(api.selections.recordSelection, {
      nameId: a!,
      selectionType: 'like',
      decisionMs: 1234.4,
      queueSource: 'partner',
    });
    await as.mutation(api.selections.recordSelection, {
      nameId: b!,
      selectionType: 'reject',
      decisionMs: 600_000,
    });
    await as.mutation(api.selections.recordSelection, { nameId: c!, selectionType: 'reject' });
    const rows = await t.run((ctx) =>
      ctx.db
        .query('selections')
        .withIndex('by_user', (q) => q.eq('userId', userId))
        .collect(),
    );
    const byName = new Map(rows.map((r) => [r.nameId, r]));
    expect(byName.get(a!)).toMatchObject({ decisionMs: 1234, queueSource: 'partner' });
    expect(byName.get(b!)?.decisionMs).toBeUndefined();
    expect(byName.get(c!)?.queueSource).toBeUndefined();
  });
});

// #780 (BAMBINO-6 regressed): a Canada user with narrow filters (boy, a
// category few names have) made the country walk db.get every country row,
// passing Convex's 4,096 index-range limit before the pool filled. These run
// with Convex's real transaction limits switched on.
// These seed 5,000 names (and up to 4,900 swipes) before one query, which takes
// ~3s on a CI runner and more under vitest 5, so the 5s default is too tight.
describe('getSwipeQueue within Convex limits', { timeout: 30_000 }, () => {
  const as = (t: ReturnType<typeof convexTest>) => t.withIdentity({ subject: 'clerk_narrow' });

  // `common` boy names that Canada ranks (classic), plus `rare` boy names in
  // the US long tail only (rare category).
  async function seedCountryUniverse(
    t: ReturnType<typeof convexTest>,
    common: number,
    rare: number,
    filters: { categoryFilter?: string[] },
  ) {
    const now = Date.now();
    const userId = await t.run(async (ctx) =>
      ctx.db.insert('users', {
        clerkId: 'clerk_narrow',
        email: 'clerk_narrow@example.test',
        createdAt: now,
        updatedAt: now,
        popularityCountry: 'ca',
        genderFilter: 'boy',
        ...filters,
      }),
    );
    const commonIds: Id<'names'>[] = [];
    const total = common + rare;
    // Insert in chunks so the fixture itself stays under the write limits.
    for (let start = 0; start < total; start += 1000) {
      await t.run(async (ctx) => {
        for (let i = start; i < Math.min(start + 1000, total); i++) {
          const isRare = i >= common;
          const sortKey = ((i * 7919) % total) / total;
          const nameId = await ctx.db.insert('names', {
            name: `${isRare ? 'Rare' : 'Common'}${i}`,
            gender: 'male',
            origin: 'Latin',
            meaning: 'test fixture',
            phonetic: `name${i}`,
            length: 6,
            firstLetter: isRare ? 'R' : 'C',
            popularityTier: isRare ? 2 : i % 3,
            categories: isRare ? ['rare'] : ['classic'],
            sortKey,
            createdAt: now,
          });
          if (!isRare) {
            commonIds.push(nameId);
            await ctx.db.insert('nameCountryRanks', {
              country: 'ca',
              nameId,
              gender: 'male',
              tier: i % 2,
              sortKey,
              currentRank: i + 1,
            });
          }
        }
      });
    }
    return { userId, commonIds };
  }

  test('a country user filtering on a rare category gets those names, not an error', async () => {
    const t = convexTest({ schema, modules, transactionLimits: true });
    await seedCountryUniverse(t, 5000, 30, { categoryFilter: ['rare'] });

    const queue = await as(t).query(api.selections.getSwipeQueue, { limit: 50, randomSeed: 0.5 });

    expect(queue).toHaveLength(30);
    expect(queue.every((n) => n.name.startsWith('Rare'))).toBe(true);
  });

  // BAMBINO-6 on 2026-12-19: a user with no filters who had swiped ~12,600 of
  // the ~14,000 names, first on US data, then (failing on every visit) on UK
  // data. Realistic name docs (long meanings) so bytes count. Loading every
  // selection plus walking the table was ~25,000 documents.
  async function seedHeavySwiper(
    t: ReturnType<typeof convexTest>,
    total: number,
    swiped: number,
    country?: 'gb',
  ) {
    const now = Date.now();
    const userId = await t.run(async (ctx) =>
      ctx.db.insert('users', {
        clerkId: 'clerk_narrow',
        email: 'clerk_narrow@example.test',
        createdAt: now,
        updatedAt: now,
        rejectedCount: swiped,
        ...(country ? { popularityCountry: country } : {}),
      }),
    );
    const meaning = 'A long fixture meaning, about as long as the real ones. '.repeat(8);
    const ids: Id<'names'>[] = [];
    for (let start = 0; start < total; start += 1000) {
      await t.run(async (ctx) => {
        for (let i = start; i < Math.min(start + 1000, total); i++) {
          const gender = i % 2 ? 'male' : 'female';
          const sortKey = ((i * 7919) % total) / total;
          const id = await ctx.db.insert('names', {
            name: `Name${i}`,
            gender,
            origin: 'Latin',
            meaning,
            phonetic: `name-${i}`,
            length: 6,
            firstLetter: 'N',
            popularityTier: i % 3,
            categories: ['classic'],
            categoryMask: 2,
            currentRank: i + 1,
            sortKey,
            createdAt: now,
          });
          ids.push(id);
          if (country) {
            await ctx.db.insert('nameCountryRanks', {
              country,
              nameId: id,
              gender,
              tier: i % 2,
              sortKey,
              currentRank: i + 1,
            });
          }
        }
      });
    }
    // Every name but each tenth is swiped. Convex ids don't follow swipe
    // order, so the swiped names are spread across the id range like this.
    const swipedIds = ids.filter((_, i) => i % 10 !== 0).slice(0, swiped);
    for (let start = 0; start < swipedIds.length; start += 1000) {
      await t.run(async (ctx) => {
        for (const nameId of swipedIds.slice(start, start + 1000)) {
          await ctx.db.insert('selections', {
            userId,
            nameId,
            selectionType: 'reject',
            origin: 'Latin',
            categoryMask: 2,
            createdAt: now,
            updatedAt: now,
          });
        }
      });
    }
    const swipedSet = new Set(swipedIds);
    return new Set(ids.filter((id) => !swipedSet.has(id)));
  }

  for (const country of [undefined, 'gb'] as const) {
    test(`a ${country ?? 'us'} user who swiped almost every name gets the rest, cheaply`, async () => {
      // PR 802 still failed now and then in production, so hold the query to
      // a small fraction of Convex's limits (32,000 documents, 4,096 ranges).
      const t = convexTest({
        schema,
        modules,
        transactionLimits: { documentsRead: 5_000, databaseQueries: 2_500 },
      });
      const unswiped = await seedHeavySwiper(t, 14000, 12600, country);

      const queue = await as(t).query(api.selections.getSwipeQueue, {
        limit: 50,
        randomSeed: 0.5,
      });

      expect(queue).toHaveLength(50);
      expect(queue.every((n) => unswiped.has(n._id))).toBe(true);
    });
  }

  // 2026-12-20 report: the heavy UK swiper had ~600 names left, mostly ones
  // the UK doesn't rank or that have no popularity tier at all. Only a few
  // cards loaded, then "seen them all", while Filters said names remained.
  test('a gb user with only unranked names left still gets a full deck', async () => {
    const t = convexTest({
      schema,
      modules,
      transactionLimits: { documentsRead: 12_000, databaseQueries: 2_500 },
    });
    const now = Date.now();
    const TOTAL = 14000;
    const userId = await t.run(async (ctx) =>
      ctx.db.insert('users', {
        clerkId: 'clerk_narrow',
        email: 'clerk_narrow@example.test',
        createdAt: now,
        updatedAt: now,
        popularityCountry: 'gb',
        rejectedCount: 13400,
      }),
    );
    const meaning = 'A long fixture meaning, about as long as the real ones. '.repeat(8);
    const swipedIds: Id<'names'>[] = [];
    const left = new Set<Id<'names'>>();
    const untieredLeft = new Set<Id<'names'>>();
    for (let start = 0; start < TOTAL; start += 1000) {
      await t.run(async (ctx) => {
        for (let i = start; i < Math.min(start + 1000, TOTAL); i++) {
          const gbRanked = i % 7 !== 0;
          const untiered = !gbRanked && (i / 7) % 2 === 0;
          const sortKey = ((i * 7919) % TOTAL) / TOTAL;
          const gender = i % 2 ? 'male' : 'female';
          const id = await ctx.db.insert('names', {
            name: `Name${i}`,
            gender,
            origin: 'Latin',
            meaning,
            phonetic: `name-${i}`,
            length: 6,
            firstLetter: 'N',
            ...(untiered ? {} : { popularityTier: i % 3, currentRank: i + 1 }),
            sortKey,
            createdAt: now,
          });
          if (gbRanked) {
            await ctx.db.insert('nameCountryRanks', {
              country: 'gb',
              nameId: id,
              gender,
              tier: i % 2,
              sortKey,
              currentRank: i + 1,
            });
          }
          // Every gb-ranked name is swiped, and 7 in 10 of the rest.
          if (gbRanked || (i / 7) % 10 < 7) swipedIds.push(id);
          else {
            left.add(id);
            if (untiered) untieredLeft.add(id);
          }
        }
      });
    }
    for (let start = 0; start < swipedIds.length; start += 1000) {
      await t.run(async (ctx) => {
        for (const nameId of swipedIds.slice(start, start + 1000)) {
          await ctx.db.insert('selections', {
            userId,
            nameId,
            selectionType: 'reject',
            createdAt: now,
            updatedAt: now,
          });
        }
      });
    }

    const queue = await as(t).query(api.selections.getSwipeQueue, { limit: 50, randomSeed: 0.5 });

    expect(queue).toHaveLength(50);
    expect(queue.every((n) => left.has(n._id))).toBe(true);
    expect(queue.some((n) => untieredLeft.has(n._id))).toBe(true);
  });

  test('a country user who swiped most country names still gets a full deck', async () => {
    const t = convexTest({ schema, modules, transactionLimits: true });
    const { userId, commonIds } = await seedCountryUniverse(t, 5000, 0, {});
    for (let start = 0; start < 4900; start += 1000) {
      await seedRejections(t, userId, commonIds.slice(start, Math.min(start + 1000, 4900)));
    }

    const queue = await as(t).query(api.selections.getSwipeQueue, { limit: 50, randomSeed: 0.5 });

    expect(queue).toHaveLength(50);
    const swiped = new Set(commonIds.slice(0, 4900));
    expect(queue.some((n) => swiped.has(n._id))).toBe(false);
  });
});
