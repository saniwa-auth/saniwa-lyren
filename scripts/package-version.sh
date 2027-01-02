#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
rust=$(sed -n 's/^version = "\(.*\)"$/\1/p' "$root/packages/rust/Cargo.toml")
typescript=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$root/packages/typescript/package.json")
blood=$(sed -n 's/^    version: "\(.*\)"$/\1/p' "$root/generated/blood/package.blood")
[ "$rust" = "$typescript" ] && [ "$rust" = "$blood" ] || {
  echo "FAIL: the versions differ: Rust $rust, TypeScript $typescript, Blood $blood" >&2
  exit 1
}
printf '%s\n' "$rust" | grep -Eqx '(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)' || {
  echo "FAIL: $rust is not a release version" >&2
  exit 1
}
grep -qxF "## $rust" "$root/packages/CHANGELOG.md" || {
  echo "FAIL: packages/CHANGELOG.md has no entry for $rust" >&2
  exit 1
}
printf '%s\n' "$rust"
