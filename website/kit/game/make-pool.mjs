#!/usr/bin/env node
/**
 * Writes website/data/game-pool-v1.json, the names the "Do we agree?" game
 * (/do-we-agree/) deals from. Game links carry positions in this list, so a
 * published pool must never change: to change the names, write pool-v2 and
 * bump POOL_VERSION in src/do-we-agree.js (old links keep using v1).
 *
 * Picks names that have a page on the site and are popular now (US top 400,
 * UK top 100 or Australia top 50). Leaves out Arabic names and a few names
 * George ruled out for marketing.
 *
 * Usage: node website/kit/game/make-pool.mjs
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(SITE, 'data', 'game-pool-v1.json');
if (existsSync(OUT) && !process.argv.includes('--force')) {
  console.error(`${OUT} exists. Published pools never change; write a new version instead.`);
  process.exit(1);
}

const SKIP = new Set(['wren', 'vicente']);
const { names } = JSON.parse(readFileSync(join(SITE, 'data', 'names.json'), 'utf8'));
const latest = (s) => s?.rank.at(-1) ?? null;
const firstSentence = (text) => text.split(/(?<=[.!?])\s/)[0];

const pool = [];
for (const [slug, n] of Object.entries(names).sort(([a], [b]) => a.localeCompare(b))) {
  if (n.origin === 'Arabic' || SKIP.has(slug)) continue;
  const us = latest(n.us);
  const uk = latest(n.uk);
  const au = latest(n.au);
  if (!((us && us <= 400) || (uk && uk <= 100) || (au && au <= 50))) continue;
  const meaning = firstSentence(n.meaning ?? '');
  // [slug, name, deck ('F' or 'M', from the SSA series it ranks in), origin, meaning, US rank, UK rank]
  pool.push([
    slug,
    n.name,
    n.series ?? n.gender,
    n.origin,
    meaning.length <= 220 ? meaning : '',
    us,
    uk,
  ]);
}
writeFileSync(OUT, `${JSON.stringify(pool)}\n`);
console.log(`Wrote ${pool.length} names to ${OUT}`);
