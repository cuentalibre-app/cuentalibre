#!/usr/bin/env bash
# Prints the version <commit> is published as: the one its code declares for VERI*FACTU, in
# apps/api/src/verifactu/record.ts. Fails unless it is newer than the last version, or the last
# version itself when <commit> changes nothing since it (promoting again what's out).
#
#   .github/scripts/next-version.sh <commit>
set -euo pipefail

commit=${1:?usage: next-version.sh <commit>}
source=apps/api/src/verifactu/record.ts

version=$(git show "$commit:$source" | sed -nE 's/^export const system = .*version: "([0-9]+\.[0-9]+\.[0-9]+)".*/\1/p')
[ -n "$version" ] || { echo "No version found in $source" >&2; exit 1; }

git fetch --quiet --tags origin
last=$(git tag -l 'v*' --sort=-v:refname | head -n1)
if [ "v$version" = "$last" ]; then
  git diff --quiet "$last" "$commit" -- . ':(exclude)CHANGELOG.md' ||
    { echo "$last is already out: merge a pull request that raises the version in $source" >&2; exit 1; }
elif [ "$(printf '%s\n' "$last" "v$version" | sort -V | tail -n1)" = "$last" ]; then
  echo "$version is older than $last: merge a pull request that raises the version in $source" >&2
  exit 1
fi
echo "$version"
