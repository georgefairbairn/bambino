#!/usr/bin/env bash
# Runs the Maestro gate journey on the Android emulator started by
# android-emulator-runner (see the E2E (Android) job in android-build.yml),
# recording the screen the whole time. Leaves a compressed clip and the
# flow's screenshots in e2e-artifacts/android/, and exits non-zero if a
# flow failed.
set -uo pipefail

out=e2e-artifacts/android
mkdir -p "$out" e2e-artifacts/logs

adb wait-for-device
adb shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'
# On the slow swiftshader emulator the launcher is often still busy after
# boot, and its "Pixel Launcher isn't responding" dialog then sits on top of
# the app and fails the first step (#651). Hide system error dialogs, close
# any already showing, and give the launcher a moment to settle.
adb shell settings put global hide_error_dialogs 1 || true
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
sleep 20
adb shell input keyevent KEYCODE_HOME || true
adb install -r android-build/Bambino.apk
# Big log buffers, so a crash minutes before a failure is still there.
adb logcat -G 16M || true
adb logcat -c || true

# screenrecord stops after 3 minutes, so record back-to-back segments until
# the flows finish.
rm -f /tmp/stop-recording
(
  i=0
  while [ ! -f /tmp/stop-recording ]; do
    i=$((i + 1))
    adb shell screenrecord --time-limit 175 --bit-rate 3000000 "/sdcard/seg-$(printf %03d $i).mp4" || sleep 1
  done
) &
recorder=$!

status=0
# Then any Android screenshot flows (.maestro/screenshots/play-*.yml) this PR
# adds or changes, for Google Play listing shots, and any Android review flows
# (.maestro/screenshots/android-*.yml), which exist to put a screen on the
# recording for a design review (#773). They reuse the journey's signed-in
# account, so they run only after it passes. They aren't gate checks: one
# that fails is reported but doesn't fail the job.
shots=""
if [ -n "${BASE_SHA:-}" ]; then
  # The checkout is shallow (no merge base), so fetch the base commit and
  # diff against it: HEAD is the PR's merge commit, so that's the PR's changes.
  git fetch -q --depth=1 origin "$BASE_SHA" || true
  shots=$(git diff --name-only --diff-filter=AM "$BASE_SHA" HEAD -- '.maestro/screenshots/play-*.yml' '.maestro/screenshots/android-*.yml' | tr '\n' ' ')
fi
echo "Android screenshot flows changed by this PR: ${shots:-none}"
# Taps on our notifications (#990). Maestro can't tap one, so hand the app the
# intent Android sends when a push is tapped: Firebase's message id, plus the
# push's data as JSON in "body".
tap_notification() {
  adb shell "am start -W -n xyz.bambinobaby.app/.MainActivity --es google.message_id e2e-$RANDOM --es message E2E --es body '{\"type\":\"$1\"}'"
}
notification_flow() {
  maestro test -e CONVEX_URL="$EXPO_PUBLIC_CONVEX_URL" "$@" --test-output-dir e2e-artifacts/logs/notification-taps
}
notification_taps() {
  # From the background, with Filters open.
  notification_flow .maestro/notification-taps/setup.yml || return 1
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  tap_notification match
  notification_flow -e SHOT=notification-match-background .maestro/notification-taps/on-matches.yml || return 1
  adb shell input keyevent KEYCODE_HOME
  sleep 2
  tap_notification partner_nudge
  notification_flow -e SHOT=notification-nudge-background .maestro/notification-taps/on-explore.yml || return 1
  # From closed.
  adb shell am force-stop xyz.bambinobaby.app
  tap_notification match
  notification_flow -e SHOT=notification-match-closed .maestro/notification-taps/on-matches.yml || return 1
}
# Signed out, a tap shows the usual first screen. Clears the app, so run it last.
notification_tap_signed_out() {
  adb shell pm clear xyz.bambinobaby.app
  tap_notification match
  notification_flow .maestro/notification-taps/signed-out.yml
}

for flow in .maestro/core-journey.yml notification_taps $shots notification_tap_signed_out; do
  name=$(basename "$flow" .yml)
  echo "::group::$flow"
  scripts/e2e-convex-dev.sh ensure || true
  case "$flow" in
    *.yml) run=(maestro test -e CONVEX_URL="$EXPO_PUBLIC_CONVEX_URL" "$flow" --test-output-dir "e2e-artifacts/logs/$name") ;;
    *) run=("$flow") ;;
  esac
  if ! "${run[@]}" 2>&1 | tee "e2e-artifacts/logs/$name.log"; then
    case "$name" in
      android-*)
        echo "::endgroup::"
        echo "::warning::Review flow $flow failed (not a gate check)."
        continue
        ;;
      *) status=1 ;;
    esac
  fi
  echo "::endgroup::"
  if [ "$status" != 0 ]; then
    echo "::error::$flow failed on Android. Screen at the point of failure:"
    maestro hierarchy 2>/dev/null | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const out=[];(function w(n){if(!n)return;const a=n.attributes||{};const t=[a.text,a.accessibilityText,a['resource-id']].filter(Boolean).join(' | ');if(t)out.push(t);(n.children||[]).forEach(w)})(JSON.parse(s.slice(s.indexOf('{'))));console.log(out.join('\n'))})" || true
    # Tells an app crash from something covering it (#622): is the process
    # still alive, and did Android log it dying, crashing or freezing?
    if pid=$(adb shell pidof xyz.bambinobaby.app | tr -d '\r') && [ -n "$pid" ]; then
      echo "App process is alive (pid $pid)."
    else
      echo "::warning::The app process is not running: it crashed or was killed."
    fi
    echo "::group::App lifecycle events (deaths, crashes, ANRs)"
    adb logcat -d -b events | grep -E "am_(crash|anr|proc_died|kill|low_memory)" | grep -iE "bambino|am_low_memory" | tail -50 || true
    echo "::endgroup::"
    echo "::group::Crash buffer (native crashes)"
    adb logcat -d -b crash | tail -150 || true
    echo "::endgroup::"
    echo "::group::App log (JS errors, RevenueCat, Clerk, fatal lines)"
    adb logcat -d -b main,system | grep -iE "ReactNativeJS|ReactNative|revenuecat|purchases|clerk|FATAL|xyz.bambinobaby|hermes|SoLoader" | tail -250 || true
    echo "::endgroup::"
    break
  fi
done

# Stop the recorder and let the last segment finish writing.
touch /tmp/stop-recording
adb shell pkill -INT screenrecord || true
sleep 3
wait "$recorder" 2>/dev/null || true

mkdir -p /tmp/segs
for seg in $(adb shell ls /sdcard/ | tr -d '\r' | grep '^seg-.*\.mp4$' | sort); do
  adb pull "/sdcard/$seg" "/tmp/segs/$seg" >/dev/null
done
# Each segment is up to 3 minutes; publish them as they are (no ffmpeg on
# the runner), numbered in order.
n=0
for f in /tmp/segs/*.mp4; do
  [ -f "$f" ] || continue
  n=$((n + 1))
  cp "$f" "$out/core-journey-part$n.mp4"
done
ls -lh "$out" || true

# takeScreenshot writes PNGs where maestro ran.
find . -maxdepth 1 -name '*.png' -newer package.json -exec cp {} "$out/" \; || true
find e2e-artifacts/logs -name '*.png' -exec cp {} "$out/" \; 2>/dev/null || true

exit "$status"
