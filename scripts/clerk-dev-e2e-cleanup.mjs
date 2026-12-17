// Deletes throwaway E2E accounts from the Clerk *development* instance.
//
// Every Maestro flow signs up a fresh account (.maestro/scripts/new-account.js),
// and Clerk development instances stop sign-ups at 500 users ("user quota
// exceeded"), which fails every E2E run. This removes only accounts that:
//   - live in a development instance (the key must start with sk_test_),
//   - have exactly the address new-account.js makes: e2e-<ms>-<n>+clerk_test@example.com,
//   - were created more than MIN_AGE_HOURS ago, so a run in progress keeps its account.
// Convex dev rows for these accounts are left alone (harmless, dev only).
//
// Usage: CLERK_SECRET_KEY_DEV=sk_test_... node scripts/clerk-dev-e2e-cleanup.mjs [--dry-run]

const key = process.env.CLERK_SECRET_KEY_DEV ?? '';
const dryRun = process.argv.includes('--dry-run');
const MIN_AGE_HOURS = Number(process.env.MIN_AGE_HOURS ?? 6);
const E2E_EMAIL = /^e2e-\d+-\d+\+clerk_test@example\.com$/;
const API = 'https://api.clerk.com/v1';

if (!key) {
  console.error('CLERK_SECRET_KEY_DEV is not set.');
  process.exit(1);
}
if (!key.startsWith('sk_test_')) {
  console.error('Refusing: CLERK_SECRET_KEY_DEV is not a development instance key (sk_test_).');
  process.exit(1);
}

const headers = { Authorization: `Bearer ${key}` };
const cutoff = Date.now() - MIN_AGE_HOURS * 3600 * 1000;

async function api(path, init = {}) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}${path}`, { ...init, headers });
    if (res.status === 429 && attempt < 5) {
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    if (!res.ok)
      throw new Error(`${init.method ?? 'GET'} ${path}: ${res.status} ${await res.text()}`);
    return res.json();
  }
}

const doomed = [];
for (let offset = 0; ; offset += 100) {
  const page = await api(
    `/users?limit=100&offset=${offset}&order_by=created_at&query=${encodeURIComponent('+clerk_test')}`,
  );
  if (!page.length) break;
  for (const user of page) {
    const emails = (user.email_addresses ?? []).map((e) => e.email_address);
    if (emails.length && emails.every((e) => E2E_EMAIL.test(e)) && user.created_at < cutoff) {
      doomed.push({ id: user.id, email: emails[0] });
    }
  }
  if (page.length < 100) break;
}

console.log(
  `${doomed.length} E2E accounts older than ${MIN_AGE_HOURS}h${dryRun ? ' (dry run)' : ''}.`,
);
let deleted = 0;
for (const user of doomed) {
  if (dryRun) continue;
  await api(`/users/${user.id}`, { method: 'DELETE' });
  deleted++;
}
const left = await api('/users/count');
console.log(
  `Deleted ${deleted}. Users now in the development instance: ${left.total_count} of 500.`,
);
