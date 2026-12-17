/**
 * Writes website/data/also-liked.json (the "People who like X also like"
 * box on name pages) from a swipe study run.
 *
 * Usage: node scripts/website-also-liked.mjs <study.json>
 * where study.json is the JSON between SWIPE_STUDY_BEGIN/END in the
 * swipe-study.yml job log (insights:swipeStudy). It holds aggregates only.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [file] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node scripts/website-also-liked.mjs <study.json>');
  process.exit(1);
}
const study = JSON.parse(readFileSync(file, 'utf8'));
if (!study.alsoLiked) throw new Error('No alsoLiked in this study run');
const out = { generatedAt: study.generatedAt, names: study.alsoLiked };
writeFileSync(
  new URL('../website/data/also-liked.json', import.meta.url),
  JSON.stringify(out, null, 2) + '\n',
);
console.log(`Wrote ${Object.keys(out.names).length} names`);
