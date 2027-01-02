#!/bin/sh
set -eu

target=${1:?usage: sh scripts/check-observed.sh rust|blood DIR [correct|mutations|decision-mutations|rule-mutations] [I/N]}
shift
usage="usage: sh scripts/check-$target.sh DIR [correct|mutations|decision-mutations|rule-mutations] [I/N]"
root=$(cd "$(dirname "$0")/.." && pwd)
observed=$(cd "${1:?$usage}" && pwd)
part=${2:-all}
shard=${3:-1/1}
. "$root/scripts/check-cases.sh"
case $part in
  all | correct | mutations | decision-mutations | rule-mutations) ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
valid_shard "$shard" || {
  echo "$usage" >&2
  exit 2
}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

only_mismatches() {
  grep -q "error\[E3[78]\] .* mismatch" "$1" || return 1
  ! grep 'error\[' "$1" | grep -qv "error\[E3[78]\] .* mismatch"
}

complete() {
  [ -s "$1/cases.list" ] || fail "$1 has no proof modules"
  [ -s "$1/proofs.count" ] || fail "$1 has no proof count"
  total=0
  while read -r module; do
    [ -f "$1/$module.lyr" ] || fail "$1/$module.lyr is missing"
    count=$(grep -c '^let {pub} case_' "$1/$module.lyr") || fail "$1/$module.lyr has no proof"
    total=$((total + count))
  done <"$1/cases.list"
  [ "$total" -eq "$(cat "$1/proofs.count")" ] || fail "$1 has $total proofs, some are missing"
}

complete "$observed/correct"
cp -R "$observed/correct" "$work/correct"

case $part in
  all | correct)
    echo "== agreement"
    number=0
    checked=0
    while read -r module; do
      number=$((number + 1))
      in_shard "$number" "$shard" || continue
      check_cases "$work/correct" "$module" "$work/agreement.log" || {
        cat "$work/agreement.log"
        fail "$module does not agree"
      }
      checked=$((checked + 1))
    done <"$work/correct/cases.list"
    [ "$checked" -gt 0 ] || fail "no module was checked"
    echo "agreed: $checked of $number modules"
    ;;
esac

if [ "$part" != correct ]; then
  number=0
  checked=0
  for patch in "$root"/mutations/"$target"/*.patch; do
    number=$((number + 1))
    in_shard "$number" "$shard" || continue
    name=$(basename "$patch" .patch)
    case $part:$name in
      decision-mutations:rule-* | decision-mutations:apply-*) continue ;;
      rule-mutations:rule-* | rule-mutations:apply-*) ;;
      rule-mutations:*) continue ;;
    esac
    echo "== mutation $name"
    complete "$observed/mutations/$name"
    cmp -s "$observed/correct/cases.list" "$observed/mutations/$name/cases.list" ||
      fail "$name: the proof modules differ from the correct ones"
    dir="$work/$name"
    log="$work/$name.log"
    cp -R "$observed/mutations/$name" "$dir"

    rejected=
    while read -r module; do
      cmp -s "$work/correct/$module.lyr" "$dir/$module.lyr" && continue
      status=0
      check_cases "$dir" "$module" "$log" || status=$?
      [ "$status" -eq 0 ] && continue
      cat "$log"
      [ "$status" -eq 1 ] || fail "$name: the agreement check exited with $status"
      only_mismatches "$log" || fail "$name: the agreement check failed for another reason"
      rejected=$module
      break
    done <"$dir/cases.list"
    [ -n "$rejected" ] || fail "$name: the agreement check accepted the mutation"
    echo "rejected: $name ($rejected)"
    checked=$((checked + 1))
  done
  [ "$checked" -gt 0 ] || fail "no mutation was checked"
fi

echo "OK"
