/**
 * Loads data/ssa/names-added.json and data/ssa/popularity-*.json into Convex
 * and refreshes everything that hangs off the newest year: currentRank and popularity tiers, derived
 * categories (Trending, Classic, ...), the Filters and origin counts, and the
 * category mask copied onto selections. Every step is idempotent, so re-running is safe.
 *
 *   npx tsx scripts/import-ssa-data.ts          # deployment from CONVEX_DEPLOY_KEY or .env.local
 *   npx tsx scripts/import-ssa-data.ts --prod   # production via the CLI's --prod flag
 *
 * Deploy the backend first so LATEST_SSA_YEAR and the category rules match the
 * data (the GitHub workflow does).
 */
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { readLatestYear } from './lib/ssa';

const repoRoot = path.join(__dirname, '..');
const prod = process.argv.includes('--prod') ? ' --prod' : '';

function step(label: string, cmd: string) {
  console.log(`\n=== ${label}\n$ ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: repoRoot });
}

const latest = readLatestYear(repoRoot);
const dir = path.join(repoRoot, 'data/ssa');
const files = fs.existsSync(dir)
  ? fs
      .readdirSync(dir)
      .filter((f) => /^popularity-.+\.json$/.test(f))
      .sort()
  : [];

console.log(`LATEST_SSA_YEAR = ${latest}; year files: ${files.join(', ') || 'none'}`);
if (!files.includes(`popularity-${latest}.json`) && latest > 2023) {
  console.error(`data/ssa/popularity-${latest}.json is missing; refusing to point ranks at it.`);
  process.exit(1);
}

const addedPath = path.join(dir, 'names-added.json');
if (fs.existsSync(addedPath)) {
  // seedNames skips names that already exist, so this is safe to repeat.
  const added = fs.readFileSync(addedPath, 'utf-8');
  const tmp = path.join(os.tmpdir(), 'bambino-names-added.json');
  fs.writeFileSync(tmp, JSON.stringify({ names: JSON.parse(added) }));
  step('Add new names', `npx convex run${prod} names:seedNames "$(cat ${tmp})"`);
}

for (const f of files) {
  step(`Seed ${f}`, `npx tsx scripts/seed-popularity.ts --file=data/ssa/${f}${prod}`);
}
step('Current rank + tier', `npx tsx scripts/update-ranks.ts --year=${latest}${prod}`);
step('Derived categories', `npx tsx scripts/compute-categories.ts${prod}`);
step('Filter counts', `npx tsx scripts/rebuild-category-stats.ts${prod}`);
step('Origin counts', `npx tsx scripts/populate-origin-stats.ts${prod}`);
step('Selection category masks', `npx tsx scripts/backfill-selection-category-mask.ts${prod}`);
console.log(`\nSSA data through ${latest} imported.`);
