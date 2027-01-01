import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FPS } from '../compositions';
import { getEndCardPhases } from '../end-card';
import { getLayout } from '../layout';
import { getHeadlineWordProgress } from '../motion';
import { getScene } from '../scene';
import { getBeat, getHeadlines } from '../timeline';
import {
  ANIMALS,
  BIG_IN_AUSTRALIA,
  BIG_IN_UK,
  CHRISTMAS,
  COMEBACKS,
  COUPLES_AGREE,
  COUPLES_SPLIT,
  DECEMBER,
  FRESH_START,
  GRID,
  LISTS,
  MOST_LIKED,
  RISING_2025,
  RISING_BOYS,
  RISING_GIRLS,
  SPOTLIGHTS,
  TIPS,
  TOP_BOYS_2025,
  TOP_GIRLS_2025,
  VERSUS,
  type NameList,
} from './data';

/** US ranks from the app's own data files, keyed name|F/M|year. */
const US = new Map<string, number>();
for (const file of [
  'popularity.json',
  'popularity-new.json',
  'ssa/popularity-2024.json',
  'ssa/popularity-2025.json',
]) {
  const rows: { name: string; gender: string; year: number; rank: number }[] = JSON.parse(
    readFileSync(join(__dirname, '../../../data', file), 'utf8'),
  );
  for (const r of rows) US.set(`${r.name}|${r.gender}|${r.year}`, r.rank);
}

