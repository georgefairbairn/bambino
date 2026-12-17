/**
 * Loads data/name-additions/*.json (new names with origin, meaning and
 * phonetic) into Convex, then refreshes what hangs off the name pool: derived
 * categories, origin counts for Filters, and category counts. Names already in
 * Convex are skipped, so re-running is safe.
 *
 *   npx tsx scripts/import-name-additions.ts          # deployment from CONVEX_DEPLOY_KEY or .env.local
 *   npx tsx scripts/import-name-additions.ts --prod   # production via the CLI's --prod flag
 *
 * Run on PRs by convex-staging.yml (dev) and on merge by name-additions-import.yml (prod).
 */
import { execFileSync, execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const repoRoot = path.join(__dirname, '..');
const prod = process.argv.includes('--prod');
const BATCH_SIZE = 50;

interface Addition {
  name: string;
  gender: 'male' | 'female' | 'neutral';
  origin: string;
  meaning: string;
  phonetic: string;
  displayName?: string;
}

const dir = path.join(repoRoot, 'data/name-additions');
const files = fs.existsSync(dir)
  ? fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort()
  : [];
const entries: Addition[] = files.flatMap((f) =>
  JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')),
);
console.log(
  `${entries.length} names in ${files.join(', ') || 'no files'}; target ${prod ? 'PRODUCTION' : 'dev'}.`,
);

let inserted = 0;
for (let i = 0; i < entries.length; i += BATCH_SIZE) {
  const args = ['convex', 'run', ...(prod ? ['--prod'] : []), 'names:insertNames'];
  args.push(JSON.stringify({ entries: entries.slice(i, i + BATCH_SIZE) }));
  const r = JSON.parse(execFileSync('npx', args, { encoding: 'utf-8', cwd: repoRoot }).trim());
  inserted += r.inserted;
  console.log(`  Batch ${i / BATCH_SIZE + 1}: inserted ${r.inserted}, already there ${r.existed}`);
}
console.log(`Inserted ${inserted} new names.`);

// Always refresh, even when nothing new was inserted: an earlier run may have
// inserted the names and stopped before these steps. All are idempotent.
if (entries.length > 0) {
  const flag = prod ? ' --prod' : '';
  for (const [label, script] of [
    ['Derived categories', 'compute-categories.ts'],
    ['Origin counts', 'populate-origin-stats.ts'],
    ['Category counts', 'rebuild-category-stats.ts'],
  ]) {
    console.log(`\n=== ${label}`);
    execSync(`npx tsx scripts/${script}${flag}`, { stdio: 'inherit', cwd: repoRoot });
  }
}
