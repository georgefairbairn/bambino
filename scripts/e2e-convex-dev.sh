#!/usr/bin/env bash
# Keeps the shared Convex dev deployment on this job's backend while CI uses
# it (#526, #403). E2E (iOS), E2E (Android) and Convex staging all deploy their
# own branch's convex/ to the same dev deployment, so without this a flow could
# run against another branch's functions.
#
#   lock     take the dev lease (convex/e2eLock.ts), waiting while a job with
#            a different backend holds it. Jobs with the same convex/ share it.
#   unlock   give the lease back (run it in an always() step)
#   deploy   stamp convex/buildInfo.ts with this backend's id and deploy
#   check    exit 0 if dev still runs this backend
#   ensure   renew the lease, and deploy again if dev runs another backend
#
# The backend id is the git tree hash of convex/, so two commits with the same
# backend code (most PRs don't touch convex/) don't count as a takeover.
#
# Needs CONVEX_DEPLOY_KEY (the dev key) and EXPO_PUBLIC_CONVEX_URL.
# E2E_LOCK_TTL_MIN (default 40) is how long a lease lasts without renewal;
# E2E_LOCK_MAX_WAIT_MIN (default 45) is how long `lock` waits before it gives
# up and goes ahead anyway (as before the lease existed), with a warning.
set -euo pipefail

# Dependabot runs have no deploy key; the workflow sets this and the flows use
# whatever dev runs (see the deploy step in e2e-ios.yml).
if [ "${E2E_SKIP_CONVEX_DEPLOY:-}" = 1 ]; then exit 0; fi

backend=$(git rev-parse HEAD:convex)
holder="${GITHUB_WORKFLOW:-local}/${GITHUB_RUN_ID:-0}/${GITHUB_RUN_ATTEMPT:-1}/${GITHUB_JOB:-job}"
ttl_ms=$(( ${E2E_LOCK_TTL_MIN:-40} * 60 * 1000 ))
max_wait_s=$(( ${E2E_LOCK_MAX_WAIT_MIN:-45} * 60 ))

deployed_id() {
  curl -sS -m 20 -X POST "${EXPO_PUBLIC_CONVEX_URL:?}/api/query" \
    -H 'Content-Type: application/json' \
    -d '{"path":"e2e:buildId","args":{},"format":"json"}' |
    node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const r=JSON.parse(s);console.log(r.status==='success'?r.value:'none')}catch{console.log('none')}})" ||
    echo none
}

# One try at the lease. Prints ok, wait:<who holds it> or unavailable (the
# backend dev runs right now has no lease functions, e.g. an old branch).
try_lock() {
  local out
  if ! out=$(npx convex run e2eLock:acquire \
    "{\"holder\":\"$holder\",\"backend\":\"$backend\",\"ttlMs\":$ttl_ms}" 2>&1); then
    echo "unavailable"
    echo "$out" | tail -3 >&2
    return
  fi
  echo "$out" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s.slice(s.indexOf('{')));if(r.ok){console.log('ok');return}const h=r.others.filter(o=>o.state==='held').map(o=>o.holder+' ('+o.backend.slice(0,7)+')');console.log('wait:'+(h.join(', ')||'an older job with another backend'))})"
}

lock() {
  local start=$SECONDS result
  while :; do
    result=$(try_lock)
    case "$result" in
      ok)
        echo "Holding the Convex dev lease as $holder (backend ${backend:0:7})."
        return 0 ;;
      unavailable)
        echo "::warning::Convex dev runs a backend without the dev lease (an older branch); going ahead without it."
        return 0 ;;
    esac
    if [ $((SECONDS - start)) -ge "$max_wait_s" ]; then
      echo "::warning::Waited $((max_wait_s / 60)) minutes for the Convex dev lease (${result#wait:}); going ahead without it."
      return 0
    fi
    echo "Waiting for the Convex dev lease, held by ${result#wait:} ($(( (SECONDS - start) / 60 )) min so far)."
    sleep 30
  done
}

unlock() {
  npx convex run e2eLock:release "{\"holder\":\"$holder\"}" >/dev/null 2>&1 || true
}

