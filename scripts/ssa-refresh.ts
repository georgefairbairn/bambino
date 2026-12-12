/**
 * Adds any SSA national baby-name years newer than LATEST_SSA_YEAR.
 *
 *   npx tsx scripts/ssa-refresh.ts --raw=<dir with yobYYYY.txt> [--summary=out.md]
 *
 * For each new year it writes data/ssa/popularity-<year>.json (ranked the same
 * way as the 1880-2023 data) and bumps LATEST_SSA_YEAR in convex/nameData.ts.
 * Run on an unzipped names.zip (ssa.gov blocks automated downloads, so a person
 * fetches it); does nothing when SSA has no new year. Seeding Convex is a
 * separate step (scripts/import-ssa-data.ts).
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  availableYears,
  loadNamePool,
  parseYearFile,
  rankYear,
  readLatestYear,
  writeLatestYear,
} from './lib/ssa';

const repoRoot = path.join(__dirname, '..');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];

const rawDir = arg('raw');
if (!rawDir) {
  console.error('Usage: ssa-refresh.ts --raw=<dir> [--summary=out.md]');
  process.exit(1);
}

const latest = readLatestYear(repoRoot);
const years = availableYears(rawDir);
if (years.length === 0) {
  console.error(`No yobYYYY.txt files in ${rawDir}; the SSA download looks wrong.`);
  process.exit(1);
}
const newest = years[years.length - 1]!;
const newYears = years.filter((y) => y > latest);
console.log(`Convex has SSA data through ${latest}; SSA has ${years[0]}-${newest}.`);

const setOutput = (k: string, v: string) => {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`);
};
setOutput('ssa_latest', String(newest));

if (newYears.length === 0) {
  console.log('Nothing new.');
  setOutput('new_years', '');
  process.exit(0);
}

const pool = loadNamePool(repoRoot);
const outDir = path.join(repoRoot, 'data/ssa');
fs.mkdirSync(outDir, { recursive: true });

const summary: string[] = [];
let lastRows: ReturnType<typeof parseYearFile> = [];
for (const year of newYears) {
  const rows = parseYearFile(fs.readFileSync(path.join(rawDir, `yob${year}.txt`), 'utf-8'));
  const records = rankYear(rows, year, pool);
  // One record per line keeps diffs readable.
  fs.writeFileSync(
    path.join(outDir, `popularity-${year}.json`),
    '[\n' + records.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n',
  );
  const births = rows.reduce((n, r) => n + r.count, 0);
  const top = (g: string) =>
    records
      .filter((r) => r.gender === g)
      .slice(0, 5)
      .map((r) => r.name)
      .join(', ');
  summary.push(
    `- **${year}**: ${rows.length.toLocaleString()} SSA names (${births.toLocaleString()} births), ` +
      `${records.length.toLocaleString()} match Bambino names. Top girls: ${top('F')}. Top boys: ${top('M')}.`,
  );
  console.log(summary[summary.length - 1]);
  lastRows = rows;
}

writeLatestYear(repoRoot, newYears[newYears.length - 1]!);

// Names in the newest year's SSA top 1000 that Bambino doesn't have yet.
// Adding them needs the extract + enrich step, so it's reported, not done.
const missing: string[] = [];
for (const g of ['F', 'M']) {
  const top1000 = lastRows
    .filter((r) => r.gender === g)
    .sort((a, b) => b.count - a.count)
    .slice(0, 1000);
  const gone = top1000.filter((r) => !pool.has(r.name));
  missing.push(
    `- ${g === 'F' ? 'Girls' : 'Boys'}: ${gone.length} of the top 1000 are missing` +
      (gone.length
        ? ` (most given first: ${gone
            .slice(0, 25)
            .map((r) => r.name)
            .join(', ')})`
        : ''),
  );
}

const md = [
  `SSA has published national baby-name data through **${newest}**. Bambino had it through ${latest}.`,
  '',
  ...summary,
  '',
  `**New names not in Bambino yet (${newYears[newYears.length - 1]} top 1000):**`,
  ...missing,
].join('\n');
console.log('\n' + md);
const summaryPath = arg('summary');
if (summaryPath) fs.writeFileSync(summaryPath, md + '\n');
setOutput('new_years', newYears.join(','));
