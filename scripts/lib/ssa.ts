import * as fs from 'fs';
import * as path from 'path';

export interface PopularityRecord {
  name: string;
  gender: string;
  year: number;
  rank: number;
  count: number;
}

/** Every name in data/names.json: the pool that popularity ranks are taken within. */
export function loadNamePool(repoRoot: string): Set<string> {
  const namesPath = path.join(repoRoot, 'data/names.json');
  const names: { name: string }[] = JSON.parse(fs.readFileSync(namesPath, 'utf-8'));
  return new Set(names.map((n) => n.name));
}

/** Parses one SSA yobYYYY.txt file (lines of `Name,Gender,Count`). */
export function parseYearFile(content: string): { name: string; gender: string; count: number }[] {
  const rows: { name: string; gender: string; count: number }[] = [];
  for (const line of content.trim().split(/\r?\n/)) {
    const [name, gender, countStr] = line.split(',');
    if (!name || !gender || !countStr) continue;
    const count = parseInt(countStr, 10);
    if (Number.isNaN(count)) continue;
    rows.push({ name, gender, count });
  }
  return rows;
}

/**
 * Popularity records for one year, for names in the pool only. Rank is the
 * position among pool names of the same gender by count (1 = most given),
 * which is how every year already in Convex was ranked.
 */
export function rankYear(
  rows: { name: string; gender: string; count: number }[],
  year: number,
  pool: Set<string>,
): PopularityRecord[] {
  const records: PopularityRecord[] = [];
  for (const gender of ['M', 'F']) {
    const entries = rows
      .filter((r) => r.gender === gender && pool.has(r.name))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    entries.forEach((e, i) => {
      records.push({ name: e.name, gender, year, rank: i + 1, count: e.count });
    });
  }
  return records;
}

/** Years with a yobYYYY.txt file in an extracted SSA names.zip. */
export function availableYears(rawDir: string): number[] {
  return fs
    .readdirSync(rawDir)
    .map((f) => /^yob(\d{4})\.txt$/.exec(f)?.[1])
    .filter((y): y is string => y !== undefined)
    .map(Number)
    .sort((a, b) => a - b);
}

/** Reads LATEST_SSA_YEAR out of convex/nameData.ts. */
export function readLatestYear(repoRoot: string): number {
  const src = fs.readFileSync(path.join(repoRoot, 'convex/nameData.ts'), 'utf-8');
  const m = /export const LATEST_SSA_YEAR = (\d{4});/.exec(src);
  if (!m?.[1]) throw new Error('LATEST_SSA_YEAR not found in convex/nameData.ts');
  return Number(m[1]);
}

export function writeLatestYear(repoRoot: string, year: number): void {
  const file = path.join(repoRoot, 'convex/nameData.ts');
  const src = fs.readFileSync(file, 'utf-8');
  fs.writeFileSync(
    file,
    src.replace(/export const LATEST_SSA_YEAR = \d{4};/, `export const LATEST_SSA_YEAR = ${year};`),
  );
}
