/// <reference types="vite/client" />
import { convexTest } from 'convex-test';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import schema from './schema';
import { api } from './_generated/api';
import type { Id } from './_generated/dataModel';

const modules = import.meta.glob('./**/*.ts');

async function seedPair(t: ReturnType<typeof convexTest>) {
  const now = Date.now();
  return await t.run(async (ctx) => {
    const user = (clerkId: string, name: string) =>
      ctx.db.insert('users', {
        clerkId,
        email: `${clerkId}@example.test`,
        name,
        createdAt: now,
        updatedAt: now,
      });
    const aId = await user('clerk_a', 'Avery');
    const bId = await user('clerk_b', 'Blake');
    await ctx.db.patch(aId, { partnerId: bId });
    await ctx.db.patch(bId, { partnerId: aId });
    const nameIds: Id<'names'>[] = [];
    for (const name of ['Aurora', 'Rowan']) {
      nameIds.push(
        await ctx.db.insert('names', {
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
    return { aId, bId, nameIds };
  });
}

const like = (t: ReturnType<typeof convexTest>, subject: string, nameId: Id<'names'>) =>
  t
    .withIdentity({ subject })
    .mutation(api.selections.recordSelection, { nameId, selectionType: 'like' });

const pushes = (t: ReturnType<typeof convexTest>) =>
  t.run(async (ctx) => {
    const rows = await ctx.db.system.query('_scheduled_functions').collect();
    return rows.map((row) => row.args[0]);
  });

describe('match notifications', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('tells the partner who liked first, without naming the name', async () => {
    const t = convexTest(schema, modules);
    const { aId, nameIds } = await seedPair(t);

    await like(t, 'clerk_a', nameIds[0]!);
    expect(await pushes(t)).toHaveLength(0);

    await like(t, 'clerk_b', nameIds[0]!);
    const sent = await pushes(t);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ userId: aId, data: { type: 'match' } });
    // Matches past the first are behind the paywall, so the push can't name one.
    expect(`${sent[0].title} ${sent[0].body}`).not.toContain('Aurora');
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test('a burst of matches sends one notification, then they resume', async () => {
    const t = convexTest(schema, modules);
    const { nameIds } = await seedPair(t);
    await like(t, 'clerk_a', nameIds[0]!);
    await like(t, 'clerk_a', nameIds[1]!);

    await like(t, 'clerk_b', nameIds[0]!);
    await like(t, 'clerk_b', nameIds[1]!);
    expect(await pushes(t)).toHaveLength(1);

    await t.run(async (ctx) => {
      for (const m of await ctx.db.query('matches').collect()) {
        await ctx.db.patch(m._id, { matchedAt: Date.now() - 11 * 60 * 1000 });
      }
      const all = await ctx.db.query('matches').collect();
      const again = all[all.length - 1]!;
      await ctx.db.delete(again._id);
    });
    await like(t, 'clerk_b', nameIds[1]!);
    expect(await pushes(t)).toHaveLength(2);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
  });
});