const ranks = (s: string) =>
  [...s.matchAll(/#([\d,]+)/g)].map((m) => Number(m[1]!.replace(/,/g, '')));

const frameSlides = GRID.flatMap((p) => (p.slides === 'reel' ? [] : p.slides)).filter(
  (s): s is Extract<typeof s, { kind: 'frame' }> => s.kind === 'frame',
);

describe('posts grid', () => {
  it('fills three full rows of the profile grid', () => {
    expect(GRID).toHaveLength(9);
    expect(new Set(GRID.map((p) => p.slug)).size).toBe(GRID.length);
  });

  it("keeps every carousel within Instagram's ten-slide limit", () => {
    for (const p of GRID) if (p.slides !== 'reel') expect(p.slides.length).toBeLessThanOrEqual(10);
  });

  it('only uses ad frames where the headline has finished popping in', () => {
    for (const s of frameSlides) {
      const index = getBeat(s.frame).headlineIndex;
      if (index === null || index === 0) continue; // The hook and the end card carry no slot headline.
      const words = getHeadlines(s.hook)[index]!.split(' ').length;
      expect(getHeadlineWordProgress(s.frame, FPS, words).every((t) => t === 1)).toBe(true);
    }
  });

  it('catches every visible card at rest, never mid-swipe', () => {
    const layout = getLayout('feed');
    for (const s of frameSlides) {
      for (const phone of getScene(s.frame, layout).phones) {
        const { base, pushed, sheetProgress } = phone.stack;
        if (base.kind !== 'explore' || pushed || sheetProgress > 0 || !base.front) continue;
        expect(base.front.x).toBe(0);
      }
    }
  });

  it('shows the finished end card, badge included, on the download slide', () => {
    const phases = getEndCardPhases(getScene(599, getLayout('feed')).endCard);
    expect(phases).toMatchObject({ icon: 1, tagline: 1, badge: 1, collapse: 1 });
  });
});

describe('name lists', () => {
  const each = (fn: (list: NameList) => void) => Object.values(LISTS).forEach(fn);

  it('lists ten different names each', () => {
    each((list) => {
      expect(list.rows).toHaveLength(10);
      expect(new Set(list.rows.map((r) => r.name)).size).toBe(10);
    });
  });

  it('orders the rising lists by places climbed, and the figure matches the ranks', () => {
    for (const list of [RISING_GIRLS, RISING_BOYS, RISING_2025]) {
      const climbs = list.rows.map((r) => {
        const [then, now] = ranks(r.note);
        expect(now!).toBeLessThanOrEqual(200);
        expect(Number(r.stat.replace(/[^\d]/g, ''))).toBe(then! - now!);
        return then! - now!;
      });
      expect(climbs).toEqual([...climbs].sort((a, b) => b - a));
    }
  });

  it('only calls a name a comeback if it was top 100, fell below 400 and is top 100 again', () => {
    const now = COMEBACKS.rows.map((r) => {
      const [in1920, low] = ranks(r.note);
      const [latest] = ranks(r.stat);
      expect(in1920!).toBeLessThanOrEqual(100);
      expect(low!).toBeGreaterThan(400);
      expect(latest!).toBeLessThanOrEqual(100);
      return latest!;
    });
    expect(now).toEqual([...now].sort((a, b) => a - b));
  });

  it('never claims more recent data than the app has (2025)', () => {
    each((list) => {
      for (const text of [list.subtitle, ...list.rows.flatMap((r) => [r.stat, r.note])]) {
        expect(text).not.toMatch(/today|20(2[6-9])/);
      }
    });
  });
});

describe('social batch data', () => {
  it('orders the December list by 2023 rank', () => {
    const r = DECEMBER.rows.map((row) => Number(row.stat.replace(/[^\d]/g, '')));
    expect(r).toEqual([...r].sort((a, b) => a - b));
  });

  it('lists spotlight ranks oldest first, ending on 2023 or later', () => {
    for (const s of Object.values(SPOTLIGHTS)) {
      const years = s.ranks.map((r) => r.year);
      expect(years).toEqual([...years].sort((a, b) => a - b));
      expect(years.at(-1)).toBeGreaterThanOrEqual(2023);
    }
  });

  it('takes every 2025-era figure from the app data', () => {
    for (const [i, row] of TOP_GIRLS_2025.rows.entries()) {
      expect(US.get(`${row.name}|F|2025`)).toBe(i + 1);
      expect(row.stat).toBe(`#${i + 1}`);
    }
    for (const [i, row] of TOP_BOYS_2025.rows.entries()) {
      expect(US.get(`${row.name}|M|2025`)).toBe(i + 1);
      expect(row.stat).toBe(`#${i + 1}`);
    }
    for (const row of [...CHRISTMAS.rows, ...FRESH_START.rows, ...ANIMALS.rows]) {
      expect(US.get(`${row.name}|${row.gender === 'male' ? 'M' : 'F'}|2025`)).toBe(ranks(row.stat)[0]);
    }
    for (const row of RISING_2025.rows) {
      const sex = row.gender === 'male' ? 'M' : 'F';
      const [then, now] = ranks(row.note);
      expect(US.get(`${row.name}|${sex}|2024`)).toBe(then);
      expect(US.get(`${row.name}|${sex}|2025`)).toBe(now);
    }
    for (const r of SPOTLIGHTS.silas.ranks) expect(US.get(`Silas|M|${r.year}`)).toBe(r.rank);
    for (const r of SPOTLIGHTS.atlas.ranks) expect(US.get(`Atlas|M|${r.year}`)).toBe(r.rank);
    for (const { a, b } of Object.values(VERSUS)) {
      for (const side of [a, b]) {
        expect(US.get(`${side.name}|${side.gender === 'male' ? 'M' : 'F'}|${side.year}`)).toBe(side.rank);
      }
    }
  });

  it('lists every Australian top 50 name outside the UK top 125 as big in Australia', () => {
    type Row = { name: string; gender: string; year: number; rank: number };
    const load = (country: string): Row[] =>
      JSON.parse(readFileSync(join(__dirname, `../../../data/${country}/popularity.json`), 'utf8'));
    const uk = new Map(load('uk').filter((r) => r.year === 2025).map((r) => [`${r.name}|${r.gender}`, r.rank]));
    const expected = load('au')
      .filter((r) => r.year === 2025 && r.rank <= 50)
      .map((r) => ({ name: r.name, sex: r.gender, au: r.rank, uk: uk.get(`${r.name}|${r.gender}`) }))
      .filter((r) => r.uk === undefined || r.uk > 125)
      .sort((a, b) => a.au - b.au);
    const listed = BIG_IN_AUSTRALIA.rows.map((row) => ({
      name: row.name,
      sex: row.gender === 'male' ? 'M' : 'F',
      au: ranks(row.stat)[0],
      uk: ranks(row.note)[0],
    }));
    expect(listed).toEqual(expected);
  });

  it('only lists UK top 50 names outside the US top 250 as big in the UK', () => {
    const uk: { name: string; gender: string; year: number; rank: number }[] = JSON.parse(
      readFileSync(join(__dirname, '../../../data/uk/popularity.json'), 'utf8'),
    );
    for (const row of BIG_IN_UK.rows) {
      const sex = row.gender === 'male' ? 'M' : 'F';
      const ukRank = uk.find((r) => r.name === row.name && r.gender === sex && r.year === 2025)?.rank;
      const usRank = US.get(`${row.name}|${sex}|2025`);
      expect(ranks(row.stat)[0]).toBe(ukRank);
      expect(ranks(row.note)[0]).toBe(usRank);
      expect(ukRank!).toBeLessThanOrEqual(50);
      expect(usRank!).toBeGreaterThan(250);
    }
  });

  it('keeps tips short enough for one card', () => {
    for (const t of Object.values(TIPS)) {
      expect(t.items.length).toBeLessThanOrEqual(5);
      for (const i of t.items) expect(i.body.length).toBeLessThanOrEqual(60);
    }
  });
});

describe('swipe study lists', () => {
  const study = JSON.parse(
    readFileSync(join(__dirname, '../../../website/data/swipe-study.json'), 'utf8'),
  );
  const all = [...study.agree, ...study.divisive, ...study.girls, ...study.boys];
  it('matches the published study figures', () => {
    const check = (list: NameList, key: string) =>
      list.rows.forEach((r) => {
        const row = all.find((s: { name: string }) => s.name === r.name);
        expect(r.stat).toBe(`${Math.round(row[key])}%`);
      });
    check(COUPLES_AGREE, 'bothLikePct');
    check(COUPLES_SPLIT, 'splitPct');
    check(MOST_LIKED, 'likePct');
  });
});
