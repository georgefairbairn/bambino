import { describe, expect, test } from 'vitest';
import { api, internal } from './_generated/api';
import { foldName, nameLabel } from './nameSpelling';
import { newTest, seedName } from './test.helpers';

describe('accented spellings (#697)', () => {
  test('foldName strips accents and case', () => {
    expect(foldName('José')).toBe('jose');
    expect(foldName('Oisín')).toBe('oisin');
    expect(foldName('Ángeles')).toBe('angeles');
    expect(nameLabel({ name: 'Jose', displayName: 'José' })).toBe('José');
    expect(nameLabel({ name: 'Ivy' })).toBe('Ivy');
  });

  test('corrections set a display spelling only when it folds to the name', async () => {
    const t = newTest();
    await seedName(t, 'Jose');
    await seedName(t, 'Joaquin');

    const r = await t.mutation(internal.names.applyNameCorrections, {
      corrections: [
        { name: 'Jose', displayName: 'José' },
        { name: 'Joaquin', displayName: 'Juan' },
      ],
    });
    expect(r.summary.displayNameChanges).toBe(1);
    expect(r.summary.badDisplayName).toBe(1);

    const rows = await t.run((ctx) => ctx.db.query('names').collect());
    expect(rows.find((n) => n.name === 'Jose')?.displayName).toBe('José');
    expect(rows.find((n) => n.name === 'Joaquin')?.displayName).toBeUndefined();

    // Re-running is a no-op.
    const again = await t.mutation(internal.names.applyNameCorrections, {
      corrections: [{ name: 'Jose', displayName: 'José' }],
    });
    expect(again.summary.noop).toBe(1);
  });

  test('search ignores accents', async () => {
    const t = newTest();
    await seedName(t, 'Jose');
    await t.mutation(internal.names.applyNameCorrections, {
      corrections: [{ name: 'Jose', displayName: 'José' }],
    });
    const asUser = t.withIdentity({ subject: 'clerk_search' });
    for (const search of ['josé', 'jose', 'JOS']) {
      const found = await asUser.query(api.names.searchNames, { search, firstLetter: 'J' });
      expect(found.map((n) => n.name)).toEqual(['Jose']);
    }
  });

  test('insertNames keeps an accented spelling and rejects a different name', async () => {
    const t = newTest();
    const entry = { gender: 'male' as const, origin: 'Irish', meaning: 'm', phonetic: 'p' };
    await t.mutation(internal.names.insertNames, {
      entries: [{ ...entry, name: 'Oisin', displayName: 'Oisín' }],
    });
    const row = await t.run((ctx) => ctx.db.query('names').first());
    expect(row).toMatchObject({ name: 'Oisin', displayName: 'Oisín', firstLetter: 'O' });
    await expect(
      t.mutation(internal.names.insertNames, {
        entries: [{ ...entry, name: 'Cian', displayName: 'Ciarán' }],
      }),
    ).rejects.toThrow();
  });
});
