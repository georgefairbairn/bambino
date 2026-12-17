#!/usr/bin/env bash
# Deletes old E2E test accounts from the Clerk development instance.
#
# Every Maestro run signs up fresh +clerk_test accounts, and a Clerk
# development instance stops sign-ups at 500 users ("user quota exceeded"),
# which fails every E2E run. This deletes users whose every email address is a
# +clerk_test@example.com address and who were created more than
# CLERK_SWEEP_MIN_AGE_HOURS (default 3) hours ago, so it never touches an
# account a running flow still uses, or any real person's account.
#
# Needs CLERK_SECRET_KEY_DEV (the development instance's sk_test_ key). It
# refuses a live key. Without the key it does nothing and says so.
set -euo pipefail

key="${CLERK_SECRET_KEY_DEV:-}"
if [ -z "$key" ]; then
  echo "::warning::CLERK_SECRET_KEY_DEV isn't set, so old E2E accounts aren't cleaned up from Clerk dev."
  exit 0
fi
case "$key" in
  sk_test_*) ;;
  *) echo "::error::CLERK_SECRET_KEY_DEV must be a development (sk_test_) key."; exit 1 ;;
esac

hours="${CLERK_SWEEP_MIN_AGE_HOURS:-3}"
before=$(( ($(date +%s) - hours * 3600) * 1000 ))
api=https://api.clerk.com/v1
deleted=0

while :; do
  page=$(curl -fsS -m 30 -G "$api/users" -H "Authorization: Bearer $key" \
    --data-urlencode "email_address_query=+clerk_test@" \
    --data-urlencode "created_at_before=$before" \
    --data-urlencode "limit=100" --data-urlencode "order_by=+created_at")
  ids=$(node -e "
    const users=JSON.parse(require('fs').readFileSync(0,'utf8'));
    const test=/^e2e-[^@]*\+clerk_test@example\.com\$/i;
    for (const u of users) {
      const emails=(u.email_addresses||[]).map(e=>e.email_address);
      if (emails.length && emails.every(e=>test.test(e)) && u.created_at < $before) console.log(u.id);
    }" <<<"$page")
  [ -n "$ids" ] || break
  for id in $ids; do
    curl -fsS -m 30 -X DELETE "$api/users/$id" -H "Authorization: Bearer $key" >/dev/null
    deleted=$((deleted + 1))
  done
done

left=$(curl -fsS -m 30 "$api/users/count" -H "Authorization: Bearer $key" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).total_count)")
echo "Deleted $deleted E2E test accounts older than ${hours}h from Clerk dev; $left users left (the cap is 500)."
