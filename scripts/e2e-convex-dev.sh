#!/usr/bin/env bash
# Keeps the shared Convex dev deployment on this commit's backend while the
# E2E (iOS) job runs (#526). Other PRs' Convex staging runs deploy their own
# branch to the same deployment, so a flow could otherwise run against another
# branch's functions.
#
#   deploy  stamp convex/buildInfo.ts with $GITHUB_SHA and deploy convex/
#   check   exit 0 if dev still runs this commit's backend
#   ensure  check, and deploy again if another branch has taken over
#
# Needs CONVEX_DEPLOY_KEY (the dev key) and EXPO_PUBLIC_CONVEX_URL.
set -euo pipefail

sha="${GITHUB_SHA:?}"

# Dependabot runs have no deploy key; the workflow sets this and the flows use
# whatever dev runs (see the deploy step in e2e-ios.yml).
if [ "${E2E_SKIP_CONVEX_DEPLOY:-}" = 1 ]; then exit 0; fi

deployed_id() {
  curl -sS -m 20 -X POST "$EXPO_PUBLIC_CONVEX_URL/api/query" \
    -H 'Content-Type: application/json' \
    -d '{"path":"e2e:buildId","args":{},"format":"json"}' |
    node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const r=JSON.parse(s);console.log(r.status==='success'?r.value:'none')}catch{console.log('none')}})" ||
    echo none
}

deploy() {
  cp convex/buildInfo.ts /tmp/buildInfo.ts.orig
  sed -i.bak "s/^export const BUILD_ID = .*/export const BUILD_ID = '$sha';/" convex/buildInfo.ts
  rm -f convex/buildInfo.ts.bak
  status=0
  npx convex deploy || status=$?
  cp /tmp/buildInfo.ts.orig convex/buildInfo.ts
  [ "$status" = 0 ] || exit "$status"
  [ "$(deployed_id)" = "$sha" ] || { echo "::error::Deployed to Convex dev, but e2e:buildId doesn't report $sha"; exit 1; }
  echo "Convex dev runs $sha"
}

case "${1:-}" in
  deploy) deploy ;;
  check) [ "$(deployed_id)" = "$sha" ] ;;
  ensure)
    id=$(deployed_id)
    if [ "$id" != "$sha" ]; then
      echo "::warning::Another branch deployed to Convex dev (it now runs ${id}); deploying this commit again."
      deploy
    fi
    ;;
  *) echo "usage: $0 deploy|check|ensure" >&2; exit 2 ;;
esac
