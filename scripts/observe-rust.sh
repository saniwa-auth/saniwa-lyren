#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "${1:?usage: sh scripts/observe-rust.sh OUT}"
out=$(cd "$1" && pwd -P)

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

copy_exports() {
  cp "$root/codegen/testdata/exchange.exp" "$1/representation_fields.exp"
  cp "$root/codegen/testdata/standard.exp" "$1/representation_base.exp"
}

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
  mkdir -p "$2"
  cp "$root"/spec/*.lyr "$2/"
  node "$root/codegen/observe-rust.ts" proofs "$root/spec" "$root/generated/program/exchange.json" \
    "$2" "$1/observed.txt" >"$2/cases.list"
  rm -rf "$1/target"
}

[ -z "$(ls -A "$out")" ] || [ -f "$out/observed-rust" ] ||
  fail "$out is not empty and was not written by this script"
: >"$out/observed-rust"
rm -rf "$out/build" "$out/correct" "$out/mutations"
mkdir -p "$out/build/base" "$out/build/misuse" "$out/mutations"
cp "$root/generated/rust/rust-toolchain.toml" "$out/"
cd "$out"

echo "== generate"
copy_exports "$out/build/base"
node "$root/codegen/main.ts" rust "$root/spec" "$out/build/base" >"$out/build/base/exchange.rs"
cmp "$root/generated/rust/src/exchange.rs" "$out/build/base/exchange.rs" ||
  fail "generated/rust/src/exchange.rs differs from the generator output"
node "$root/codegen/main.ts" program "$root/spec" "$out/build/base" >"$out/build/base/exchange.json"
cmp "$root/generated/program/exchange.json" "$out/build/base/exchange.json" ||
  fail "generated/program/exchange.json differs from the generator output"
node "$root/codegen/observe-rust.ts" program "$root/generated/program/exchange.json" \
  "$root/generated/rust/src/exchange.rs" >"$out/build/observer.rs"

echo "== observe"
prepare "$out/build/correct"
observe "$out/build/correct" "$out/correct"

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
    converted_identifier) code=E0277 ;;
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

for patch in "$root"/mutations/rust/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$out/build/$name"
  echo "== mutation $name"
  prepare "$dir"
  (cd "$dir" && GIT_CEILING_DIRECTORIES="$out/build" git apply "$patch")
  if cmp -s "$root/generated/rust/src/exchange.rs" "$dir/generated/rust/src/exchange.rs"; then
    fail "$name changed nothing"
  fi
  observe "$dir" "$out/mutations/$name"
done

echo "OK"
