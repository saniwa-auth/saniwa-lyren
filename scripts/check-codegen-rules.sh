#!/bin/sh
set -eu

usage="usage: sh scripts/check-codegen-rules.sh [correct|mutations]"
root=$(cd "$(dirname "$0")/.." && pwd)
part=${1:-all}
case $part in
  all | correct | mutations) ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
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

echo "== generate"
mkdir "$work/base"
sh "$root/scripts/generate.sh" "$work/base" >"$work/exchange.ts"
cmp "$root/generated/typescript/exchange.ts" "$work/exchange.ts" ||
  fail "generated/typescript/exchange.ts differs from the generator output"
node "$root/codegen/main.ts" program "$root/spec" "$work/base" >"$work/exchange.json"
cmp "$root/generated/program/exchange.json" "$work/exchange.json" ||
  fail "generated/program/exchange.json differs from the generator output"

echo "== observe"
observe "$work/base" "$root/generated/typescript/exchange.ts"

if [ "$part" != mutations ]; then
  echo "== agreement"
  while read -r module; do
    (cd "$work/base" && lyr check --dependent "$module.lyr") || fail "$module does not agree"
  done <"$work/base/cases.list"
fi

if [ "$part" != correct ]; then
  for patch in "$root"/mutations/typescript/rule-*.patch "$root"/mutations/typescript/apply-*.patch; do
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
      (cd "$dir/work" && lyr check --dependent "$module.lyr") >"$log" 2>&1 || status=$?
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
fi

echo "OK"
