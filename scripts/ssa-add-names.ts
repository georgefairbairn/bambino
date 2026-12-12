/**
 * Adds names that are new to Bambino (usually ones that entered SSA's top
 * 1000, as listed by ssa-refresh.ts) together with their full popularity
 * history.
 *
 *   npx tsx scripts/ssa-add-names.ts --raw=<dir with yobYYYY.txt>
 *
 * Reads data/ssa/names-added.json (name, gender, origin, meaning, phonetic,
 * written by hand or with enrich-names), appends any of them missing from
 * data/names.json, and writes data/ssa/popularity-added-names.json. Each row's
 * rank is slotted into the ranks already stored for that year (1 + names of
 * the same sex given more often), so existing names keep their ranks.
 * scripts/import-ssa-data.ts loads both files into Convex.
 */
import * as fs from 'fs';
import * as path from 'path';
import { availableYears, parseYearFile, type PopularityRecord } from './lib/ssa';

const repoRoot = path.join(__dirname, '..');
const rawDir = process.argv.find((a) => a.startsWith('--raw='))?.split('=')[1];
if (!rawDir) {
  console.error('Usage: ssa-add-names.ts --raw=<dir>');
  process.exit(1);
}

interface NameEntry {
  name: string;
  gender: string;
  origin: string;
  meaning: string;
  phonetic: string;
}
const readJson = <T>(p: string): T => JSON.parse(fs.readFileSync(path.join(repoRoot, p), 'utf-8'));

const added = readJson<NameEntry[]>('data/ssa/names-added.json');
const addedSet = new Set(added.map((n) => n.name));

// Keep data/names.json the full list, so later years rank within it.
const names = readJson<NameEntry[]>('data/names.json');
const known = new Set(names.map((n) => n.name));
const toAppend = added.filter((n) => !known.has(n.name));
if (toAppend.length) {
  fs.writeFileSync(
    path.join(repoRoot, 'data/names.json'),
    JSON.stringify([...names, ...toAppend], null, 2) + '\n',
  );
}
console.log(`names.json: appended ${toAppend.length} of ${added.length} names.`);

// Counts already ranked per year+sex, from every stored popularity file.
const stored: PopularityRecord[] = [
  ...readJson<PopularityRecord[]>('data/popularity.json'),
  ...readJson<PopularityRecord[]>('data/popularity-new.json'),
  ...fs
    .readdirSync(path.join(repoRoot, 'data/ssa'))
    .filter((f) => /^popularity-\d{4}\.json$/.test(f))
    .flatMap((f) => readJson<PopularityRecord[]>(`data/ssa/${f}`)),
].filter((r) => !addedSet.has(r.name));
const countsByKey = new Map<string, number[]>();
for (const r of stored) {
  const k = `${r.year}|${r.gender}`;
  let arr = countsByKey.get(k);
  if (!arr) countsByKey.set(k, (arr = []));
  arr.push(r.count);
}

const out: PopularityRecord[] = [];
for (const year of availableYears(rawDir)) {
  const rows = parseYearFile(fs.readFileSync(path.join(rawDir, `yob${year}.txt`), 'utf-8'));
  for (const r of rows) {
    if (!addedSet.has(r.name)) continue;
    const counts = countsByKey.get(`${year}|${r.gender}`) ?? [];
    const rank = 1 + counts.filter((c) => c > r.count).length;
    out.push({ name: r.name, gender: r.gender, year, rank, count: r.count });
  }
}
out.sort(
  (a, b) => a.name.localeCompare(b.name) || a.gender.localeCompare(b.gender) || a.year - b.year,
);
fs.writeFileSync(
  path.join(repoRoot, 'data/ssa/popularity-added-names.json'),
  '[\n' + out.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n',
);
for (const n of added) {
  const latest = out.filter((r) => r.name === n.name).at(-1);
  console.log(
    `${n.name}: ${out.filter((r) => r.name === n.name).length} rows, latest ${latest?.year} rank ${latest?.rank}`,
  );
}
