/**
 * Read-only smoke tests against a live Convex deployment, run by the
 * "Convex staging" workflow right after a PR's convex/ code is deployed to the
 * dev deployment. Uses `npx convex run`, which targets whatever deployment
 * CONVEX_DEPLOY_KEY points at. Only queries are called: never add a mutation
 * here, since the same script must stay safe to point at any deployment.
 */
import { execFileSync } from 'node:child_process';

type Check = {
  fn: string;
  args?: Record<string, unknown>;
  expect: (result: unknown) => string | null;
};

const checks: Check[] = [
  {
    fn: 'premium:getEffectivePremiumStatus',
    expect: (r) =>
      (r as { isPremium?: unknown })?.isPremium === false ? null : 'signed-out user is premium',
  },
  {
    fn: 'partners:getPartnerInfo',
    expect: (r) => (r === null ? null : 'signed-out user has partner info'),
  },
  {
    fn: 'matches:getMatches',
    expect: (r) => (Array.isArray(r) && r.length === 0 ? null : 'signed-out user sees matches'),
  },
  {
    fn: 'matches:getMatchAccess',
    expect: (r) =>
      (r as { total?: unknown })?.total === 0 ? null : 'signed-out user has match access',
  },
  {
    fn: 'selections:getSelectionStats',
    expect: (r) => (r === null ? null : 'signed-out user has selection stats'),
  },
  {
    fn: 'names:getFilteredNameCount',
    args: {},
    expect: (r) =>
      typeof r === 'number' && r > 0 ? null : `expected a positive name count, got ${String(r)}`,
  },
];

function run(fn: string, args: Record<string, unknown> = {}): unknown {
  const out = execFileSync('npx', ['convex', 'run', fn, JSON.stringify(args)], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
  return out === '' ? null : JSON.parse(out);
}

let failures = 0;
for (const check of checks) {
  try {
    const problem = check.expect(run(check.fn, check.args));
    if (problem) {
      failures++;
      console.error(`FAIL ${check.fn}: ${problem}`);
    } else {
      console.log(`ok   ${check.fn}`);
    }
  } catch (err) {
    failures++;
    console.error(`FAIL ${check.fn}: threw ${(err as Error).message}`);
  }
}

if (failures > 0) {
  console.error(`${failures} of ${checks.length} smoke checks failed`);
  process.exit(1);
}
console.log(`All ${checks.length} smoke checks passed`);
