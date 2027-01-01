#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

observe() {
  mkdir "$1/proof"
  cp "$root"/spec/*.lyr "$root"/conformance/*.lyr "$1/proof/"
  (cd "$1/runtime" && lyr check --dialect full main.lyr)
  (cd "$1/runtime" && lyr build --dialect full main.lyr --out table)
  "$1/runtime/table" >"$1/table.out"
  # A built program prints the value of main after its own output.
  [ "$(tail -n 1 "$1/table.out")" = 'value ()' ] || fail "unexpected last line from the table program"
  sed '$d' "$1/table.out" >"$1/proof/observed.lyr"
}

echo "== spec"
mkdir "$work/spec"
cp "$root"/spec/*.lyr "$work/spec/"
(cd "$work/spec" && lyr check --dependent redemption.lyr)

echo "== agreement"
mkdir "$work/base"
cp -R "$root/runtime" "$work/base/runtime"
observe "$work/base"
(cd "$work/base/proof" && lyr check --dependent agrees.lyr)

for patch in "$root"/mutations/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/$name"
  log="$dir/agrees.log"
  echo "== mutation $name"
  mkdir "$dir"
  cp -R "$root/runtime" "$dir/runtime"
  (cd "$dir" && git apply "$patch")
  if cmp -s "$root/runtime/redemption.lyr" "$dir/runtime/redemption.lyr"; then
    fail "$name changed nothing"
  fi
  observe "$dir"

  status=0
  (cd "$dir/proof" && lyr check --dependent agrees.lyr) >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the agreement check exited with $status"
  value='(redeem|report_replay|reject)'
  grep -Eq "^agrees\.lyr:.*error\[E37\] Argument type mismatch\. Expected \($value = $value\)" "$log" ||
    fail "$name: the agreement check failed for another reason"
  if grep 'error\[' "$log" | grep -qv 'error\[E37\]'; then
    fail "$name: the agreement check reported another error"
  fi
  echo "rejected: $name"
done

echo "OK"
