/**
 * Loads Australian, UK and Canadian popularity (data/au/popularity.json,
 * data/uk/popularity.json, data/ca/popularity.json) into Convex's countryPopularity table, then rebuilds
 * nameCountryRanks, which orders the swipe deck and gives the rank on cards for
 * users who picked that country (#449). Rows the file no longer has are marked
 * retired, never deleted (#929). Upserts and rebuilds are idempotent, so
 * re-running only writes what changed.
 *
 *   npx tsx scripts/import-country-data.ts          # deployment from CONVEX_DEPLOY_KEY or .env.local
 *   npx tsx scripts/import-country-data.ts --prod   # production via the CLI's --prod flag
 *
 * Run on PRs by convex-staging.yml (dev) and on merge by country-data-import.yml (prod).
 * Deploy the backend first so the countries:* functions exist.
 */
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const repoRoot = path.join(__dirname, '..');
const prod = process.argv.includes('--prod');
const BATCH_SIZE = 1500;
const RETIRE_BATCH_NAMES = 6000;
const MAX_RETRIES = 4;

const SOURCES = [
  { country: 'au', file: 'data/au/popularity.json' },
  { country: 'gb', file: 'data/uk/popularity.json' },
  { country: 'ca', file: 'data/ca/popularity.json' },
  { country: 'ie', file: 'data/ie/popularity.json' },
] as const;

interface PopRecord {
  name: string;
  gender: string;
  year: number;
  rank: number;
  count: number;
}

function run(fn: string, args: unknown): any {
  const cmd = ['convex', 'run', ...(prod ? ['--prod'] : []), fn, JSON.stringify(args)];
  for (let attempt = 1; ; attempt++) {
    try {
      return JSON.parse(
        execFileSync('npx', cmd, { encoding: 'utf-8', cwd: repoRoot, maxBuffer: 1 << 24 }).trim(),
      );
    } catch (err) {
      if (attempt >= MAX_RETRIES) throw err;
      console.log(`  ${fn} failed (attempt ${attempt}), retrying...`);
      // Dev is shared: another branch may have deployed validators that don't
      // know this country while the import ran. Put this branch's back first.
      if (
        !prod &&
        String((err as { stderr?: unknown }).stderr ?? err).includes('ArgumentValidationError')
      ) {
        console.log('  Dev has other functions deployed; redeploying this branch.');
        // In CI, take the dev lease first (#403, #768) so the redeploy can't
        // pull the backend out from under another job's E2E flows.
        if (process.env.GITHUB_ACTIONS) {
          execFileSync('scripts/e2e-convex-dev.sh', ['ensure'], {
            stdio: 'inherit',
            cwd: repoRoot,
          });
        } else {
          execFileSync('npx', ['convex', 'deploy'], { stdio: 'inherit', cwd: repoRoot });
        }
      }
      execFileSync('sleep', [String(2 ** attempt)]);
    }
  }
}

// Optional country codes (e.g. `ie gb`) limit the run to those countries.
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));

console.log(`Target: ${prod ? 'PRODUCTION' : 'dev'}`);
for (const { country, file } of SOURCES) {
  if (only.length > 0 && !only.includes(country)) continue;
  const full = path.join(repoRoot, file);
  if (!fs.existsSync(full)) {
    console.log(`${file} not found; skipping ${country}.`);
    continue;
  }
  const records: PopRecord[] = JSON.parse(fs.readFileSync(full, 'utf-8')).map((r: PopRecord) => ({
    name: r.name,
    gender: r.gender,
    year: r.year,
    rank: r.rank,
    count: r.count,
  }));
  const latestYear = records.reduce((y, r) => Math.max(y, r.year), 0);
  console.log(
    `\n=== ${country}: ${records.length} records from ${file}, newest year ${latestYear}`,
  );

  const totals = { inserted: 0, updated: 0, unchanged: 0 };
  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    const r = run('countries:upsertCountryPopularity', {
      country,
      records: records.slice(i, i + BATCH_SIZE),
    });
    totals.inserted += r.inserted;
    totals.updated += r.updated;
    totals.unchanged += r.unchanged;
  }
  console.log(
    `  Records: ${totals.inserted} inserted, ${totals.updated} updated, ${totals.unchanged} unchanged`,
  );

  // Retire rows an earlier import loaded that this file no longer has, a few
  // years per call to stay inside Convex's read limit and the shell's argument size.
  const byYear = new Map<string, { year: number; gender: string; names: string[] }>();
  for (const { name, gender, year } of records) {
    const key = `${year}|${gender}`;
    if (!byYear.has(key)) byYear.set(key, { year, gender, names: [] });
    byYear.get(key)!.names.push(name);
  }
  const lists = [...byYear.values()];
  let retired = 0;
  while (lists.length > 0) {
    const batch = [lists.shift()!];
    let size = batch[0]!.names.length;
    while (lists.length > 0 && size + lists[0]!.names.length <= RETIRE_BATCH_NAMES) {
      size += lists[0]!.names.length;
      batch.push(lists.shift()!);
    }
    retired += run('countries:retireMissingCountryPopularity', { country, lists: batch }).retired;
  }
  console.log(`  Retired: ${retired} rows no longer in the file`);

  let cursor: string | null = null;
  let ranked = 0;
  let changed = 0;
  for (;;) {
    const page: any = run('countries:rebuildCountryRanks', { country, latestYear, cursor });
    ranked += page.ranked;
    changed += page.changed;
    if (page.isDone) break;
    cursor = page.continueCursor;
  }
  console.log(`  Ranks: ${ranked} names ranked in ${country}, ${changed} rows changed`);
}
console.log('\nCountry data imported.');
