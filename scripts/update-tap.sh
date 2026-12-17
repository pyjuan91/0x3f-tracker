#!/bin/bash
# Points the Homebrew tap at a published release.
#
#   scripts/update-tap.sh 0.1.0                    update the tap, asking before it pushes
#   scripts/update-tap.sh --render 0.1.0 app.dmg   print the cask; no network use
set -euo pipefail

APP_REPO="pyjuan91/0x3f-tracker"
TAP_REPO="pyjuan91/homebrew-tap"
CASK_PATH="Casks/0x3f-tracker.rb"
TEMPLATE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/cask-template.rb"

die() {
  echo "error: $*" >&2
  exit 1
}

check_version() {
  [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "version must look like X.Y.Z, got '$1'"
}

render() {
  local version=$1 dmg=$2 sha
  sha=$(shasum -a 256 < "$dmg" | cut -d ' ' -f 1)
  sed -e "s/__VERSION__/$version/" -e "s/__SHA256__/$sha/" "$TEMPLATE"
}

if [[ "${1:-}" == "--render" ]]; then
  [[ $# -eq 3 ]] || die "usage: update-tap.sh --render <version> <dmg-path>"
  check_version "$2"
  [[ -f "$3" ]] || die "no such file: $3"
  render "$2" "$3"
  exit 0
fi

[[ $# -eq 1 ]] || die "usage: update-tap.sh <version>"
version=$1
check_version "$version"

draft=$(gh release view "v$version" --repo "$APP_REPO" --json isDraft --jq .isDraft) || draft=missing
[[ "$draft" == "false" ]] || die "release v$version is not published"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

asset="0x3f-tracker_${version}_universal.dmg"
gh release download "v$version" --repo "$APP_REPO" --pattern "$asset" --dir "$work"
gh repo clone "$TAP_REPO" "$work/tap"

mkdir -p "$work/tap/$(dirname "$CASK_PATH")"
render "$version" "$work/$asset" > "$work/tap/$CASK_PATH"

cd "$work/tap"
git add -- "$CASK_PATH"
if git diff --cached --quiet; then
  echo "The tap already has version $version."
  exit 0
fi

git --no-pager diff --cached
read -r -p "Push this to the tap? [y/N] " answer || answer=n
if [[ "$answer" != "y" ]]; then
  echo "Nothing was pushed."
  exit 0
fi
git commit --quiet -m "0x3f-tracker $version"
git push origin HEAD
