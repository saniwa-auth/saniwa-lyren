#!/bin/sh
# Needs cargo, clippy, cargo-kani and git on PATH. Without SANIWA_LYREN_POSTGRES,
# also needs Docker, and starts its own postgres:16.
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
rust="$root/plugins/rust"
work=$(mktemp -d)
container=
export CARGO_BUILD_JOBS=4

cleanup() {
  [ -z "$container" ] || docker stop "$container" >/dev/null
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' INT TERM

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

start_postgres() {
  name=saniwa-lyren-plugin-pg
  tries=0
  while [ "$(docker ps --format '{{.Names}}' | grep -cE '^(saniwa-lyren-|lyren-)')" -ge 2 ]; do
    tries=$((tries + 1))
    [ "$tries" -lt 60 ] || fail "two check containers are still running"
    sleep 10
  done
  docker run -d --rm --name "$name" --cpus 1 --memory 1g -p 127.0.0.1::5432 \
    --tmpfs /var/lib/postgresql/data -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16 >/dev/null
  container=$name
  # The initialisation server does not listen on TCP, so a TCP answer means the real one is up.
  tries=0
  until docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres; do
    tries=$((tries + 1))
    [ "$tries" -lt 60 ] || fail "PostgreSQL did not start"
    sleep 1
  done
  port=$(docker port "$name" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')
  SANIWA_LYREN_POSTGRES="host=127.0.0.1 port=$port user=postgres dbname=postgres"
  export SANIWA_LYREN_POSTGRES
}

expect_failure() {
  expected=$1
  shift
  if "$@" >"$work/out" 2>&1; then
    cat "$work/out"
    fail "succeeded, but had to fail with: $expected"
  fi
  grep -qF "$expected" "$work/out" || {
    cat "$work/out"
    fail "failed for another reason than: $expected"
  }
  echo "rejected as expected: $expected"
}

[ -n "${SANIWA_LYREN_POSTGRES:-}" ] || start_postgres

echo "== verify"
sh "$root/scripts/verify-plugin.sh" "$rust/postgres"

echo "== development feature"
cd "$rust"
cargo clippy --locked -p saniwa-lyren-plugin --features development --all-targets -- -D warnings
cargo test --locked -p saniwa-lyren-plugin --features development --test development |
  tee "$work/out"
grep -q '^test an_unverified_storage_runs_the_same_host_flow \.\.\. ok$' "$work/out" ||
  fail "the unverified storage did not run"
cargo build --locked --release -p saniwa-lyren-plugin
expect_failure 'the `development` feature of saniwa-lyren-plugin requires debug assertions' \
  cargo build --locked --release -p saniwa-lyren-plugin --features development

mkdir -p "$work/probe/src"
cp "$rust/Cargo.lock" "$rust/rust-toolchain.toml" "$work/probe/"
cat >"$work/probe/Cargo.toml" <<MANIFEST
[package]
name = "probe"
version = "0.0.0"
edition = "2024"

[features]
development = ["saniwa-lyren-plugin/development"]

[dependencies]
saniwa-lyren-plugin = { path = "$rust/contract" }

[workspace]
MANIFEST
probe() {
  (cd "$work/probe" && CARGO_TARGET_DIR="$work/probe-target" cargo check "$@")
}
cat >"$work/probe/src/lib.rs" <<'SOURCE'
pub fn probe<S: saniwa_lyren_plugin::Storage>(storage: S) {
    let _ = saniwa_lyren_plugin::development::connect_unverified(storage);
}
SOURCE
expect_failure 'could not find `development` in `saniwa_lyren_plugin`' probe
probe --features development
cat >"$work/probe/src/lib.rs" <<'SOURCE'
use saniwa_lyren_plugin::development::connect_unverified;
use saniwa_lyren_plugin::{Provider, Storage};

pub fn probe<S: Storage>(storage: S) {
    let _ = Provider::<S>::new(connect_unverified(storage));
}
SOURCE
expect_failure 'error[E0308]: mismatched types' probe --features development

# The remaining checks change files, so they run on a copy that carries the record just written.
tree="$work/tree"
mkdir "$tree"
(cd "$root" && tar --exclude target -cf - plugins/rust generated/rust scripts/verify-plugin.sh) |
  (cd "$tree" && tar -xf -)
copy="$tree/plugins/rust"
record="$copy/postgres/verification.record"
export CARGO_TARGET_DIR="$work/target"
cp "$record" "$work/record"

connect() {
  (cd "$copy" &&
    cargo run --quiet --locked -p saniwa-lyren-plugin-postgres --example connect)
}
connects() {
  connect >"$work/out" 2>&1 || {
    cat "$work/out"
    fail "a verified build did not connect"
  }
  echo "connected: $1"
}

echo "== record"
connects "with the record"
rm "$record"
expect_failure 'not connected: there is no verification record' connect
cp "$work/record" "$record"
connects "with the record again"
echo '// changed after the verification' >>"$copy/postgres/src/lib.rs"
expect_failure 'not connected: the verification record is stale' connect
cp "$rust/postgres/src/lib.rs" "$copy/postgres/src/lib.rs"
connects "with the verified sources"
grep -v '^item conformance.sequential ' "$work/record" >"$record"
expect_failure 'not connected: the verification record does not contain a pass of conformance.sequential' \
  connect
cp "$work/record" "$record"
printf '\n[profile.release]\nopt-level = 1\n' >>"$copy/Cargo.toml"
expect_failure 'not connected: the verification record is stale' connect
cp "$rust/Cargo.toml" "$copy/Cargo.toml"
connects "with the verified workspace"
mkdir "$copy/postgres/.sql"
echo 'SELECT 1' >"$copy/postgres/.sql/find.sql"
expect_failure 'not connected: the verification record is stale' connect
rm -r "$copy/postgres/.sql"
connects "without the hidden file"
sed 's/^target .*/target other/' "$work/record" >"$record"
expect_failure 'not connected: the verification record was written on another target' connect
cp "$work/record" "$record"
sed 's/^storage .*/storage other::Storage/' "$work/record" >"$record"
expect_failure 'not connected: the verification record was written for another storage or codec type' \
  connect
cp "$work/record" "$record"

echo "== a contract other than the verified one"
expect_failure 'but it must be in the workspace of the verified contract' \
  sh "$root/scripts/verify-plugin.sh" "$copy/postgres"
[ ! -e "$record" ] || fail "the record survived a configuration outside the scope"
cp "$work/record" "$record"

restore() {
  cp "$rust"/postgres/src/*.rs "$copy/postgres/src/"
}
mutate() {
  restore
  (cd "$tree" && git apply "$copy/mutations/$1.patch")
}

echo "== a failed verification removes the record"
mutate revoke-does-nothing
expect_failure 'violated: [' sh "$tree/scripts/verify-plugin.sh" "$copy/postgres"
[ ! -e "$record" ] || fail "the record survived a failed verification"
expect_failure 'not connected: there is no verification record' connect

for patch in "$rust"/mutations/*.patch; do
  name=$(basename "$patch" .patch)
  target=conformance failing=
  case $name in
    unlocked-create-tables) checks= codec=passes target=operation failing=concurrent_create_tables ;;
    truncate-at-nul) checks="identifiers" codec=passes ;;
    # Called one at a time, reading and then updating behaves like a conditional update.
    read-then-update) checks="concurrent_exchange replay_during_exchange" codec=passes ;;
    drop-unused-condition)
      checks="operations concurrent_exchange replay_during_exchange" codec=passes ;;
    split-transaction) checks="operations" codec=passes ;;
    fixed-challenge | fixed-expiry | fixed-kind | fixed-version)
      checks="sequential expiry_and_reread" codec=fails ;;
    revoke-does-nothing)
      checks="operations sequential concurrent_exchange replay_during_exchange" codec=passes ;;
    *) fail "$name: no check is expected to fail" ;;
  esac
  echo "== violation $name"
  mutate "$name"
  log="$work/$name.log"
  if (cd "$copy" && cargo test --locked -p saniwa-lyren-plugin-postgres --test "$target" \
    -- --nocapture) >"$log" 2>&1; then
    cat "$log"
    fail "$name: the $target tests passed"
  fi
  if [ -n "$failing" ]; then
    grep -qx "    $failing" "$log" || {
      cat "$log"
      fail "$name: $failing did not fail"
    }
  else
    grep -E 'conformance\.[a-z_]+: ' "$log" || {
      cat "$log"
      fail "$name: the conformance tests did not run"
    }
  fi
  for check in $checks; do
    grep -Eq "conformance\.$check: [1-9][0-9]* of " "$log" || fail "$name: $check accepted it"
  done
  if [ "$codec" = fails ]; then
    expect_failure 'VERIFICATION:- FAILED' sh -c \
      "cd '$copy' && cargo kani -p saniwa-lyren-plugin-postgres --output-format terse"
  fi
  echo "detected: $name"
done

echo "OK"
