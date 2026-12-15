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
adb install -r android-build/Bambino.apk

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
for flow in .maestro/core-journey.yml; do
  name=$(basename "$flow" .yml)
  echo "::group::$flow"
  scripts/e2e-convex-dev.sh ensure || true
  if ! maestro test -e CONVEX_URL="$EXPO_PUBLIC_CONVEX_URL" "$flow" \
    --test-output-dir "e2e-artifacts/logs/$name" 2>&1 | tee "e2e-artifacts/logs/$name.log"; then
    status=1
  fi
  echo "::endgroup::"
  if [ "$status" != 0 ]; then
    echo "::error::$flow failed on Android. Screen at the point of failure:"
    maestro hierarchy 2>/dev/null | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const out=[];(function w(n){if(!n)return;const a=n.attributes||{};const t=[a.text,a.accessibilityText,a['resource-id']].filter(Boolean).join(' | ');if(t)out.push(t);(n.children||[]).forEach(w)})(JSON.parse(s.slice(s.indexOf('{'))));console.log(out.join('\n'))})" || true
    echo "::group::App log (errors and RevenueCat/Clerk lines)"
    adb logcat -d -t 2000 | grep -iE "ReactNativeJS|revenuecat|purchases|clerk|AndroidRuntime|FATAL" | tail -200 || true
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
if ls /tmp/segs/*.mp4 >/dev/null 2>&1; then
  for f in /tmp/segs/*.mp4; do echo "file '$f'"; done >/tmp/segs/list.txt
  # One clip, scaled down and compressed so it plays straight from GitHub.
  ffmpeg -loglevel error -y -f concat -safe 0 -i /tmp/segs/list.txt \
    -vf "scale=540:-2" -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p -movflags +faststart \
    "$out/core-journey.mp4" || echo "::warning::Couldn't encode the screen recording."
  ls -lh "$out"
fi

# takeScreenshot writes PNGs where maestro ran.
find . -maxdepth 1 -name '*.png' -newer package.json -exec cp {} "$out/" \; || true
find e2e-artifacts/logs -name '*.png' -exec cp {} "$out/" \; 2>/dev/null || true

exit "$status"
