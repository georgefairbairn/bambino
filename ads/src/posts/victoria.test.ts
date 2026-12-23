import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { move, VICTORIA, victoriaList } from './victoria';

const NAMES: { name: string; origin: string; meaning: string; phonetic?: string }[] = JSON.parse(
  readFileSync(join(__dirname, '../../../data/names.json'), 'utf8'),
);

describe('Victoria top names', () => {
  it.each(['girls', 'boys'] as const)('lists five different %s in rank order, as the app describes them', (sex) => {
    const rows = VICTORIA[sex];
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(rows.map((r) => r.name)).size).toBe(5);
    for (const r of rows) {
      const app = NAMES.find((n) => n.name === r.name);
      expect(r.gender).toBe(sex === 'girls' ? 'female' : 'male');
      expect(app?.origin).toBe(r.origin);
      expect(app?.phonetic ?? '').toBe(r.phonetic);
      expect(app?.meaning.startsWith(r.meaning)).toBe(true);
    }
    expect(victoriaList(sex).rows).toHaveLength(5);
  });

  it('words each move from the two ranks', () => {
    const n = VICTORIA.girls[0]!;
    expect(move({ ...n, rank: 1, was: 3 })).toBe('↑ 2');
    expect(move({ ...n, rank: 4, was: 1 })).toBe('↓ 3');
    expect(move({ ...n, rank: 2, was: 2 })).toBe('Same');
    expect(move({ ...n, rank: 5, was: null })).toBe('New');
  });
});
