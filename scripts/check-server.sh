#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)

# rustup and cargo read the settings of server/ from the current directory.
cd "$root/server"

echo "== clippy"
cargo clippy --locked --all-targets -- -D warnings

echo "== test"
cargo test --locked

echo "OK"
