#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
usage="usage: sh scripts/observe-rust.sh OUT [correct|mutations] [I/N]"
part=${2:-all}
shard=${3:-1/1}
. "$root/scripts/check-cases.sh"
case $part in
  all | correct | mutations) ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
valid_shard "$shard" || {
  echo "$usage" >&2
  exit 2
}
mkdir -p "${1:?$usage}"
out=$(cd "$1" && pwd -P)
target=rust
. "$root/scripts/observe-common.sh"

prepare() {
  mkdir -p "$1/generated/rust" "$1/observer/src"
  cp "$root/generated/rust/Cargo.toml" "$root/generated/rust/Cargo.lock" "$1/generated/rust/"
  cp -R "$root/generated/rust/src" "$1/generated/rust/src"
  cp "$out/build/observer.rs" "$1/observer/src/main.rs"
  cat >"$1/observer/Cargo.toml" <<'TOML'
[package]
name = "observer"
version = "0.0.0"
edition = "2024"
publish = false

[dependencies]
saniwa-lyren-exchange = { path = "../generated/rust" }

[workspace]
TOML
}

observe() {
  CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0 cargo run --quiet -j 2 --offline --manifest-path "$1/observer/Cargo.toml" \
    --target-dir "$1/target" >"$1/observed.txt" || fail "the observer of $1 failed"
  prove "$1/observed.txt" "$2"
  rm -rf "$1/target"
}

claim_output
cp "$root/generated/rust/rust-toolchain.toml" "$out/"
cd "$out"

echo "== generate"
write_observer generated/rust/src/exchange.rs observer.rs

echo "== observe"
prepare "$out/build/correct"
observe "$out/build/correct" "$out/correct"

# The correct part also compiles the misuse examples, so that a part for mutations only observes.
if [ "$part" != mutations ]; then
  echo "== misuse"
  cargo build --quiet -j 2 --offline --locked \
    --manifest-path "$out/build/correct/generated/rust/Cargo.toml" --target-dir "$out/build/library"
  library="$out/build/library/debug/libsaniwa_lyren_exchange.rlib"
  compile() {
    rustc --edition 2024 --crate-type lib --emit metadata -o "$out/build/misuse/$1.rmeta" \
      --extern "saniwa_lyren_exchange=$library" "$root/codegen/misuse/$1.rs"
  }
  compile accepted || fail "the correct use does not compile"
  for source in "$root"/codegen/misuse/*.rs; do
    name=$(basename "$source" .rs)
    case $name in
      accepted) continue ;;
      code_as_client | client_as_code | token_as_code | code_as_token) code=E0308 ;;
      string_as_client | number_as_time) code=E0308 ;;
      token_as_session | session_as_token | time_as_duration | duration_as_time) code=E0308 ;;
      user_as_client | login_as_session | login_as_logout | browser_as_login | mixed_numbers) code=E0308 ;;
      nonce_as_code) code=E0308 ;;
      count_as_time | time_as_count | number_as_count | round_as_count) code=E0308 ;;
      source_as_pair | code_as_source) code=E0308 ;;
      matched_counts) code=E0277 ;;
      converted_identifier | matched_times) code=E0277 ;;
      read_identifier_field | read_time_field) code=E0616 ;;
      built_identifier) code=E0423 ;;
      *) fail "$name: no error is expected" ;;
    esac
    log="$out/build/misuse/$name.log"
    status=0
    compile "$name" >"$log" 2>&1 || status=$?
    [ "$status" -eq 1 ] || fail "$name: rustc exited with $status"
    [ "$(grep -c '^error\[' "$log")" -eq 1 ] && grep -q "^error\[$code\]" "$log" || {
      cat "$log"
      fail "$name: rustc did not report only $code"
    }
    echo "rejected: $name ($code)"
  done
fi

[ "$part" = correct ] || observe_mutations generated/rust/src/exchange.rs "$shard"

echo "OK"
