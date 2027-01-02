#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# rustup selects the toolchain of cli/ from the current directory.
cd "$root/cli"

echo "== clippy"
cargo clippy --locked --workspace --all-targets -- -D warnings

echo "== test"
cargo test --locked --workspace

echo "== install"
cargo install --locked --path . --root "$work"

expect() {
  expected=$1
  shift
  status=0
  "$work/bin/saniwa" check-clients --idp "$root/declarations/example/idp.json" "$@" || status=$?
  [ "$status" -eq "$expected" ] || fail "saniwa exited with $status, not $expected, for $*"
}

echo "== declarations"
expect 0 "$root/declarations/example/clients"
expect 1 "$root/declarations/testdata/clients/valid/refused-by-rules.json"
expect 2 "$root/declarations/testdata/clients/invalid/client-secret.json"

echo "OK"
