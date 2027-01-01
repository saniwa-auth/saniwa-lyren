#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# Builds a program in the directory of its sources and writes what it prints to a file.
emit() {
  (cd "$1" && lyr check --dialect full "$2.lyr")
  (cd "$1" && lyr build --dialect full "$2.lyr" --out "$2")
  "$1/$2" >"$1/$2.out"
  # A built program prints the value of main after its own output.
  [ "$(tail -n 1 "$1/$2.out")" = 'value ()' ] || fail "unexpected last line from the $2 program"
  sed '$d' "$1/$2.out" >"$3"
}

observe() {
  mkdir "$1/proof"
  cp "$root"/spec/*.lyr "$root"/conformance/*.lyr "$1/proof/"
  emit "$1/runtime" main "$1/proof/observed.lyr"
}

# A capacity error, or a failure without a message, does not count as a detection.
only_error() {
  grep -q "error\[$1\]" "$2" || return 1
  ! grep 'error\[' "$2" | grep -qv "error\[$1\]"
}

echo "== spec"
mkdir "$work/spec"
cp "$root"/spec/*.lyr "$work/spec/"
for module in "$work"/spec/*.lyr; do
  (cd "$work/spec" && lyr check --dependent "${module##*/}")
done

echo "== agreement"
mkdir "$work/base"
cp -R "$root/runtime" "$work/base/runtime"
observe "$work/base"
(cd "$work/base/proof" && lyr check --dependent agrees.lyr)
(cd "$work/base/proof" && lyr check --dependent agrees_default.lyr)

echo "== proofs"
mkdir "$work/proofs"
cp "$root"/spec/*.lyr "$root"/proofs/*.lyr "$work/proofs/"
for module in "$root"/proofs/*.lyr; do
  echo "proof ${module##*/}"
  (cd "$work/proofs" && lyr check --dependent "${module##*/}")
done

echo "== setting texts"
(cd "$work/base/runtime" && lyr check --dialect full settings_text.lyr)
emit "$work/base/runtime" evidence "$work/cited"
(cd "$work/proofs" && awk '$0 == "// evidence" { n++; next } { print > ("evidence_" n ".lyr") }' "$work/cited")
[ -f "$work/proofs/evidence_1.lyr" ] || fail "the setting texts cite no theorem"
for module in "$work"/proofs/evidence_*.lyr; do
  cat "$module"
  (cd "$work/proofs" && lyr check --dependent "${module##*/}") || fail "a cited theorem does not check"
done

for patch in "$root"/mutations/runtime/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/runtime-$name"
  log="$dir/agrees.log"
  echo "== runtime mutation $name"
  mkdir "$dir"
  cp -R "$root/runtime" "$dir/runtime"
  (cd "$dir" && git apply "$patch")
  if diff -r -q "$root/runtime" "$dir/runtime" >/dev/null; then
    fail "$name changed nothing"
  fi
  observe "$dir"

  module=agrees code=E37
  value='(redeem|report_replay|reject_client|reject_grant)'
  if [ "$name" = revoke-by-default ]; then
    module=agrees_default code=E38
    value='settings_of (reject_only|revoke_tokens)'
  fi
  status=0
  (cd "$dir/proof" && lyr check --dependent "$module.lyr") >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the agreement check exited with $status"
  grep -Eq "^$module\.lyr:.*error\[$code\] .* mismatch\. Expected \($value = $value\)" "$log" ||
    fail "$name: the agreement check failed for another reason"
  only_error "$code" "$log" || fail "$name: the agreement check reported another error"
  echo "rejected: $name"
done

for patch in "$root"/mutations/spec/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/spec-$name"
  log="$dir/proof.log"
  echo "== spec mutation $name"
  case $name in
    redeem-used-code) module=any_setting file=reachable lemma=used_never_redeems ;;
    keep-token-on-replay) module=any_setting file=reachable lemma=keeps_replay ;;
    accept-replay) module=replies file=replies lemma=accepted_only_redeems ;;
    replay-before-value-checks) module=owner_mismatch file=owner_mismatch lemma=wrong_verifier_rejects ;;
    *) fail "$name: no lemma is expected to fail" ;;
  esac
  mkdir "$dir"
  cp -R "$root/spec" "$dir/spec"
  (cd "$dir" && git apply "$patch")
  if diff -r -q "$root/spec" "$dir/spec" >/dev/null; then
    fail "$name changed nothing"
  fi
  mkdir "$dir/check"
  cp "$dir"/spec/*.lyr "$root"/proofs/*.lyr "$dir/check/"
  cp "$root/mutations/spec/$name.lyr" "$dir/check/counterexample.lyr"

  status=0
  (cd "$dir/check" && lyr check --dependent "$module.lyr") >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the proof check exited with $status"
  only_error E37 "$log" || fail "$name: the proof check failed for another reason"
  line=$(sed -n "s/^$file\.lyr:\([0-9]*\):.*error\[E37\].*/\1/p" "$log" | head -n 1)
  [ -n "$line" ] || fail "$name: the error is outside $file.lyr"
  failed=$(awk -v n="$line" '/^let / { decl = $2 == "{pub}" ? $3 : $2 } NR == n { print decl }' \
    "$dir/check/$file.lyr")
  [ "$failed" = "$lemma" ] || fail "$name: $failed failed instead of $lemma"
  echo "rejected: $name ($failed)"
  (cd "$dir/check" && lyr check --dependent counterexample.lyr) ||
    fail "$name: the counterexample does not check"
  echo "counterexample holds: $name"
done

echo "OK"
