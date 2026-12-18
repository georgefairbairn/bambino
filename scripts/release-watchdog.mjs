#!/usr/bin/env node
/**
 * Release watchdog (#372). Run every few hours by .github/workflows/release-watchdog.yml.
 *
 * For 72 hours after a release it checks:
 * - OTA update (EAS Update, production branch): failed launches from EAS
 *   Insights, and new Sentry issues tagged with the update's id.
 * - Store release (App Store phased release): crash-free sessions and new
 *   Sentry issues on the release.
 *
 * OTA updates publish to 100% (George, 2026-12-18: no staged rollouts until
 * usage grows). Any clean rollout still below 100% is finished on the next run;
 * set STAGED_OTA to widen 10% -> 50% (24h) -> 100% (48h) instead. If a release breaks a threshold, the watchdog acts on its own. A bad OTA
 * update gets its rollout reverted, or everyone rolls back to the embedded JS
 * if the rollout already finished. A bad store release gets its phased release
 * paused. Either way it opens a dept:ops issue. With DRY_RUN=1 it only reports.
 *
 * Bambino's traffic is small, so every rate also needs a minimum sample before
 * it counts, and a "new error" has to reach at least 2 users. One person's
 * crash shouldn't pull a release.
 */
import { execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';

const WINDOW_HOURS = 72;
const CRASH_FREE_MIN = 0.995; // crash-free sessions
const MIN_SESSIONS = 100; // before the crash-free rate counts
const NEW_ERROR_USER_SHARE = 0.01; // a new issue hitting 1% of users
const NEW_ERROR_MIN_USERS = 2;
const FAILED_LAUNCH_MAX_PERCENT = 5; // EAS: update failed to launch
// false: finish any clean rollout to 100% at once. true: 50% at 24h, 100% at 48h.
const STAGED_OTA = false;
const MIN_INSTALLS = 20;

const SENTRY_API = 'https://us.sentry.io/api/0';
const SENTRY_ORG = 'george-k5';
const SENTRY_PROJECT = 'bambino';
const ASC_APP_ID = '6773164657';

const env = process.env;
const DRY_RUN = env.DRY_RUN === '1';
const findings = [];
const actions = [];

function log(msg) {
  console.log(msg);
}

// update:view has no --non-interactive flag and fails if given one (#665).
const NO_NON_INTERACTIVE = new Set(['update:view']);

function eas(args) {
  const flags = NO_NON_INTERACTIVE.has(args[0]) ? ['--json'] : ['--json', '--non-interactive'];
  return execFileSync('eas', [...args, ...flags], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

function hoursSince(iso) {
  return (Date.now() - Date.parse(iso)) / 3_600_000;
}

async function sentry(path, params) {
  const url = new URL(SENTRY_API + path);
  for (const [k, v] of params) url.searchParams.append(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${env.SENTRY_AUTH_TOKEN}` } });
  if (!res.ok) throw new Error(`Sentry ${path} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

/** New Sentry issues matching `query`, first seen in the window, with their user counts. */
async function newIssues(query) {
  const issues = await sentry(`/projects/${SENTRY_ORG}/${SENTRY_PROJECT}/issues/`, [
    // Only production: E2E simulator builds share the release name (#439).
    ['query', `${query} environment:production firstSeen:-${WINDOW_HOURS}h`],
    ['environment', 'production'],
    ['statsPeriod', '14d'],
    ['limit', '25'],
  ]);
  return issues.map((i) => ({
    id: i.shortId,
    title: i.title,
    users: i.userCount,
    link: i.permalink,
  }));
}

function tooManyUsers(issue, totalUsers) {
  const bar = Math.max(NEW_ERROR_MIN_USERS, Math.ceil(totalUsers * NEW_ERROR_USER_SHARE));
  return issue.users >= bar;
}

// ---------- OTA update ----------

async function checkOta() {
  let page;
  try {
    page = JSON.parse(eas(['update:list', '--branch', 'production', '--limit', '5']));
  } catch (err) {
    // A project with no production branch yet has nothing to watch; any other
    // failure (auth, network) must fail the run.
    if (!/branch|not found|could not find/i.test(err.message)) throw err;
    log(`OTA: no production updates to check (${err.message.split('\n')[0]})`);
    return;
  }
  const latest = page.currentPage?.[0];
  if (!latest) {
    log('OTA: no update on the production branch');
    return;
  }
  if (latest.isRollBackToEmbedded) {
    log('OTA: production is rolled back to the embedded JS; nothing to watch');
    return;
  }
  const updates = JSON.parse(eas(['update:view', latest.group]));
  // One update per platform in the group: iOS, and Android once it ships on
  // Google Play (#575).
  const platformUpdates = updates.filter((u) => u.platform === 'ios' || u.platform === 'android');
  if (platformUpdates.length === 0) {
    log(`OTA: group ${latest.group} has no iOS or Android update`);
    return;
  }
  const age = hoursSince(platformUpdates[0].createdAt);
  if (age > WINDOW_HOURS) {
    log(`OTA: latest update ${latest.group} is ${Math.round(age)}h old, outside the watch window`);
    return;
  }
  const isRollout = latest.rolloutPercentage !== undefined;
  log(
    `OTA: watching ${latest.group} ("${latest.message}"), ${Math.round(age)}h old, rollout ${isRollout ? latest.rolloutPercentage + '%' : '100%'}`,
  );

  for (const update of platformUpdates) {
    const { platform } = update;
    const insights = JSON.parse(
      eas(['update:insights', latest.group, '--platform', platform, '--days', '3']),
    );
    const totals = insights.platforms?.[0]?.totals ?? {};
    const installs = (totals.installs ?? 0) + (totals.failedInstalls ?? 0);
    const users = totals.uniqueUsers ?? 0;
    log(
      `OTA ${platform}: ${installs} launches, ${users} users, ${(totals.crashRatePercent ?? 0).toFixed(2)}% failed to launch`,
    );
    if (installs >= MIN_INSTALLS && totals.crashRatePercent > FAILED_LAUNCH_MAX_PERCENT) {
      findings.push(
        `OTA update ${latest.group} (${platform}): ${totals.crashRatePercent.toFixed(1)}% of ${installs} launches failed (limit ${FAILED_LAUNCH_MAX_PERCENT}%).`,
      );
    }

    if (env.SENTRY_AUTH_TOKEN) {
      for (const issue of await newIssues(`expo-update-id:${update.id}`)) {
        log(`OTA ${platform}: new issue ${issue.id} "${issue.title}" — ${issue.users} users`);
        if (tooManyUsers(issue, users)) {
          findings.push(
            `OTA update ${latest.group} (${platform}): new error ${issue.id} "${issue.title}" hit ${issue.users} users (${issue.link}).`,
          );
        }
      }
    }
  }
  if (!env.SENTRY_AUTH_TOKEN) {
    log('::warning::SENTRY_AUTH_TOKEN is not set, so the OTA check only covers failed launches.');
  }

  if (findings.length === 0) {
    // Clean so far: finish the rollout (or, with STAGED_OTA, widen it to 50%
    // after 24h and 100% after 48h).
    const pct = latest.rolloutPercentage;
    const target = !isRollout
      ? null
      : !STAGED_OTA || age >= 48
        ? 100
        : age >= 24 && pct < 50
          ? 50
          : null;
    if (target && target > pct) {
      if (DRY_RUN) {
        log(`DRY RUN: would widen the rollout from ${pct}% to ${target}%`);
      } else {
        eas(['update:edit', latest.group, '--rollout-percentage', String(target)]);
        log(`Widened the rollout of ${latest.group} from ${pct}% to ${target}%`);
      }
    }
    return;
  }
  const message = `Watchdog: ${findings[0]}`.slice(0, 200);
  if (DRY_RUN) {
    actions.push(
      `DRY RUN: would have ${isRollout ? 'reverted the rollout' : 'rolled back to embedded'}.`,
    );
  } else if (isRollout) {
    eas(['update:revert-update-rollout', '--group', latest.group, '--message', message]);
    actions.push(`Reverted the rollout of ${latest.group}; users are back on the previous update.`);
  } else {
    for (const { platform } of platformUpdates) {
      eas([
        'update:roll-back-to-embedded',
        '--channel',
        'production',
        '--platform',
        platform,
        '--message',
        message,
      ]);
    }
    actions.push('Rolled every user back to the JS embedded in their store build.');
  }
}

// ---------- Store release ----------

function ascToken() {
  const key = Buffer.from(env.ASC_PRIVATE_KEY_B64, 'base64').toString('utf8');
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = enc({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' });
  const body = enc({ iss: env.ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
  const sig = crypto
    .sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' })
    .toString('base64url');
  return `${head}.${body}.${sig}`;
}

async function asc(path, init = {}) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${ascToken()}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok)
    throw new Error(`App Store Connect ${path} failed: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function checkStore() {
  if (!env.ASC_KEY_ID || !env.ASC_ISSUER_ID || !env.ASC_PRIVATE_KEY_B64) {
    log('::warning::App Store Connect key is not set, so store releases are not watched.');
    return;
  }
  const versions = await asc(
    `/v1/apps/${ASC_APP_ID}/appStoreVersions?filter[platform]=IOS&filter[appStoreState]=READY_FOR_SALE&include=appStoreVersionPhasedRelease&limit=1`,
  );
  const version = versions.data?.[0];
  const phased = versions.included?.find((i) => i.type === 'appStoreVersionPhasedReleases');
  if (!version || !phased) {
    log('Store: no live version with a phased release');
    return;
  }
  const state = phased.attributes.phasedReleaseState;
  const name = version.attributes.versionString;
  log(
    `Store: ${name} phased release is ${state} (day ${phased.attributes.currentDayNumber ?? '?'})`,
  );
  if (state !== 'ACTIVE') return;
  if (!env.SENTRY_AUTH_TOKEN) {
    log('::warning::SENTRY_AUTH_TOKEN is not set, so the store release cannot be checked.');
    return;
  }

  const storeFindings = [];
  const sessions = await sentry(`/organizations/${SENTRY_ORG}/sessions/`, [
    ['project', '-1'],
    ['field', 'sum(session)'],
    ['field', 'crash_free_rate(session)'],
    ['field', 'count_unique(user)'],
    ['query', `release:${name}`],
    ['environment', 'production'],
    ['statsPeriod', `${WINDOW_HOURS}h`],
    ['interval', '1d'],
  ]);
  const totals = sessions.groups?.[0]?.totals ?? {};
  const count = totals['sum(session)'] ?? 0;
  const crashFree = totals['crash_free_rate(session)'];
  const users = totals['count_unique(user)'] ?? 0;
  log(
    `Store: ${count} sessions, ${users} users, crash-free ${crashFree == null ? 'n/a' : (crashFree * 100).toFixed(2) + '%'}`,
  );
  if (count >= MIN_SESSIONS && crashFree != null && crashFree < CRASH_FREE_MIN) {
    storeFindings.push(
      `Store release ${name}: crash-free sessions ${(crashFree * 100).toFixed(2)}% over ${count} sessions (limit ${CRASH_FREE_MIN * 100}%).`,
    );
  }
  for (const issue of await newIssues(`release:${name}`)) {
    log(`Store: new issue ${issue.id} "${issue.title}" — ${issue.users} users`);
    if (tooManyUsers(issue, users)) {
      storeFindings.push(
        `Store release ${name}: new error ${issue.id} "${issue.title}" hit ${issue.users} users (${issue.link}).`,
      );
    }
  }
  if (storeFindings.length === 0) return;
  findings.push(...storeFindings);
  if (DRY_RUN) {
    actions.push(`DRY RUN: would have paused the ${name} phased release.`);
    return;
  }
  await asc(`/v1/appStoreVersionPhasedReleases/${phased.id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      data: {
        type: 'appStoreVersionPhasedReleases',
        id: phased.id,
        attributes: { phasedReleaseState: 'PAUSED' },
      },
    }),
  });
  actions.push(`Paused the ${name} phased release in App Store Connect.`);
}

// ---------- Report ----------

async function openIssue() {
  const body = [
    'The release watchdog found a problem and acted on it.',
    '',
    '## Findings',
    ...findings.map((f) => `- ${f}`),
    '',
    '## Action taken',
    ...(actions.length ? actions.map((a) => `- ${a}`) : ['- None (see the run log).']),
    '',
    `Run: ${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`,
    '',
    'Next: find the cause, fix it on master, and release again. See release-charter.',
  ].join('\n');
  const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
    },
    body: JSON.stringify({
      title: `Release watchdog: ${actions.length && !DRY_RUN ? 'rolled back' : 'problem found'}`,
      body,
      labels: ['dept:ops'],
    }),
  });
  if (!res.ok) throw new Error(`Opening the issue failed: ${res.status} ${await res.text()}`);
  log(`Opened ${(await res.json()).html_url}`);
}

let failed = false;
for (const check of [checkOta, checkStore]) {
  try {
    await check();
  } catch (err) {
    failed = true;
    console.error(`::error::${check.name} failed: ${err.message}`);
  }
}
if (findings.length) {
  findings.forEach((f) => log(`::error::${f}`));
  actions.forEach((a) => log(a));
  if (env.GITHUB_TOKEN) await openIssue();
} else {
  log('All clear.');
}
// A check that couldn't run fails the job, so a broken watchdog is visible.
process.exit(failed ? 1 : 0);
