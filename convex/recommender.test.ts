/// <reference types="vite/client" />
import { describe, expect, test } from 'vitest';
import { internal } from './_generated/api';
import {
  mixQueue,
  auc,
  contentKeys,
  contentScore,
  popScore,
  runReplay,
  zBlend,
  type NameFeatures,
  type Swipe,
} from './recommenderEval';
import { newTest, seedUser } from './test.helpers';

describe('auc', () => {
  test('perfect, reversed and tied rankings', () => {
    expect(auc([3, 2, 1], [1, 0, 0])).toBe(1);
    expect(auc([1, 2, 3], [1, 0, 0])).toBe(0);
    expect(auc([1, 1, 1], [1, 0, 0])).toBe(0.5);
    expect(auc([1, 2], [0, 0])).toBeNull();
  });
});

// Two taste groups: group A likes from the first 50 names, group B the next 50.
// Popularity says nothing. Co-like similarity and content should both find it.
function plantedTaste(): { swipes: Swipe[]; names: NameFeatures[]; partnerOf: (number | null)[] } {
  const names: NameFeatures[] = Array.from({ length: 100 }, (_, i) => ({
    rank: (i * 7919) % 1000,
    origin: i < 50 ? 'Irish' : 'Latin',
    firstLetter: 'ABCDEFGHIJ'[i % 10]!,
    length: 5,
    categories: [],
  }));
  const swipes: Swipe[] = [];
  const users = 40;
  for (let u = 0; u < users; u++) {
    const groupA = u % 2 === 0;
    // Each user sees every name once, in a user-specific order.
    for (let k = 0; k < 100; k++) {
      const n = (k * 17 + u * 5) % 100;
      const inGroup = groupA ? n < 50 : n >= 50;
      // Likes 60% of in-group names, nothing else.
      const like = inGroup && (n + u) % 5 < 3 ? 1 : 0;
      swipes.push({ u, n, like, t: k });
    }
  }
  const partnerOf = Array.from({ length: users }, (_, u) =>
    u % 4 === 0 ? u + 2 : u % 4 === 2 ? u - 2 : null,
  );
  return { swipes, names, partnerOf };
}

describe('live scorer helpers', () => {
  test('popScore prefers popular names and handles missing or zero ranks', () => {
    expect(popScore(1)).toBeGreaterThan(popScore(100));
    expect(popScore(100)).toBeGreaterThan(popScore(undefined));
    expect(Number.isFinite(popScore(0))).toBe(true);
  });

  test('contentScore rewards features this user likes more than everyone', () => {
    const user = new Map([
      ['o:Irish', { like: 8, seen: 20 }],
      ['o:Latin', { like: 0, seen: 20 }],
    ]);
    const g = () => 0.04;
    expect(contentScore(contentKeys('Irish', []), user, g)).toBeGreaterThan(0);
    expect(contentScore(contentKeys('Latin', []), user, g)).toBeLessThan(0);
    expect(contentScore(contentKeys('Greek', ['nature']), user, g)).toBe(0);
  });

  test('zBlend ignores flat signals and keeps ties tied', () => {
    expect(zBlend({ pop: [1, 1, 1], glob: [5, 5, 5] }, { pop: 1, glob: 1 })).toEqual([0, 0, 0]);
    const s = zBlend({ pop: [3, 2, 1], glob: [0, 0, 0] }, { pop: 1, glob: 1 });
    expect(s[0]).toBeGreaterThan(s[1]!);
    expect(s[1]).toBeGreaterThan(s[2]!);
  });
});

describe('runReplay', () => {
  test('finds planted taste and reports only aggregates', () => {
    const r = runReplay(plantedTaste());
    expect(r.users).toBe(40);
    expect(r.scorers.taste!.auc).toBeGreaterThan(0.75);
    expect(r.scorers.content!.auc).toBeGreaterThan(0.75);
    expect(r.blend.auc).toBeGreaterThan(0.75);
    expect(r.blend.topLikePct).toBeGreaterThan(r.testLikePct);
    expect(r.scorers.contentLite!.auc).toBeGreaterThan(0.75);
    expect(r.production.auc).toBeGreaterThan(0.6);
    // No per-user or per-name fields.
    expect(Object.keys(r).sort()).toEqual(
      ['blend', 'partner', 'production', 'scorers', 'testLikePct', 'testSwipes', 'users'].sort(),
    );
  });
});

