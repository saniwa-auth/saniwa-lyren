#!/bin/sh
set -eu

# Expects cargo, clippy, rustfmt and cargo-kani on PATH.
cd "$(dirname "$0")"
export CARGO_BUILD_JOBS=4
timeout 600 cargo fmt --check
timeout 600 cargo clippy --locked -j 4 --all-targets -- -D warnings
timeout 600 cargo test --locked -j 4
timeout 1800 cargo kani --output-format terse -Z unstable-options --harness-timeout 5m