# True when a failed deploy only tripped over data another unmerged branch
# wrote to dev: a field (extra field `x`) or a string value (Value: "x", say a
# new country code) that neither this branch's convex/ nor master's knows.
# Something master has (this branch removes it) is a real break, since
# production can hold it too, so that still fails. Sets $what and $table.
from_other_branch() {
  local field value
  table=$(grep -oE 'in table "[A-Za-z0-9_]+"' "$1" | head -1 | cut -d'"' -f2 || true)
  field=$(grep -oE 'extra field `[A-Za-z0-9_]+`' "$1" | head -1 | tr -d '`' | awk '{print $3}' || true)
  value=$(grep -oE '^Value: "[A-Za-z0-9_-]+"$' "$1" | head -1 | cut -d'"' -f2 || true)
  grep -q 'Schema validation failed' "$1" || return 1
  # Depth 1: only master's tip is read, and the checkout is shallow (#762).
  git fetch -q --depth=1 origin master 2>/dev/null || true
  local ref=FETCH_HEAD
  git rev-parse -q --verify FETCH_HEAD >/dev/null || ref=origin/master
  if [ -n "$field" ] && grep -q 'Object contains extra field' "$1"; then
    what="field $field"
    git show "$ref:convex/schema.ts" >/dev/null 2>&1 || return 1
    ! git show "$ref:convex/schema.ts" | grep -qE "^[[:space:]]*${field}:" &&
      ! grep -qE "^[[:space:]]*${field}:" convex/schema.ts
  elif [ -n "$value" ] && grep -q 'Value does not match validator' "$1"; then
    what="value \"$value\""
    git rev-parse -q --verify "$ref" >/dev/null || return 1
    ! git grep -qE "['\"]${value}['\"]" "$ref" -- convex/ &&
      ! grep -rqE "['\"]${value}['\"]" convex/
  else
    return 1
  fi
}

# Runs `npx convex deploy`, writing its output to $1. A job without the lease
# (an older branch) can push at the same moment, and Convex then refuses ours
# ("Schema was overwritten by another push"). That's a race, not a problem
# with this branch, so try again.
deploy_with_retry() {
  local log=$1 status=0
  for attempt in 1 2 3; do
    status=0
    npx convex deploy 2>&1 | tee "$log" || status=$?
    [ "$status" != 0 ] && grep -q "overwritten by another push" "$log" || break
    echo "::warning::Another job pushed to Convex dev at the same time; deploying again (attempt $((attempt + 1)))."
    sleep $((attempt * 20))
  done
  return "$status"
}

run_deploy() {
  local log status=0
  log=$(mktemp)
  deploy_with_retry "$log" || status=$?
  if [ "$status" != 0 ] && from_other_branch "$log"; then
    # Another branch's run wrote documents with a field or value its own
    # schema adds into dev's shared data, and neither this branch nor master
    # knows it. That says nothing about this branch (production can't hold such
    # documents), so deploy with schema validation off for this CI run rather
    # than fail the check. The Convex tests and the production deploy still
    # validate the schema, and any other schema failure still fails here.
    echo "::warning::Convex dev holds documents from another branch's schema ($what in $table); deploying with schema validation off for this run."
    cp convex/schema.ts /tmp/schema.ts.orig
    node -e "
      const fs=require('fs');const p='convex/schema.ts';const s=fs.readFileSync(p,'utf8');
      const i=s.lastIndexOf('});');
      if(i<0||!s.includes('export default defineSchema('))process.exit(1);
      fs.writeFileSync(p,s.slice(0,i)+'}, { schemaValidation: false });'+s.slice(i+3));"
    # The same push race can hit this deploy too (PR 763's run did, #762).
    status=0
    deploy_with_retry "$log" || status=$?
    cp /tmp/schema.ts.orig convex/schema.ts
  fi
  rm -f "$log"
  return "$status"
}

deploy() {
  cp convex/buildInfo.ts /tmp/buildInfo.ts.orig
  sed -i.bak "s/^export const BUILD_ID = .*/export const BUILD_ID = '$backend';/" convex/buildInfo.ts
  rm -f convex/buildInfo.ts.bak
  status=0
  run_deploy || status=$?
  cp /tmp/buildInfo.ts.orig convex/buildInfo.ts
  [ "$status" = 0 ] || exit "$status"
  [ "$(deployed_id)" = "$backend" ] || { echo "::error::Deployed to Convex dev, but e2e:buildId doesn't report $backend"; exit 1; }
  echo "Convex dev runs backend ${backend:0:7} ($(git rev-parse --short HEAD))"
  # If dev ran a backend without the lease functions when `lock` ran, take the
  # lease now that it has them.
  [ "$(try_lock 2>/dev/null)" = ok ] || true
}

case "${1:-}" in
  lock) lock ;;
  unlock) unlock ;;
  deploy) deploy ;;
  check) [ "$(deployed_id)" = "$backend" ] ;;
  ensure)
    lock
    id=$(deployed_id)
    if [ "$id" != "$backend" ]; then
      echo "::warning::Another branch deployed to Convex dev (it now runs ${id:0:7}); deploying this backend again."
      deploy
    fi
    ;;
  *) echo "usage: $0 lock|unlock|deploy|check|ensure" >&2; exit 2 ;;
esac