describe('recommender:replay', () => {
  test('runs end to end on seeded data and skips test accounts', async () => {
    const t = newTest();
    const real = await seedUser(t, { clerkId: 'real_1' });
    const tester = await seedUser(t, { clerkId: 'x', email: 'e2e+clerk_test@example.com' });
    const nameIds = await t.run(async (ctx) => {
      const ids = [];
      for (let i = 0; i < 30; i++) {
        ids.push(
          await ctx.db.insert('names', {
            name: `N${i}`,
            gender: 'female',
            origin: i < 15 ? 'Irish' : 'Latin',
            meaning: 'fixture',
            phonetic: `n${i}`,
            length: 3,
            firstLetter: 'N',
            sortKey: i / 30,
            currentRank: i + 1,
            createdAt: 0,
          }),
        );
      }
      return ids;
    });
    await t.run(async (ctx) => {
      for (const userId of [real, tester]) {
        for (let i = 0; i < 30; i++) {
          await ctx.db.insert('selections', {
            userId,
            nameId: nameIds[i]!,
            selectionType: i % 3 === 0 ? 'like' : 'reject',
            createdAt: i,
            updatedAt: i,
          });
        }
      }
    });
    const r = await t.action(internal.recommender.replay, {});
    // 30 swipes: 6 held out, under MIN_TEST_SWIPES, so no user qualifies,
    // but the pipeline still runs. The test account never counts.
    expect(r.users).toBe(0);
    expect(r.partner.linkedUsers).toBe(0);

    // rebuildModel: per-name stats and the feature prior, real users only.
    const built = await t.action(internal.recommender.rebuildModel, {});
    expect(built.users).toBe(1);
    const { stats, model } = await t.run(async (ctx) => ({
      stats: await ctx.db.query('nameStats').collect(),
      model: await ctx.db.query('queueModel').first(),
    }));
    expect(stats).toHaveLength(30);
    expect(stats.find((s) => s.nameId === nameIds[0])).toMatchObject({ likes: 1, swipes: 1 });
    expect(stats.find((s) => s.nameId === nameIds[1])).toMatchObject({ likes: 0, swipes: 1 });
    expect(model?.p0).toBeCloseTo(10 / 30);
    expect(model?.features.find((f) => f.key === 'o:Irish')).toMatchObject({
      likes: 5,
      swipes: 15,
    });

    // A second run with nothing new writes nothing.
    expect((await t.action(internal.recommender.rebuildModel, {})).namesChanged).toBe(0);
  });
});

describe('mixQueue', () => {
  const list = (prefix: string, n: number) =>
    Array.from({ length: n }, (_, i) => ({ _id: `${prefix}${i}` }));
  const share = (queue: { queueSource: string }[], source: string) =>
    queue.filter((c) => c.queueSource === source).length / queue.length;

  test('about 1 card in 8 explores when there are no partner cards', () => {
    const queue = mixQueue(list('r', 200), list('e', 200), [], 80);
    expect(queue).toHaveLength(80);
    expect(share(queue, 'explore')).toBeCloseTo(0.1, 1);
    expect(share(queue, 'explore')).toBeGreaterThan(0);
    expect(share(queue, 'explore')).toBeLessThanOrEqual(1 / 8);
  });

  test('partner cards keep 1 slot in 5', () => {
    const queue = mixQueue(list('r', 200), list('e', 200), list('p', 200), 80);
    expect(share(queue, 'partner')).toBe(1 / 5);
    expect(share(queue, 'explore')).toBeLessThanOrEqual(1 / 8);
  });
});
