import { describe, expect, test } from 'vitest';
import { internal } from './_generated/api';
import { newTest, seedName } from './test.helpers';

const entry = (name: string, gender: 'male' | 'female' | 'neutral') => ({
  name,
  gender,
  origin: 'Welsh',
  meaning: 'test fixture',
  phonetic: name.toLowerCase(),
});

describe('insertNames', () => {
  test('adds new names in the long-tail tier and skips existing ones', async () => {
    const t = newTest();
    await seedName(t, 'Seren');

    const r = await t.mutation(internal.names.insertNames, {
      entries: [entry('Seren', 'female'), entry('Osian', 'male'), entry('Deniz', 'neutral')],
    });
    expect(r).toEqual({ total: 3, inserted: 2, existed: 1 });

    const rows = await t.run((ctx) => ctx.db.query('names').collect());
    const osian = rows.find((n) => n.name === 'Osian');
    expect(osian).toMatchObject({
      gender: 'male',
      primaryGender: 'male',
      popularityTier: 2,
      firstLetter: 'O',
      length: 5,
      categories: [],
    });
    expect(rows.find((n) => n.name === 'Deniz')?.primaryGender).toBeUndefined();
    expect(rows.filter((n) => n.name === 'Seren')).toHaveLength(1);

    // Re-running is a no-op.
    const again = await t.mutation(internal.names.insertNames, {
      entries: [entry('Osian', 'male')],
    });
    expect(again.inserted).toBe(0);
  });
});
