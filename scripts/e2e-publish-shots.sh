#!/usr/bin/env bash
# Publishes E2E screenshots (and clips) to the e2e-screenshots branch, where
# raw.githubusercontent.com serves them (Actions artifacts can't be downloaded
# from Claude's sandbox).
#
#   scripts/e2e-publish-shots.sh <source dir> <folder on the branch> <title>
#
# Needs GH_TOKEN, REPO and SHA. The branch holds every PR's images and clips
# (gigabytes), so clone it blobless and sparse: only <folder>'s files are
# downloaded, not everyone's. A full depth-1 clone took 3-5 minutes (#762).
set -euo pipefail

src=$1 dest=$2 title=$3
ls "$src"/* >/dev/null 2>&1 || { echo "Nothing to publish."; exit 0; }

url="https://x-access-token:${GH_TOKEN}@github.com/${REPO}.git"
if git clone -q --depth 1 --filter=blob:none --sparse --branch e2e-screenshots "$url" shots; then
  git -C shots sparse-checkout set "$dest"
else
  git init -q shots && git -C shots checkout -q --orphan e2e-screenshots && git -C shots remote add origin "$url"
fi
rm -rf "shots/$dest" && mkdir -p "shots/$dest"
cp "$src"/* "shots/$dest/"
cd shots
git add -A -- "$dest"
# Set in the repo, not with -c: the retry loop's pull --rebase also commits
# and fails with "empty ident name" otherwise.
git config user.name "e2e-bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -qm "$title at ${SHA:0:7}" || exit 0
for i in 1 2 3 4; do
  git push -q origin HEAD:e2e-screenshots && break
  sleep $((i * 3))
  git pull -q --rebase origin e2e-screenshots
done
{
  echo "### $title (${SHA:0:7})"
  for f in "$dest"/*; do
    u="https://raw.githubusercontent.com/${REPO}/e2e-screenshots/$f"
    echo "- $u"
    case "$f" in *.png) echo "  ![]($u)" ;; esac
  done
} | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
