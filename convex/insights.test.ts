import { describe, expect, test } from 'vitest';
import { internal } from './_generated/api';
import type { Id } from './_generated/dataModel';
import { MIN_ALSO_LIKED_LIKERS, MIN_COLIKERS, MIN_COUPLES, MIN_USERS } from './insights';
import { newTest, seedName, seedUser, type TestConvex } from './test.helpers';

async function decide(t: TestConvex, userId: Id<'users'>, nameId: Id<'names'>, like: boolean) {
  const now = Date.now();
  await t.run((ctx) =>
    ctx.db.insert('selections', {
      userId,
      nameId,
      selectionType: like ? 'like' : 'reject',
      createdAt: now,
      updatedAt: now,
    }),
  );
}

async function setGender(t: TestConvex, id: Id<'names'>, gender: string, currentRank?: number) {
  await t.run((ctx) => ctx.db.patch(id, { gender, currentRank }));
}

describe('insights.swipeStudy', () => {
  test('reports only aggregates, skips test accounts and small samples', async () => {
    const t = newTest();
    const ivy = await seedName(t, 'Ivy');
    const rare = await seedName(t, 'Rare');
    await setGender(t, ivy, 'female', 40);
    await setGender(t, rare, 'female', 900);

    // MIN_USERS real users in couples of two; the first in each couple likes Ivy,
    // the second likes it only in even couples (so half the couples split).
    const users: Id<'users'>[] = [];
    for (let i = 0; i < MIN_USERS + (MIN_USERS % 2); i++) {
      users.push(await seedUser(t, { clerkId: `u${i}` }));
    }
    for (let i = 0; i + 1 < users.length; i += 2) {
      await t.run(async (ctx) => {
        await ctx.db.patch(users[i]!, { partnerId: users[i + 1]! });
        await ctx.db.patch(users[i + 1]!, { partnerId: users[i]! });
      });
      await decide(t, users[i]!, ivy, true);
      await decide(t, users[i + 1]!, ivy, (i / 2) % 2 === 0);
    }
    // A handful decide on Rare: below both thresholds, so it's never reported.
    for (const u of users.slice(0, 3)) await decide(t, u, rare, true);
    // Test accounts are ignored even if they swipe a lot.
    const bot = await seedUser(t, { clerkId: 'e2e', email: 'e2e+clerk_test@example.com' });
    await decide(t, bot, ivy, false);

    const out = await t.action(internal.insights.swipeStudy, {});
    const couples = users.length / 2;
    expect(couples).toBeGreaterThanOrEqual(MIN_COUPLES);
    expect(out.totals.namesReported).toBe(1);
    expect(out.mostLiked.girls).toHaveLength(1);
    expect(out.mostLiked.girls[0]!.name).toBe('Ivy');
    const splitCouples = Math.floor(couples / 2);
    expect(out.mostDivisive[0]!.splitPct).toBeCloseTo((splitCouples / couples) * 100, 0);
    expect(out.leastLikedTop100[0]!.name).toBe('Ivy');
    expect(JSON.stringify(out)).not.toMatch(/clerk|example|u\d/);
  });

  test('alsoLiked pairs names liked by the same people, with minimum counts', async () => {
    const t = newTest();
    const ivy = await seedName(t, 'Ivy');
    const rose = await seedName(t, 'Rose');
    const june = await seedName(t, 'June');
    const users: Id<'users'>[] = [];
    for (let i = 0; i < MIN_ALSO_LIKED_LIKERS; i++)
      users.push(await seedUser(t, { clerkId: `u${i}` }));
    for (const [i, u] of users.entries()) {
      await decide(t, u, ivy, true);
      // Rose: liked by MIN_COLIKERS of Ivy's fans. June: one short of it.
      if (i < MIN_COLIKERS) await decide(t, u, rose, true);
      if (i < MIN_COLIKERS - 1) await decide(t, u, june, true);
    }
    const out = await t.action(internal.insights.swipeStudy, {});
    expect(out.alsoLiked).toEqual({ Ivy: ['Rose'] });
    expect(out.namesWithLikers[String(MIN_ALSO_LIKED_LIKERS)]).toBe(1);
  });

  test('alsoLiked skips names with too few likers', async () => {
    const t = newTest();
    const ivy = await seedName(t, 'Ivy');
    const rose = await seedName(t, 'Rose');
    for (let i = 0; i < MIN_ALSO_LIKED_LIKERS - 1; i++) {
      const u = await seedUser(t, { clerkId: `u${i}` });
      await decide(t, u, ivy, true);
      await decide(t, u, rose, true);
    }
    const out = await t.action(internal.insights.swipeStudy, {});
    expect(out.alsoLiked).toEqual({});
  });
});
