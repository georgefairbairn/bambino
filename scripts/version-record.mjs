#!/usr/bin/env node
/**
 * Records what shipped in a version: a git tag, a GitHub Release and a closed
 * milestone holding the PRs and issues that shipped. Run by the "Store release"
 * and "OTA update" workflows after a successful release (see releases/README.md).
 *
 *   node scripts/version-record.mjs <tag> --sha=<commit> [--prev=<tag>]
 *     [--kind=store|ota] [--notes=<release file>] [--extra=<markdown>]
 *     [--build=<n>] [--date=<yyyy-mm-dd>] [--dry-run]
 *
 * --date marks a backfill: the date the build was made, not the review date.
 *
 * Tags: v<version> for App Store releases (v1.3.2), v<version>-ota.<n> for OTA
 * updates to that store version (v1.3.2-ota.1). Use `--next-ota=<version>` in
 * place of <tag> to get the next free OTA tag for a version.
 *
 * What's in a version = the PRs merged between the previous tag (by version
 * order, OTAs after their store version) and <sha>. PRs that change app code
 * go in the milestone, together with the issues they close. Backend, website
 * and tooling PRs are listed separately, because they ship when merged.
 *
 * Uses `gh api`, so it needs GH_TOKEN (contents, issues and pull-requests write).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const REPO = process.env.GITHUB_REPOSITORY || 'georgefairbairn/bambino';
const APP_PATHS = [
  /^app\//,
  /^components\//,
  /^hooks\//,
  /^contexts\//,
  /^constants\//,
  /^lib\//,
  /^assets\//,
  /^app\.config\.ts$/,
  /^package-lock\.json$/, // dependency changes; package.json alone is usually scripts
  /^plugins\//,
  /^ios\//,
];
const TAG_RE = /^v(\d+)\.(\d+)\.(\d+)(?:-ota\.(\d+))?$/;

const args = process.argv.slice(2);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = args.includes('--dry-run');

// A pasted secret often ends in a newline, which gh rejects as an invalid
// Authorization header.
const ghEnv = { ...process.env };
if (ghEnv.GH_TOKEN) ghEnv.GH_TOKEN = ghEnv.GH_TOKEN.trim();

function gh(path, { method = 'GET', body } = {}) {
  const cmd = ['api', '-X', method, `repos/${REPO}/${path}`];
  if (body) cmd.push('--input', '-');
  const out = execFileSync('gh', cmd, {
    input: body ? JSON.stringify(body) : undefined,
    encoding: 'utf8',
    env: ghEnv,
    maxBuffer: 64 * 1024 * 1024,
  });
  return out ? JSON.parse(out) : null;
}

function ghPages(path) {
  const all = [];
  for (let page = 1; ; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const items = gh(`${path}${sep}per_page=100&page=${page}`);
    all.push(...items);
    if (items.length < 100) return all;
  }
}

function write(path, opts) {
  if (dryRun) {
    console.log(`[dry-run] ${opts.method} ${path} ${JSON.stringify(opts.body ?? {})}`);
    return null;
  }
  return gh(path, opts);
}

const parseTag = (t) => {
  const m = TAG_RE.exec(t);
  return m && m.slice(1, 5).map((n) => Number(n ?? 0));
};
const cmpTags = (a, b) => {
  const [x, y] = [parseTag(a), parseTag(b)];
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};

const tags = ghPages('tags')
  .map((t) => t.name)
  .filter((t) => TAG_RE.test(t))
  .sort(cmpTags);

let tag = args.find((a) => !a.startsWith('--'));
const nextOta = opt('next-ota');
if (nextOta) {
  const n = tags.filter((t) => t.startsWith(`v${nextOta}-ota.`)).length + 1;
  tag = `v${nextOta}-ota.${n}`;
}
if (!tag || !TAG_RE.test(tag)) {
  console.error(`Usage: version-record.mjs <vX.Y.Z[-ota.N]> --sha=<commit> (got "${tag}")`);
  process.exit(1);
}
const sha = opt('sha');
if (!sha) {
  console.error('--sha is required');
  process.exit(1);
}
const kind = opt('kind') || (tag.includes('-ota.') ? 'ota' : 'store');
if (tags.includes(tag)) {
  console.log(`${tag} already exists; nothing to do.`);
  process.exit(0);
}
const prev = opt('prev') ?? tags.filter((t) => cmpTags(t, tag) < 0).pop();
const version = tag.slice(1);
const title = kind === 'ota' ? `${version.replace('-ota.', ' (OTA update ')})` : version;
console.log(`Recording ${tag} (${kind}) at ${sha.slice(0, 7)}, previous: ${prev ?? 'none'}`);

// PRs merged between the previous tag and this commit.
const prs = new Map();
if (prev) {
  const commits = [];
  for (let page = 1; ; page++) {
    const cmp = gh(`compare/${prev}...${sha}?per_page=100&page=${page}`);
    commits.push(...cmp.commits);
    if (cmp.commits.length < 100) break;
  }
  for (const c of commits) {
    for (const pr of gh(`commits/${c.sha}/pulls`)) {
      if (pr.merged_at && pr.base.ref === 'master') prs.set(pr.number, pr);
    }
  }
}

const isApp = (files) => files.some((f) => APP_PATHS.some((re) => re.test(f)));
const closes = (body) =>
  [...(body || '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi)].map((m) =>
    Number(m[1]),
  );

const app = [];
const other = [];
for (const pr of [...prs.values()].sort((a, b) => a.number - b.number)) {
  const files = ghPages(`pulls/${pr.number}/files`).map((f) => f.filename);
  const entry = {
    number: pr.number,
    title: pr.title,
    issues: closes(pr.body),
    milestone: pr.milestone,
  };
  (isApp(files) ? app : other).push(entry);
}
console.log(`${app.length} app PRs, ${other.length} other PRs`);

// Release notes.
const date = opt('date') || new Date().toISOString().slice(0, 10);
const line = (p) =>
  `- ${p.title} (#${p.number}${p.issues.length ? `, closes ${p.issues.map((i) => `#${i}`).join(', ')}` : ''})`;
let body =
  kind === 'ota'
    ? `Over-the-air update to App Store version ${version.split('-')[0]}, published ${date}.\n`
    : `App Store version ${version}${opt('build') ? ` (build ${opt('build')})` : ''}, ${opt('date') ? 'built' : 'submitted for review'} ${date}.\n`;
if (opt('extra')) body += `\n${opt('extra')}\n`;
const notesFile = opt('notes');
if (notesFile && fs.existsSync(notesFile)) {
  body += `\n## Release notes\n\n${fs.readFileSync(notesFile, 'utf8').trim()}\n`;
}
if (!prev) body += kind === 'store' ? `\nFirst App Store release.\n` : '';
else {
  body += `\n## In the app\n\n${app.map(line).join('\n') || '- No app changes'}\n`;
  if (other.length) {
    body += `\n<details><summary>Also merged since ${prev} (backend, website, data, tooling: these ship when merged)</summary>\n\n${other.map(line).join('\n')}\n\n</details>\n`;
  }
  body += `\n**Full diff**: https://github.com/${REPO}/compare/${prev}...${tag}\n`;
}

// Milestone: what shipped in this version, closed once recorded.
let milestone = ghPages('milestones?state=all').find((m) => m.title === title);
if (!milestone) {
  milestone = write('milestones', {
    method: 'POST',
    body: { title, description: `Shipped in ${tag} (${date}).` },
  }) ?? { number: 0 };
}
const items = new Set();
for (const p of app) {
  if (!p.milestone) items.add(p.number);
  p.issues.forEach((i) => items.add(i));
}
for (const n of items) {
  try {
    if (!dryRun) {
      const issue = gh(`issues/${n}`);
      // An item keeps the first version it shipped in; an open (planned) milestone gives way.
      if (
        issue.milestone &&
        issue.milestone.number !== milestone.number &&
        issue.milestone.state === 'closed'
      )
        continue;
    }
    write(`issues/${n}`, { method: 'PATCH', body: { milestone: milestone.number } });
  } catch (e) {
    console.warn(`Couldn't set the milestone on #${n}: ${e.message.split('\n')[0]}`);
  }
}
write(`milestones/${milestone.number}`, { method: 'PATCH', body: { state: 'closed' } });

let release;
try {
  release = write('releases', {
    method: 'POST',
    body: {
      tag_name: tag,
      target_commitish: sha,
      name: title,
      body,
      make_latest: tags.length === 0 || cmpTags(tag, tags[tags.length - 1]) > 0 ? 'true' : 'false',
    },
  });
} catch (e) {
  // GitHub needs the `workflows` permission to tag a commit that no branch or
  // tag points at any more, which the Actions GITHUB_TOKEN can never have.
  if (/403/.test(e.message)) {
    console.error(
      `Can't create ${tag} at ${sha.slice(0, 7)}: tagging a commit that master has moved past needs a token with Workflows write. Add a RELEASE_TOKEN secret (see releases/README.md).`,
    );
  }
  throw e;
}
if (dryRun) console.log(`\n${body}`);
else console.log(`Released ${release.html_url}`);
