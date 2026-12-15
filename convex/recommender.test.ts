/// <reference types="vite/client" />
import { describe, expect, test } from 'vitest';
import { internal } from './_generated/api';
import { auc, runReplay, type NameFeatures, type Swipe } from './recommenderEval';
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

describe('runReplay', () => {
  test('finds planted taste and reports only aggregates', () => {
    const r = runReplay(plantedTaste());
    expect(r.users).toBe(40);
    expect(r.scorers.taste!.auc).toBeGreaterThan(0.75);
    expect(r.scorers.content!.auc).toBeGreaterThan(0.75);
    expect(r.blend.auc).toBeGreaterThan(0.75);
    expect(r.blend.topLikePct).toBeGreaterThan(r.testLikePct);
    // No per-user or per-name fields.
    expect(Object.keys(r).sort()).toEqual(
      ['blend', 'partner', 'scorers', 'testLikePct', 'testSwipes', 'users'].sort(),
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
  });
});
