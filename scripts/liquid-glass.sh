#!/usr/bin/env bash
# Copies the files listed in the manifest from the liquid glass library as they are on disk, and records its commit.
# The look is changed in the library; the next run overwrites any edit made to the copies here.
# LIQUID_GLASS_DIR overrides the library path.
set -euo pipefail
cd "$(dirname "$0")/.."

lib="${LIQUID_GLASS_DIR:-$HOME/code/liquid_glass}"
kit=src/components/liquid-glass
dest=apps/web/src/vendor/liquid-glass
manifest="$dest/SYNC"

commit="$(git -C "$lib" rev-parse HEAD)"
[[ -z "$(git -C "$lib" status --porcelain -- "$kit")" ]] || commit+=" with uncommitted changes"

find "$dest" -type f ! -name SYNC -delete
grep -vE '^(#|commit |$)' "$manifest" | while read -r f; do
  mkdir -p "$dest/$(dirname "$f")"
  # apps/web type-checks more strictly than the library, so every copy opts out.
  { printf '// @ts-nocheck\n'; cat "$lib/$kit/$f"; } > "$dest/$f"
done
find "$dest" -type d -empty -delete
body="$(sed "s/^commit .*/commit $commit/" "$manifest")"
printf '%s\n' "$body" > "$manifest"
echo "Copied liquid glass at $commit"
