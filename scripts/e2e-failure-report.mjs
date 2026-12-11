// Prints what a failed EAS Maestro run did, straight into the CI log, so a
// failure can be read without opening the Expo dashboard. Reads the JSON that
// `eas workflow:run --json` wrote, downloads the "Maestro Test Results"
// artifact and summarises each flow's commands and the tail of maestro.log.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const run = JSON.parse(readFileSync(process.argv[2] ?? 'run.json', 'utf8'));

function findArtifacts(node, out = []) {
  if (Array.isArray(node)) node.forEach((n) => findArtifacts(n, out));
  else if (node && typeof node === 'object') {
    if (typeof node.name === 'string' && typeof node.downloadUrl === 'string') out.push(node);
    Object.values(node).forEach((v) => findArtifacts(v, out));
  }
  return out;
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const results = findArtifacts(run).find((a) => a.name === 'Maestro Test Results');
if (!results) {
  console.log('No Maestro Test Results artifact in the run output.');
  process.exit(0);
}

mkdirSync('maestro-results', { recursive: true });
execFileSync('curl', ['-sSL', results.downloadUrl, '-o', 'maestro-results.tgz']);
execFileSync('tar', [
  '-xzf',
  'maestro-results.tgz',
  '-C',
  'maestro-results',
  '--exclude=*.logarchive*',
]);
const files = walk('maestro-results');

for (const file of files.filter((f) => /commands-.*\.json$/.test(f))) {
  console.log(`\n=== ${file}`);
  const commands = JSON.parse(readFileSync(file, 'utf8'));
  for (const entry of commands) {
    const name = Object.keys(entry.command ?? {})[0] ?? '?';
    const detail = JSON.stringify(entry.command?.[name] ?? {}).slice(0, 160);
    const status = entry.metadata?.status ?? '?';
    const error = entry.metadata?.error?.message ?? '';
    console.log(`${status.padEnd(10)} ${name} ${detail}${error ? `\n           -> ${error}` : ''}`);
  }
}

for (const file of files.filter((f) => f.endsWith('maestro.log'))) {
  console.log(`\n=== tail of ${file}`);
  console.log(readFileSync(file, 'utf8').split('\n').slice(-120).join('\n'));
}
