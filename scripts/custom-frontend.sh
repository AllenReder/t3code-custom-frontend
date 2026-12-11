#!/usr/bin/env bash
# build:   builds apps/web/dist for the upstream release tag this branch is based on.
# release: publishes that exact build as a GitHub release (run build and try it first).
# Rebasing onto a new upstream tag is done by hand before either.
set -euo pipefail
cd "$(dirname "$0")/.."

base="$(git describe --tags --abbrev=0 --match 'v*')"
version="${base#v}"
dist=apps/web/dist
stamp="$dist/.custom-frontend-commit"
gitdir="$(cd "$(git rev-parse --git-dir)" && pwd)"

build() {
  vp i
  # Build outside the watched folder, then swap it in, so the app never reloads a half-written build.
  local stage="$gitdir/custom-frontend-build"
  rm -rf "$stage"
  (cd apps/web && APP_VERSION="$version" T3CODE_WEB_SOURCEMAP=false vp build --outDir "$stage" --emptyOutDir)
  git rev-parse HEAD > "$stage/.custom-frontend-commit"
  rm -rf "$dist.old"
  if [[ -d "$dist" ]]; then mv "$dist" "$dist.old"; fi
  mv "$stage" "$dist"
  rm -rf "$dist.old"
  echo "Built $dist for T3 Code $version"
}

release() {
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || { echo "Commit your changes first." >&2; exit 1; }
  [[ "$(cat "$stamp" 2>/dev/null)" == "$(git rev-parse HEAD)" ]] || { echo "Run build on this commit and try it first." >&2; exit 1; }
  local remote repo prev n tag zip notes pre=""
  remote="$(git config "branch.$(git branch --show-current).remote")"
  repo="$(git remote get-url "$remote" | sed -E 's#^(git@github\.com:|https://github\.com/)##; s#\.git$##')"
  prev="$(git tag -l '*-custom.*' --sort=-creatordate | head -1)"
  n=1
  while git rev-parse -q --verify "refs/tags/$version-custom.$n" >/dev/null; do n=$((n + 1)); done
  tag="$version-custom.$n"

  git tag -a "$tag" -m "$tag"
  git push "$remote" "$base" "$tag"

  zip="$gitdir/t3code-custom-frontend-$tag.zip"
  rm -f "$zip"
  (cd "$dist" && zip -qr "$zip" . -x .custom-frontend-commit)
  (cd "$gitdir" && shasum -a 256 "$(basename "$zip")" > "$zip.sha256")

  notes="For T3 Code $version. Full diff against upstream: https://github.com/$repo/compare/$base...$tag"
  if [[ -n "$prev" ]]; then
    # Rebasing rewrites commits, so compare this release's own commits to the previous one's by subject.
    local prev_base changes
    prev_base="$(git describe --tags --abbrev=0 --match 'v*' "$prev")"
    changes="$(git log --format='- %s' "$base..$tag" | grep -vxF -f <(git log --format='- %s' "$prev_base..$prev") || true)"
    notes+=$'\n\n'"Changes since $prev:"$'\n'"${changes:-- Rebased onto $base.}"
  fi
  [[ "$version" == *-* ]] && pre="--prerelease"
  gh release create "$tag" -R "$repo" --verify-tag $pre --title "$tag" --notes "$notes" "$zip" "$zip.sha256"
  rm -f "$zip" "$zip.sha256"
}

case "${1:-}" in
  build) build ;;
  release) release ;;
  *) echo "Usage: scripts/custom-frontend.sh build|release" >&2; exit 1 ;;
esac
