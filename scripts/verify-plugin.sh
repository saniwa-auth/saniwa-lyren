#!/bin/sh
# Writes CRATE_DIR/verification.record only if every check of the plugin passes.
# Needs cargo, clippy and cargo-kani on PATH, and whatever the plugin's tests need to reach its database.
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
crate=$(cd "${1:?usage: sh scripts/verify-plugin.sh CRATE_DIR}" && pwd)
contract="$root/plugins/rust"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export CARGO_BUILD_JOBS=4

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

step() {
  log="$work/$1"
  directory=$2
  shift 2
  echo "== $*"
  { (cd "$directory" && "$@") 2>&1 && echo 0 >"$work/status" || echo $? >"$work/status"; } |
    tee -a "$log"
  [ "$(cat "$work/status")" -eq 0 ] || fail "$*"
}

record_tool() {
  (cd "$contract" &&
    cargo run --quiet --locked -p saniwa-lyren-plugin --bin saniwa-lyren-record -- "$@")
}

rm -f "$crate/verification.record"
[ -f "$crate/Cargo.toml" ] || fail "$crate has no Cargo.toml"

plugin=$(cd "$crate" && cargo pkgid)
plugin=${plugin##*#}
case $plugin in
  *@*) plugin=${plugin%@*} ;;
  *) plugin=$(basename "$crate") ;;
esac
before=$(record_tool digest "$crate")

features=$(cd "$crate" && cargo tree --locked -p "$plugin" -e features -i saniwa-lyren-plugin)
case $features in
  *'saniwa-lyren-plugin feature "development"'*) fail "$plugin enables the development feature" ;;
esac

step build.log "$contract" cargo build --locked -p saniwa-lyren-plugin
step build.log "$crate" cargo build --locked -p "$plugin"
step build.log "$contract" cargo clippy --locked -p saniwa-lyren-plugin --all-targets -- -D warnings
step build.log "$crate" cargo clippy --locked -p "$plugin" --all-targets -- -D warnings
step test.log "$contract" cargo test --locked -p saniwa-lyren-plugin
step test.log "$crate" env "SANIWA_LYREN_RESULTS=$work/conformance" \
  cargo test --locked -p "$plugin" -- --nocapture
step kani-contract.log "$contract" cargo kani -p saniwa-lyren-plugin \
  --output-format terse -Z unstable-options --harness-timeout 5m
step kani-plugin.log "$crate" cargo kani -p "$plugin" --lib \
  --output-format terse -Z unstable-options --harness-timeout 5m

(cd "$crate" && rustc --version && cargo kani --version) >"$work/tools"
[ -f "$work/conformance" ] || fail "$plugin did not run the conformance tests"
record_tool write "$crate" "$before" "$work" || fail "no record is written"
cat "$crate/verification.record"
echo "verified: $plugin"
