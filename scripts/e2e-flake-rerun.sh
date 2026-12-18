#!/usr/bin/env bash
# Re-runs a failed E2E (iOS) or Android build run when every failed job died
# on a known infrastructure flake, never on a real test failure (#554).
#
#   scripts/e2e-flake-rerun.sh <run id>
#
# Env: REPO (owner/name), GH_TOKEN, MAX_ATTEMPTS (re-run only while the run's
# attempt number is below this; default 3), DRY_RUN=1 (decide, but don't
# re-run or comment), COMMENT_PR (PR number to comment on; default: the run's
# PR, comments skipped for pushes).
#
# Flake signatures, per failed or cancelled job:
#   - no runner: GitHub never gave the job a runner ("was not acquired by
#     Runner", seen on the scarce macOS arm64 runners). The E2E (iOS) test job
#     then fails its "Check the build" step, which counts as the same flake.
#   - iOS driver: Maestro's XCTest driver never started ("iOS driver not ready
#     in time", or the background warm-up failing inside IOSDriver.open) and
#     no Maestro step failed (#444).
#   - Android ANR: a system app on the emulator ("Pixel Launcher isn't
#     responding") covered the screen. Bambino's own ANR is a real failure.
# Anything else, or a mix with anything else, is left alone.
set -euo pipefail

id=${1:?run id}
: "${REPO:?}" "${GH_TOKEN:?}"
max=${MAX_ATTEMPTS:-3}
work=$(mktemp -d)

api() { gh api "$@"; }
log_of() {
  # Job logs hold terminal colour codes, which `gh api` refuses to write.
  curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github+json" \
    "https://api.github.com/repos/$REPO/actions/jobs/$1/logs" -o "$work/$1.log" || : >"$work/$1.log"
  printf '%s' "$work/$1.log"
}

read -r name status conclusion attempt event branch sha pr < <(api "repos/$REPO/actions/runs/$id" --jq \
  '[(.name | gsub(" "; "_")), .status, (.conclusion // "none"), .run_attempt, .event, .head_branch, .head_sha, ((.pull_requests[0].number // "") | tostring)] | @tsv')
name=${name//_/ }
pr=${COMMENT_PR:-$pr}
url="https://github.com/$REPO/actions/runs/$id"

decide() {
  # Prints "rerun|failed|full <reason>" or "skip <reason>".
  if [ "$status" != completed ] || [ "$conclusion" != failure ]; then
    echo "skip $name run $id is $status ($conclusion), not failed."; return
  fi
  if [ "$attempt" -ge "$max" ]; then
    echo "skip $name run $id has already run $attempt times, so it isn't re-run again (#444)."; return
  fi
  # A newer run of the same workflow on this branch supersedes this one.
  local wf latest
  wf=$(api "repos/$REPO/actions/runs/$id" --jq .workflow_id)
  latest=$(api "repos/$REPO/actions/workflows/$wf/runs?branch=$branch&event=$event&per_page=1" --jq '.workflow_runs[0].id')
  if [ "$latest" != "$id" ]; then
    echo "skip $name run $id is superseded by run $latest."; return
  fi

  local jobs no_runner=false reasons="" mode=failed
  jobs=$(api "repos/$REPO/actions/runs/$id/attempts/$attempt/jobs?per_page=100" \
    --jq '.jobs[] | select(.conclusion == "failure" or .conclusion == "cancelled" or .conclusion == "timed_out") | [.id, .conclusion, (.runner_name // "" | length), (.name | gsub(" "; "_"))] | @tsv')
  [ -n "$jobs" ] || { echo "skip Couldn't find the failed job in $name run $id."; return; }

  # Cancelled jobs that never got a runner come first: they explain the
  # dependent job's "Check the build" failure.
  while read -r job concl has_runner jname; do
    [ "$concl" = cancelled ] || continue
    local notes; notes=$(api "repos/$REPO/check-runs/$job/annotations" --jq '.[].message')
    if [ "$has_runner" = 0 ] && grep -q "not acquired by Runner" <<<"$notes"; then
      no_runner=true; mode=full; reasons="$reasons no runner for ${jname//_/ };"
    else
      echo "skip ${jname//_/ } in $name run $id was cancelled, and not for lack of a runner."; return
    fi
  done <<<"$jobs"

  while read -r job concl has_runner jname; do
    [ "$concl" = cancelled ] && continue
    jname=${jname//_/ }
    local f; f=$(log_of "$job")
    if [ "$no_runner" = true ] && grep -qE "The simulator app build failed \((cancelled|abandoned)\)" "$f" && ! grep -qE '\.\.\. FAILED' "$f"; then
      continue
    fi
    # The workflow's own script (echoed into the log, with ANSI colour codes)
    # mentions this message too, so only count lines Maestro printed.
    if grep -v $'\e\[36;1m' "$f" | grep -q "iOS driver not ready in time" && ! grep -qE '\.\.\. FAILED' "$f"; then
      reasons="$reasons iOS driver not ready in ${jname};"; continue
    fi
    # The background warm-up gave up opening the driver, and the first flow then
    # died before any step ran (PR 761: warm-up failed after 674s, app never launched).
    if grep -q "Driver warm-up: failed" "$f" && grep -q "IOSDriver.open" "$f" && ! grep -qE '\.\.\. (FAILED|COMPLETED)' "$f"; then
      reasons="$reasons iOS driver never started in ${jname};"; continue
    fi
    # The emulator never booted: the runner's SDK download broke off, so no flow ran.
    if grep -qE "preparing SDK package Android Emulator: Premature EOF|could not connect to TCP port 5554" "$f" && ! grep -qE '\.\.\. FAILED' "$f"; then
      reasons="$reasons Android emulator didn't start in ${jname};"; continue
    fi
    local anr; anr=$(grep "isn't responding" "$f" | grep -vi bambino || true)
    if [ -n "$anr" ]; then
      reasons="$reasons $(sed -n '1{s/^[0-9TZ:.-]* //; s/ isn'"'"'t responding.*/ isn'"'"'t responding/; p}' <<<"$anr") in ${jname};"
      continue
    fi
    echo "skip ${jname} in $name run $id failed for a reason other than a known runner flake, so it wasn't re-run. See $url"; return
  done <<<"$jobs"

  echo "$mode ${reasons# }"
}

say() {
  echo "$1"
  [ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "$1" >>"$GITHUB_STEP_SUMMARY"
  if [ -z "${DRY_RUN:-}" ] && [ -n "$pr" ] && [ -n "${2:-}" ]; then
    api "repos/$REPO/issues/$pr/comments" -f body="$1

---
_Posted by the E2E rerun workflow (#554)._" >/dev/null
  fi
}

read -r verdict reason <<<"$(decide)"
case "$verdict" in
  skip)
    say "$reason" "${ANNOUNCE_SKIP:-}"
    ;;
  failed|full)
    if [ -z "${DRY_RUN:-}" ]; then
      # A job that never got a runner is cancelled, not failed, so re-run the
      # whole run then (the skipped steps are quick, and the build is cached).
      if [ "$verdict" = full ]; then api -X POST "repos/$REPO/actions/runs/$id/rerun" >/dev/null
      else api -X POST "repos/$REPO/actions/runs/$id/rerun-failed-jobs" >/dev/null; fi
    fi
    say "$name run $id hit a runner flake (${reason%;}), so it's re-running (attempt $((attempt + 1)) of at most $max). $url" announce
    ;;
esac
