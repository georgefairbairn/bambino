import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHORT_NAMES } from './data';
import { DECKS } from './ListSlide';
import { RISERS } from './risers';
import { TWO_PHONE_SHORTS } from './TwoPhoneShort';

/** Every figure a short or slideshow shows must be the app's own data. */
const DATA = join(__dirname, '..', '..', '..', 'data');
type Row = { name: string; gender: 'F' | 'M'; year: number; rank: number };
const ranks = new Map<string, number>();
for (const year of [2024, 2025]) {
  const rows: Row[] = JSON.parse(readFileSync(join(DATA, `ssa/popularity-${year}.json`), 'utf8'));
  for (const r of rows) ranks.set(`${r.name}|${r.gender}|${r.year}`, r.rank);
}
const NAMES: { name: string; gender: string; origin: string; meaning: string; phonetic?: string }[] = JSON.parse(
  readFileSync(join(DATA, 'names.json'), 'utf8'),
);
/** US rank as the app shows it: unisex names take the better of the two lists. */
const usRank = (name: string, gender: string, year = 2025) => {
  const sexes = gender === 'male' ? ['M'] : gender === 'female' ? ['F'] : ['M', 'F'];
  const found = sexes.map((s) => ranks.get(`${name}|${s}|${year}`)).filter((r): r is number => r !== undefined);
  return found.length ? Math.min(...found) : 0;
};

describe('shorts data', () => {
  it.each(Object.values(SHORT_NAMES))('$name matches names.json and the 2025 SSA rank', (n) => {
    const row = NAMES.find((r) => r.name === n.name);
    expect(row?.gender).toBe(n.gender);
    expect(row?.origin).toBe(n.origin);
    expect(row?.meaning.startsWith(n.meaning)).toBe(true);
    expect(row?.phonetic).toBe(n.phonetic);
    expect(usRank(n.name, n.gender)).toBe(n.rank);
  });

  it.each(RISERS)('$name climbed from $was to $now', (r) => {
    const sex = r.gender === 'male' ? 'M' : 'F';
    expect(ranks.get(`${r.name}|${sex}|2024`)).toBe(r.was);
    expect(ranks.get(`${r.name}|${sex}|2025`)).toBe(r.now);
  });

  it('1920 ranks match the SSA data', () => {
    const rows: Row[] = JSON.parse(readFileSync(join(DATA, 'popularity.json'), 'utf8'));
    for (const item of DECKS.Nineteen20.items) {
      const sex = item.gender === 'male' ? 'M' : 'F';
      const row = rows.find((r) => r.name === item.name && r.gender === sex && r.year === 1920);
      expect(item.stat.kind === 'climb' && item.stat.was).toBe(row?.rank);
      expect(item.stat.kind === 'climb' && item.stat.now).toBe(usRank(item.name, item.gender));
    }
  });

  it('slideshow ranks match the SSA data', () => {
    for (const deck of Object.values(DECKS)) {
      for (const item of deck.items) {
        if (item.stat.kind === 'rank') expect(usRank(item.name, item.gender)).toBe(item.stat.rank);
      }
    }
  });

  it('the three-letter deck has every name that short in the US top 100', () => {
    const rows: Row[] = JSON.parse(readFileSync(join(DATA, 'ssa/popularity-2025.json'), 'utf8'));
    const expected = rows.filter((r) => r.name.length <= 3 && r.rank <= 100).map((r) => r.name);
    expect(DECKS.ThreeLetters.items.map((i) => i.name).sort()).toEqual(expected.sort());
  });

  it('UK ranks match the ONS and NRS data', () => {
    const rows: Row[] = JSON.parse(readFileSync(join(DATA, 'uk/popularity.json'), 'utf8'));
    for (const deck of Object.values(DECKS)) {
      for (const item of deck.items) {
        if (item.stat.kind !== 'compare') continue;
        const sexes = item.gender === 'male' ? ['M'] : item.gender === 'female' ? ['F'] : ['M', 'F'];
        const found = rows.filter((r) => r.name === item.name && sexes.includes(r.gender) && r.year === 2025);
        expect(item.stat.uk).toBe(Math.min(...found.map((r) => r.rank)));
        expect(item.stat.us).toBe(usRank(item.name, item.gender));
      }
    }
  });

  it('captions that quote a US rank quote the right one', () => {
    for (const props of Object.values(TWO_PHONE_SHORTS)) {
      for (const round of props.rounds) {
        const quoted = round.caption?.match(/US #(\d+)/);
        if (quoted) expect(Number(quoted[1])).toBe(round.name.rank);
      }
    }
  });

  it('swipe study sets only use names from the published top tens', () => {
    const study: Record<'agree' | 'divisive' | 'underrated' | 'girls' | 'boys', { name: string }[]> = JSON.parse(
      readFileSync(join(DATA, '../website/data/swipe-study.json'), 'utf8'),
    );
    const names = (rows: { name: string }[]) => rows.slice(0, 10).map((r) => r.name);
    for (const r of TWO_PHONE_SHORTS.Agree2.rounds) expect(names(study.agree)).toContain(r.name.name);
    for (const r of TWO_PHONE_SHORTS.Divisive2.rounds) expect(names(study.divisive)).toContain(r.name.name);
    for (const r of TWO_PHONE_SHORTS.LikedGirls2.rounds) expect(names(study.girls)).toContain(r.name.name);
    for (const r of TWO_PHONE_SHORTS.LikedBoys2.rounds) expect(names(study.boys)).toContain(r.name.name);
    for (const r of TWO_PHONE_SHORTS.Underrated2.rounds) {
      expect(names(study.underrated)).toContain(r.name.name);
      expect(r.name.rank).toBeGreaterThan(300);
    }
  });
});
