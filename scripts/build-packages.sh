#!/bin/sh
set -eu
export LC_ALL=C

usage="usage: sh scripts/build-packages.sh OUT [rust|typescript]"
root=$(cd "$(dirname "$0")/.." && pwd)
[ $# -ge 1 ] && [ $# -le 2 ] || { echo "$usage" >&2; exit 2; }
part=${2:-all}
case $part in
  all | rust | typescript) ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

mkdir -p "$1"
out=$(cd "$1" && pwd)
[ -z "$(ls -A "$out")" ] || fail "$out is not empty"

version=$(sh "$root/scripts/package-version.sh")
digest=$(cd "$root/spec" && shasum -a 256 ./*.lyr | shasum -a 256 | cut -d ' ' -f 1)

stage() {
  mkdir -p "$2/src"
  cp "$root/LICENSE" "$root/packages/CHANGELOG.md" "$1/README.md" "$2/"
  cp "$1"/src/* "$2/src/"
}

if [ "$part" != typescript ]; then
  echo "== package Rust $version"
  stage "$root/packages/rust" "$out/rust/package"
  cp "$root/packages/rust/Cargo.toml" "$out/rust/package/"
  cp "$root/generated/rust/rust-toolchain.toml" "$out/rust/"
  cp "$root/generated/rust/src/exchange.rs" "$out/rust/package/src/"
  cat >"$out/rust/package/src/rules_digest.rs" <<EOF
/// The SHA-256 digest of the rules that this version was generated from.
pub const RULES_DIGEST: &str =
    "sha256:$digest";
EOF
  (cd "$out/rust/package" && cargo package --target-dir "$out/rust/target")
  cp "$out/rust/target/package/saniwa-oauth-$version.crate" "$out/rust/"
  rm -r "$out/rust/target"
fi

if [ "$part" != rust ]; then
  echo "== package TypeScript $version"
  stage "$root/packages/typescript" "$out/typescript/package"
  cp "$root/packages/typescript/package.json" "$root/packages/typescript/tsconfig.json" \
    "$out/typescript/package/"
  cp "$root/generated/typescript/exchange.ts" "$out/typescript/package/src/"
  cat >"$out/typescript/package/src/rules-digest.ts" <<EOF
/** The SHA-256 digest of the rules that this version was generated from. */
export const RULES_DIGEST: string =
  "sha256:$digest";
EOF
  "$root/node_modules/.bin/tsc" -p "$out/typescript/package"
  (cd "$out/typescript/package" && npm pack --ignore-scripts --pack-destination "$out/typescript")
fi
