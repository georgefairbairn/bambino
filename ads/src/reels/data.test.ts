import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type AdName, type MatchedName } from '../names';
import { COMEBACKS, FLORENCE, LATEST_YEAR, MATILDA, MATILDA_RANKS, OSCAR } from './data';

/** The app's own data, so a Reel can't show a rank the app wouldn't. */
const DATA = join(__dirname, '..', '..', '..', 'data');
type Row = { name: string; gender: 'F' | 'M'; year: number; rank: number };
const read = (file: string): Row[] => JSON.parse(readFileSync(join(DATA, file), 'utf8'));
const index = (rows: Row[]) => {
  const map = new Map<string, number>();
  for (const r of rows) map.set(`${r.name}|${r.gender}|${r.year}`, r.rank);
  return map;
};
const US = index(read(`ssa/popularity-${LATEST_YEAR}.json`));
const UK = index(read('uk/popularity.json'));
const AU = index(read('au/popularity.json'));
const NAMES: { name: string; gender: string; origin: string; meaning: string }[] = JSON.parse(
  readFileSync(join(DATA, 'names.json'), 'utf8'),
);

const sex = (n: AdName) => (n.gender === 'male' ? 'M' : 'F');
const key = (n: AdName, year = LATEST_YEAR) => `${n.name}|${sex(n)}|${year}`;

const checkCard = (n: AdName) => {
  expect(US.get(key(n))).toBe(n.rank);
  const row = NAMES.find((r) => r.name === n.name && r.gender === n.gender);
  expect(row?.origin).toBe(n.origin);
  expect(row?.meaning).toBe(n.meaning);
};

describe('reel data', () => {
  it.each([FLORENCE, OSCAR, MATILDA] as MatchedName[])('$name matches the US, UK and AU data', (n) => {
    checkCard(n);
    expect(UK.get(key(n))).toBe(n.uk.rank);
    expect(AU.get(key(n))).toBe(n.au!.rank);
    for (const [year, rank] of n.uk.history) expect(UK.get(key(n, year))).toBe(rank);
    for (const [year, rank] of n.au!.history) expect(AU.get(key(n, year))).toBe(rank);
  });

  it("shows Matilda's newest rank in all five countries", () => {
    const files = { ca: 'ca/popularity.json', ie: 'ie/popularity.json', gb: 'uk/popularity.json', au: 'au/popularity.json' };
    expect(MATILDA_RANKS.map((r) => r.code)).toEqual(['us', 'au', 'ca', 'ie', 'gb']);
    for (const r of MATILDA_RANKS) {
      const rows = read(r.code === 'us' ? `ssa/popularity-${LATEST_YEAR}.json` : files[r.code]);
      const newest = rows
        .filter((x) => x.name === 'Matilda' && x.gender === 'F')
        .sort((a, b) => b.year - a.year)[0];
      expect([newest?.rank, newest?.year]).toEqual([r.rank, r.year]);
    }
  });

  it('keeps every Keep or pass? card true to the app', () => {
    expect(COMEBACKS.items).toHaveLength(5);
    for (const item of COMEBACKS.items) {
      checkCard(item.name);
      expect(item.note).toContain(`#${item.name.rank} in ${LATEST_YEAR}`);
    }
  });
});
