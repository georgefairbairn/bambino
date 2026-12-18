#!/bin/sh
# Copies the name pronunciation clips (#764) into public/audio/names/ after the
# site build. The clips live on the repo's `name-audio` branch, not master;
# data/name-audio.json names the commit to use (written by name-audio.yml).
set -eu
cd "$(dirname "$0")"
commit=$(node -e "process.stdout.write(require('./data/name-audio.json').commit || '')")
if [ -z "$commit" ]; then
  echo "name-audio: no published commit yet; skipping."
  exit 0
fi
dest=public/audio/names
mkdir -p "$dest"
curl -sSfL --retry 3 "https://codeload.github.com/georgefairbairn/bambino/tar.gz/$commit" \
  | tar -xz -C "$dest" --strip-components=1 --wildcards '*/us-female' '*/us-male' '*/uk-female' '*/uk-male'
echo "name-audio: $(find "$dest" -name '*.m4a' | wc -l) clips from $commit"
