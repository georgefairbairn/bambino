import { execFileSync, execSync } from 'child_process';
import { readFileSync, writeFileSync, unlinkSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

/**
 * Apply a batch of name-data corrections (origin and/or meaning) produced by
 * the data audit. Calls names:applyNameCorrections in batches, which atomically
 * updates the names row, nameOriginStats, and referencing selections for any
 * origin change (see convex/names.ts).
 *
 * The corrections file is a JSON array of:
 *   { "name": string, "origin"?: string, "meaning"?: string, "displayName"?: string, "gender"?: string }
 * Each entry must include at least one of `origin`, `meaning`, `displayName`
 * (the accented spelling shown in the app, #697; it must fold back to `name`),
 * or `gender` ("male", "female" or "neutral", #864). Gender goes through
 * nameGender:applyGenderCorrections, which also moves the ranks, categories,
 * filter counts and swipes that copy it.
 *
 * Usage:
 *   npm run apply:name-corrections -- <correctionsFile.json>
 *   npm run apply:name-corrections -- --prod <correctionsFile.json>
 */
const BATCH_SIZE = 100;
// Each gender correction reads the name's whole popularity history.
const GENDER_BATCH_SIZE = 10;
const GENDERS = ['male', 'female', 'neutral'];

interface Correction {
  name: string;
  origin?: string;
  meaning?: string;
  displayName?: string;
  gender?: string;
}

function convexRun(fn: string, args: unknown, prod: boolean) {
  const out = execFileSync(
    'npx',
    ['convex', 'run', ...(prod ? ['--prod'] : []), fn, JSON.stringify(args)],
    { encoding: 'utf-8', cwd: process.cwd() },
  );
  return JSON.parse(out.trim());
}

/** Newest year in each country's data file, which its ranks are built from. */
function countryYears() {
  const newest = (file: string) =>
    (JSON.parse(readFileSync(file, 'utf-8')) as { year: number }[]).reduce(
      (y, r) => Math.max(y, r.year),
      0,
    );
  return {
    au: newest('data/au/popularity.json'),
    gb: newest('data/uk/popularity.json'),
    ca: newest('data/ca/popularity.json'),
    ie: newest('data/ie/popularity.json'),
  };
}

function applyGenders(entries: { name: string; gender: string }[], prod: boolean) {
  const years = countryYears();
  const totals = { applied: 0, noop: 0, selectionsUpdated: 0 };
  const notFound: string[] = [];
  for (let i = 0; i < entries.length; i += GENDER_BATCH_SIZE) {
    const r = convexRun(
      'nameGender:applyGenderCorrections',
      { corrections: entries.slice(i, i + GENDER_BATCH_SIZE), countryYears: years },
      prod,
    );
    totals.applied += r.applied;
    totals.noop += r.noop;
    totals.selectionsUpdated += r.selectionsUpdated;
    notFound.push(...r.notFound);
  }
  console.log(
    `Genders: applied ${totals.applied}, noop ${totals.noop}, notFound ${notFound.length}, ` +
      `swipes updated ${totals.selectionsUpdated}`,
  );
  if (notFound.length > 0) console.log(`Not found: ${notFound.join(', ')}`);
}

async function main() {
  const argv = process.argv.slice(2);
  const prod = argv.includes('--prod');
  const positional = argv.filter((a) => a !== '--prod');
  const file = positional[0];

  if (!file) {
    console.error('Usage: npm run apply:name-corrections -- [--prod] <correctionsFile.json>');
    process.exit(1);
  }

  const raw: unknown = JSON.parse(readFileSync(file, 'utf-8'));
  if (!Array.isArray(raw)) {
    console.error('Corrections file must be a JSON array.');
    process.exit(1);
  }

  const corrections: Correction[] = [];
  const genders: { name: string; gender: string }[] = [];
  for (const entry of raw as Correction[]) {
    if (!entry || typeof entry.name !== 'string') {
      console.error(`Skipping invalid entry (no name): ${JSON.stringify(entry)}`);
      continue;
    }
    if (entry.gender !== undefined) {
      if (!GENDERS.includes(entry.gender)) {
        console.error(`${entry.name}: gender must be one of ${GENDERS.join(', ')}`);
        process.exit(1);
      }
      genders.push({ name: entry.name, gender: entry.gender });
    }
    const c: Correction = { name: entry.name };
    if (typeof entry.origin === 'string' && entry.origin.length > 0) c.origin = entry.origin;
    if (typeof entry.meaning === 'string' && entry.meaning.length > 0) c.meaning = entry.meaning;
    if (typeof entry.displayName === 'string' && entry.displayName.length > 0)
      c.displayName = entry.displayName;
    if (c.origin === undefined && c.meaning === undefined && c.displayName === undefined) {
      if (entry.gender !== undefined) continue;
      console.error(`Skipping ${entry.name}: no origin, meaning, displayName or gender provided`);
      continue;
    }
    corrections.push(c);
  }

  if (genders.length > 0) applyGenders(genders, prod);
  if (corrections.length === 0) return;

  const convexFlag = prod ? '--prod ' : '';
  console.log(`Applying ${corrections.length} corrections to ${prod ? 'PRODUCTION' : 'dev'}...`);

  const totals = {
    applied: 0,
    noop: 0,
    notFound: 0,
    meaningChanges: 0,
    originChanges: 0,
    displayNameChanges: 0,
    badDisplayName: 0,
  };
  const notFoundNames: string[] = [];

  for (let i = 0; i < corrections.length; i += BATCH_SIZE) {
    const batch = corrections.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(corrections.length / BATCH_SIZE);
    const tmpFile = join(tmpdir(), `bambino-corrections-${batchNum}.json`);

    try {
      writeFileSync(tmpFile, JSON.stringify({ corrections: batch }));
      const output = execSync(
        `npx convex run ${convexFlag}names:applyNameCorrections "$(cat ${tmpFile})"`,
        { encoding: 'utf-8', cwd: process.cwd() },
      );
      const parsed = JSON.parse(output.trim());
      const s = parsed.summary;
      totals.applied += s.applied;
      totals.noop += s.noop;
      totals.notFound += s.notFound;
      totals.meaningChanges += s.meaningChanges;
      totals.originChanges += s.originChanges;
      totals.displayNameChanges += s.displayNameChanges ?? 0;
      totals.badDisplayName += s.badDisplayName ?? 0;
      for (const r of parsed.results as { name: string; status: string }[]) {
        if (r.status === 'not_found') notFoundNames.push(r.name);
      }
      console.log(
        `  Batch ${batchNum}/${totalBatches}: applied ${s.applied}, noop ${s.noop}, ` +
          `notFound ${s.notFound} (origins ${s.originChanges}, meanings ${s.meaningChanges})`,
      );
    } catch (error) {
      console.error(`Error on batch ${batchNum}:`, error);
      process.exit(1);
    } finally {
      try {
        unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    }
  }

  console.log('\nDone.');
  console.log(
    `Applied ${totals.applied} (origins ${totals.originChanges}, meanings ${totals.meaningChanges}), ` +
      `noop ${totals.noop}, notFound ${totals.notFound}`,
  );
  console.log(`Spellings set ${totals.displayNameChanges}, rejected ${totals.badDisplayName}`);
  if (notFoundNames.length > 0) {
    console.log(`Not found: ${notFoundNames.join(', ')}`);
  }
  if (totals.badDisplayName > 0) {
    console.error('Some displayName values do not fold back to their name.');
    process.exit(1);
  }
}

main();
