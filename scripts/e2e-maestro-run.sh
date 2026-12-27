#!/usr/bin/env bash
# Runs one Maestro command, and never lets it hang the job (#910).
#
#   scripts/e2e-maestro-run.sh <log file> maestro test ...
#
# When the iOS driver dies in the middle of a flow, Maestro prints an uncaught
# exception but its Java process stays alive, so the E2E job used to sit on a
# Mac until its time limit and end as "cancelled", which nothing re-runs.
#
# Output goes to the log file and, live, to stdout. Exit codes:
#   75   Maestro crashed (uncaught exception on its main thread)
#   124  still running after LIMIT_SECONDS (default 45 minutes)
#   else Maestro's own exit code
# Works with the bash 3.2 that macOS ships.
set -uo pipefail

log=${1:?log file}
shift
limit=${LIMIT_SECONDS:-2700}
poll=${POLL_SECONDS:-5}

: >"$log"
"$@" >>"$log" 2>&1 &
pid=$!
tail -n +1 -f "$log" &
tail_pid=$!

stop() {
  kill "$pid" 2>/dev/null
  sleep "$poll"
  kill -9 "$pid" 2>/dev/null
}
crashed() { grep -q 'Exception in thread "main"' "$log"; }

rc=''
start=$SECONDS
while kill -0 "$pid" 2>/dev/null; do
  if crashed; then
    sleep "$poll" # let the stack trace finish printing
    stop
    rc=75
    break
  fi
  if [ $((SECONDS - start)) -ge "$limit" ]; then
    stop
    rc=124
    break
  fi
  sleep "$poll"
done
wait "$pid" 2>/dev/null
own=$?
if [ -z "$rc" ]; then
  rc=$own
  if [ "$rc" != 0 ] && crashed; then rc=75; fi
fi

sleep 1 # let tail print the last lines
kill "$tail_pid" 2>/dev/null
wait "$tail_pid" 2>/dev/null
case "$rc" in
  75) echo "::warning::Maestro crashed in the middle of a flow (see the exception above)." ;;
  124) echo "::warning::Maestro was still running after $((limit / 60)) minutes, so it was stopped." ;;
esac
exit "$rc"
