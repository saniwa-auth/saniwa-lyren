#!/bin/sh
set -eu

usage="usage: sh scripts/check-codegen-rules.sh [correct|mutations] [I/N]"
root=$(cd "$(dirname "$0")/.." && pwd)
part=${1:-all}
shard=${2:-1/1}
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

observe() {
  node "$root/codegen/observe.ts" "$root/spec" "$root/generated/program/exchange.json" "$1" "$2" \
    >"$1/cases.list"
}

mkdir "$work/base"
cp "$root"/spec/*.lyr "$work/base/"

echo "== observe"
observe "$work/base" "$root/generated/typescript/exchange.ts"

if [ "$part" != mutations ]; then
  echo "== agreement"
  number=0
  checked=0
  while read -r module; do
    number=$((number + 1))
    in_shard "$number" "$shard" || continue
    check_cases "$work/base" "$module" "$work/agreement.log" || {
      cat "$work/agreement.log"
      fail "$module does not agree"
    }
    checked=$((checked + 1))
  done <"$work/base/cases.list"
  [ "$checked" -gt 0 ] || fail "no module was checked"
  echo "agreed: $checked of $number modules"
fi

if [ "$part" != correct ]; then
  number=0
  checked=0
  for patch in "$root"/mutations/typescript/rule-*.patch "$root"/mutations/typescript/apply-*.patch; do
    number=$((number + 1))
    in_shard "$number" "$shard" || continue
    checked=$((checked + 1))
    name=$(basename "$patch" .patch)
    dir="$work/$name"
    log="$dir/agreement.log"
    echo "== mutation $name"
    mkdir -p "$dir/generated" "$dir/work"
    cp -R "$root/generated/typescript" "$dir/generated/typescript"
    cp "$root/package.json" "$dir/"
    (cd "$dir" && git apply "$patch")
    if cmp -s "$root/generated/typescript/exchange.ts" "$dir/generated/typescript/exchange.ts"; then
      fail "$name changed nothing"
    fi
    cp "$root"/spec/*.lyr "$dir/work/"
    observe "$dir/work" "$dir/generated/typescript/exchange.ts"

    rejected=
    while read -r module; do
      cmp -s "$work/base/$module.lyr" "$dir/work/$module.lyr" && continue
      status=0
      check_cases "$dir/work" "$module" "$log" || status=$?
      [ "$status" -eq 0 ] && continue
      cat "$log"
      [ "$status" -eq 1 ] || fail "$name: the agreement check exited with $status"
      only_mismatches "$log" || fail "$name: the agreement check failed for another reason"
      rejected=$module
      break
    done <"$dir/work/cases.list"
    [ -n "$rejected" ] || fail "$name: the agreement check accepted the mutation"
    echo "rejected: $name ($rejected)"
  done
  [ "$checked" -gt 0 ] || fail "no mutation was checked"
  echo "checked: $checked of $number mutations"
fi

echo "OK"
