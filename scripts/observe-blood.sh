#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
usage="usage: sh scripts/observe-blood.sh OUT [correct|mutations] [I/N]"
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
target=blood
. "$root/scripts/observe-common.sh"
. "$root/toolchain/blood.lock"

run_blood() {
  HOME="$home" BLOOD_CACHE_DIR="$home/cache/blood" XDG_CACHE_HOME="$home/cache" \
    BLOOD_OFFLINE=1 BLOOD_JOBS="${BLOOD_JOBS:-2}" "$blood" "$@"
}

workspace() {
  mkdir -p "$1/generated/blood" "$1/$2"
  cp "$root/generated/blood/package.blood" "$root/generated/blood/exchange.blood" "$1/generated/blood/"
  printf 'Workspace {\n    members: ["generated/blood", "%s"]\n}\n' "$2" >"$1/workspace.blood"
}

prepare() {
  workspace "$1" observer
  cp "$out/build/observer.blood" "$1/observer/main.blood"
  cat >"$1/observer/package.blood" <<'BLOOD'
Package {
    name: "observer"
    entry: "observer.main"
    deps: [Dep { name: "saniwa_oauth" }]
}
BLOOD
}

run_observer() {
  (cd "$1" && run_blood build observer.main "--$2" -o "$1/observer-$2") >"$1/build-$2.log" 2>&1 || {
    cat "$1/build-$2.log"
    fail "the $2 build of the observer of $1 failed"
  }
  "$1/observer-$2" >"$1/observed-$2.txt" || fail "the $2 observer of $1 failed"
}

observe() {
  run_observer "$1" dev
  prove "$1/observed-dev.txt" "$2"
  rm -rf "$1/observer-dev"
}

blood=$(command -v blood) || fail "blood is not on PATH"
claim_output
home=$(mktemp -d)
trap 'rm -rf "$home"' EXIT
case $(run_blood --version) in
  "blood $BLOOD_VERSION "*) ;;
  *) fail "blood $BLOOD_VERSION is required" ;;
esac

write_observer generated/blood/exchange.blood observer.blood

echo "== observe"
prepare "$out/build/correct"
observe "$out/build/correct" "$out/correct"

# A part for mutations only observes, and the correct part makes the other checks.
if [ "$part" != mutations ]; then
  echo "== release"
  run_observer "$out/build/correct" release
  cmp "$out/build/correct/observed-dev.txt" "$out/build/correct/observed-release.txt" ||
    fail "the dev and release observers disagree"

  echo "== misuse"
  compile() {
    dir="$out/build/misuse/$1"
    workspace "$dir" consumer
    cp "$root/codegen/misuse/$1.blood" "$dir/consumer/usage.blood"
    cat >"$dir/consumer/package.blood" <<'BLOOD'
Package {
    name: "consumer"
    deps: [Dep { name: "saniwa_oauth" }]
}
BLOOD
    (cd "$dir" && run_blood check)
  }
  compile accepted >"$out/build/misuse/accepted.log" 2>&1 || {
    cat "$out/build/misuse/accepted.log"
    fail "the correct use does not compile"
  }
  for source in "$root"/codegen/misuse/*.blood; do
    name=$(basename "$source" .blood)
    case $name in
      accepted) continue ;;
      code_as_client | client_as_code | token_as_code | tokens_read_by_code) code=type_mismatch ;;
      string_as_client | number_as_time | converted_identifier) code=type_mismatch ;;
      token_as_session | session_as_token | time_as_duration | duration_as_time) code=type_mismatch ;;
      user_as_client | login_as_session | login_as_logout | browser_as_login | mixed_numbers) code=type_mismatch ;;
      nonce_as_code) code=type_mismatch ;;
      count_as_time | time_as_count | number_as_count | round_as_count) code=type_mismatch ;;
      source_as_pair | code_as_source) code=type_mismatch ;;
      matched_counts) code=trait_impl ;;
      matched_times) code=trait_impl ;;
      read_identifier_field | read_time_field) code=sealed_field_read ;;
      built_identifier | forged_namespace) code=privacy_violation ;;
      *) fail "$name: no error is expected" ;;
    esac
    log="$out/build/misuse/$name.log"
    status=0
    compile "$name" >"$log" 2>&1 || status=$?
    [ "$status" -eq 1 ] || {
      cat "$log"
      fail "$name: blood exited with $status"
    }
    [ "$(grep -c '^\[[a-z]*\] rejected ' "$log")" -eq 1 ] &&
      grep -q "^\[check\] rejected $code:" "$log" || {
      cat "$log"
      fail "$name: blood did not report only $code"
    }
    echo "rejected: $name ($code)"
  done
fi

[ "$part" = correct ] || observe_mutations generated/blood/exchange.blood "$shard"

echo "OK"
