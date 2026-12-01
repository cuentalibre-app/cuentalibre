#!/usr/bin/env bash
# Prints the version <commit> is published as: the last version bumped by <patch|minor|major>,
# or the last version itself when <commit> changes nothing since it (promoting again what's out).
#
#   .github/scripts/next-version.sh <patch|minor|major> <commit>
set -euo pipefail

bump=${1:?usage: next-version.sh <patch|minor|major> <commit>}
commit=${2:?usage: next-version.sh <patch|minor|major> <commit>}

git fetch --quiet --tags origin
last=$(git tag -l 'v*' --sort=-v:refname | head -n1)
if git diff --quiet "$last" "$commit" -- . ':(exclude)CHANGELOG.md'; then
  echo "${last#v}"
  exit 0
fi
IFS=. read -r major minor patch <<<"${last#v}"
case $bump in
  major) echo "$((major + 1)).0.0" ;;
  minor) echo "$major.$((minor + 1)).0" ;;
  patch) echo "$major.$minor.$((patch + 1))" ;;
  *) echo "Unknown bump: $bump" >&2; exit 1 ;;
esac
