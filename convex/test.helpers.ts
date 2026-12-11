/// <reference types="vite/client" />
// Shared fixtures for the Convex test suite. The second dot in this filename
// makes `convex deploy` skip it, so it never ships as a backend module.
import { convexTest, type TestConvex as SchemaTestConvex } from 'convex-test';
import schema from './schema';
import type { Doc, Id } from './_generated/dataModel';

export const modules = import.meta.glob('./**/*.ts');

export type TestConvex = SchemaTestConvex<typeof schema>;

export function newTest(): TestConvex {
  return convexTest(schema, modules);
}

type UserOpts = Partial<Omit<Doc<'users'>, '_id' | '_creationTime'>> & { clerkId: string };

export async function seedUser(t: TestConvex, opts: UserOpts): Promise<Id<'users'>> {
  const now = Date.now();
  return await t.run(async (ctx) =>
    ctx.db.insert('users', {
      email: `${opts.clerkId}@example.test`,
      nameConfirmed: true,
      createdAt: now,
      updatedAt: now,
      ...opts,
    }),
  );
}

export async function seedName(t: TestConvex, name: string): Promise<Id<'names'>> {
  const now = Date.now();
  return await t.run(async (ctx) =>
    ctx.db.insert('names', {
      name,
      gender: 'girl',
      origin: 'Latin',
      meaning: 'test fixture',
      phonetic: name.toLowerCase(),
      length: name.length,
      firstLetter: name[0]!,
      sortKey: Math.random(),
      createdAt: now,
    }),
  );
}

/** Two users already linked as partners. */
export async function seedPair(
  t: TestConvex,
  opts: { aPremium?: boolean; bPremium?: boolean } = {},
): Promise<{
  aId: Id<'users'>;
  bId: Id<'users'>;
  asA: ReturnType<TestConvex['withIdentity']>;
  asB: ReturnType<TestConvex['withIdentity']>;
}> {
  const aId = await seedUser(t, { clerkId: 'clerk_a', name: 'Alex', isPremium: opts.aPremium });
  const bId = await seedUser(t, { clerkId: 'clerk_b', name: 'Blair', isPremium: opts.bPremium });
  await t.run(async (ctx) => {
    await ctx.db.patch(aId, { partnerId: bId });
    await ctx.db.patch(bId, { partnerId: aId });
  });
  return {
    aId,
    bId,
    asA: t.withIdentity({ subject: 'clerk_a' }),
    asB: t.withIdentity({ subject: 'clerk_b' }),
  };
}

/** Insert a match between two users with canonical user1Id < user2Id ordering. */
export async function seedMatch(
  t: TestConvex,
  aId: Id<'users'>,
  bId: Id<'users'>,
  nameId: Id<'names'>,
  extra: Partial<Doc<'matches'>> = {},
): Promise<Id<'matches'>> {
  const [user1Id, user2Id] = aId < bId ? [aId, bId] : [bId, aId];
  const now = Date.now();
  return await t.run(async (ctx) =>
    ctx.db.insert('matches', {
      nameId,
      user1Id,
      user2Id,
      matchedAt: now,
      createdAt: now,
      updatedAt: now,
      ...extra,
    }),
  );
}

export async function allMatches(t: TestConvex): Promise<Doc<'matches'>[]> {
  return await t.run(async (ctx) => ctx.db.query('matches').collect());
}

export async function getUser(t: TestConvex, id: Id<'users'>): Promise<Doc<'users'> | null> {
  return await t.run(async (ctx) => ctx.db.get(id));
}
