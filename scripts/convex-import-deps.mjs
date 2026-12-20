#!/usr/bin/env node
/**
 * Lists the convex/ files that the given data-import scripts depend on and
 * that differ between <ref> and HEAD (#768). Convex staging uses it to decide
 * whether its data imports need this branch's backend pinned on the shared
 * dev deployment (the dev lease), or can run on whatever backend dev runs.
 *
 *   node scripts/convex-import-deps.mjs <ref> <script.ts>...
 *
 * A script's dependencies are the convex modules it calls with `npx convex
 * run module:fn` (found as `module:fn` in its source), the scripts it runs in
 * turn (`scripts/<x>.ts`), every convex/ file those modules import, and
 * convex/schema.ts. Prints one changed file per line; prints nothing when the
 * imports would run the same functions on <ref>'s backend.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [ref, ...scripts] = process.argv.slice(2);
if (!ref || scripts.length === 0) {
  console.error('usage: convex-import-deps.mjs <ref> <script.ts>...');
  process.exit(2);
}

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

const deps = new Set();
const seenScripts = new Set();
const queue = ['convex/schema.ts'];

function addScript(p) {
  if (seenScripts.has(p) || !exists(p)) return;
  seenScripts.add(p);
  const src = read(p);
  for (const m of src.matchAll(/\b([a-z][A-Za-z0-9]*):[a-z][A-Za-z0-9]*\b/g)) {
    if (exists(`convex/${m[1]}.ts`)) queue.push(`convex/${m[1]}.ts`);
  }
  for (const m of src.matchAll(/scripts\/([A-Za-z0-9_-]+\.ts)/g)) addScript(`scripts/${m[1]}`);
  // Scripts that run others by a name in a list, e.g. ['Label', 'x.ts'].
  for (const m of src.matchAll(/'([A-Za-z0-9_-]+\.ts)'/g)) addScript(`scripts/${m[1]}`);
  // Relative imports of other scripts (./lib/ssa).
  for (const m of src.matchAll(/from '\.\/([A-Za-z0-9_/.-]+)'/g)) {
    const p = `scripts/${m[1].replace(/\.ts$/, '')}.ts`;
    addScript(p);
  }
}

for (const s of scripts) addScript(s);

while (queue.length) {
  const f = queue.pop();
  if (deps.has(f)) continue;
  deps.add(f);
  for (const m of read(f).matchAll(/from '\.\/([A-Za-z0-9_/.-]+)'/g)) {
    const p = path.posix.normalize(`convex/${m[1].replace(/\.ts$/, '')}.ts`);
    if (!p.startsWith('convex/_generated') && exists(p)) queue.push(p);
  }
}

if (process.env.DEPS_DEBUG) console.error([...seenScripts, ...deps].join('\n'));
const changed = execFileSync('git', ['diff', '--name-only', ref, 'HEAD', '--', ...deps], {
  cwd: root,
  encoding: 'utf8',
}).trim();
if (changed) console.log(changed);
