#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

[ "$PRERELEASE" = false ] || fail "a prerelease is not published"
version=$(sh "$root/scripts/package-version.sh")
[ "$TAG" = "v$version" ] || fail "the tag $TAG does not match the version $version"
git -C "$root" merge-base --is-ancestor HEAD origin/main || fail "the release is not on main"

# GitHub creates a missing environment without protection when a job names it.
for environment in crates-io npm; do
  settings=$(gh api "repos/$GITHUB_REPOSITORY/environments/$environment") ||
    fail "the environment $environment does not exist"
  printf '%s\n' "$settings" | jq -e '
    .can_admins_bypass == false
    and any(.protection_rules[]; .type == "required_reviewers" and (.reviewers | length) > 0)
  ' >/dev/null || fail "the environment $environment needs required reviewers and must not let administrators bypass them"
done

node "$root/scripts/check-published.ts" plan "$version" >>"$GITHUB_OUTPUT"

echo "OK"
