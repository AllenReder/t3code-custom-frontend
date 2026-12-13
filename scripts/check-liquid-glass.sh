#!/usr/bin/env bash
# The liquid glass kit carries `// @ts-nocheck` and is skipped by `vp run check`, so broken
# code in it passes. This type checks a copy with the marker removed, under loose settings
# the kit already meets. The copy sits beside the original so its relative imports resolve.
set -euo pipefail
cd "$(dirname "$0")/../apps/web/src/components"

tsc="$(ls -d ../../../../node_modules/.pnpm/typescript@*/node_modules/typescript/bin/tsc | sort -V | tail -1)"
copy="$(mktemp -d .liquid-glass-check.XXXXXX)"
trap 'rm -rf "$copy"' EXIT
cp -R liquid-glass/. "$copy/"
find "$copy" -name '*.ts' -o -name '*.tsx' | while read -r file; do
  sed '1{/@ts-nocheck/d;}' "$file" > "$file.tmp" && mv "$file.tmp" "$file"
done

find "$copy" -name '*.ts' -o -name '*.tsx' | xargs node "$tsc" --noEmit --ignoreConfig \
  --strict false --skipLibCheck --jsx react-jsx --lib esnext,dom,dom.iterable \
  | sed "s#$copy/#liquid-glass/#g"
echo "liquid glass kit: no type errors"
