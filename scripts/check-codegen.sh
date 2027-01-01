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
  mkdir "$2/proof"
  cp "$root"/spec/*.lyr "$root/conformance/agrees.lyr" "$2/proof/"
  node "$root/codegen/table.ts" "$work/spec/redemption.exp" "$1" decide redemption \
    >"$2/proof/observed.lyr"
}

echo "== generate"
sh "$root/scripts/generate.sh" >"$work/redemption.ts"
cmp "$root/generated/typescript/redemption.ts" "$work/redemption.ts" ||
  fail "generated/typescript/redemption.ts differs from the generator output"

echo "== agreement"
mkdir "$work/spec" "$work/base"
cp "$root"/spec/*.lyr "$work/spec/"
(cd "$work/spec" && lyr check --dependent --export redemption.exp redemption.lyr)
observe "$root/generated/typescript/redemption.ts" "$work/base"
(cd "$work/base/proof" && lyr check --dependent agrees.lyr)

for patch in "$root"/mutations/typescript/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/$name"
  log="$dir/agrees.log"
  echo "== mutation $name"
  mkdir -p "$dir/generated"
  cp -R "$root/generated/typescript" "$dir/generated/typescript"
  cp "$root/package.json" "$dir/"
  (cd "$dir" && git apply "$patch")
  if cmp -s "$root/generated/typescript/redemption.ts" "$dir/generated/typescript/redemption.ts"; then
    fail "$name changed nothing"
  fi
  observe "$dir/generated/typescript/redemption.ts" "$dir"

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

for source in "$root"/codegen/unsupported/*.lyr; do
  name=$(basename "$source" .lyr)
  dir="$work/unsupported-$name"
  echo "== unsupported $name"
  expected=$(sed -n '1s|^// expect: ||p' "$source")
  [ -n "$expected" ] || fail "$name: the first line has no expectation"
  mkdir "$dir"
  cp "$source" "$dir/"
  (cd "$dir" && lyr check --dependent --export "$name.exp" "$name.lyr")

  status=0
  node "$root/codegen/main.ts" "$dir/$name.exp" "codegen/unsupported/$name.lyr" \
    >"$dir/out.ts" 2>"$dir/error.log" || status=$?
  cat "$dir/error.log"
  [ "$status" -eq 1 ] || fail "$name: the generator exited with $status"
  grep -qF -- "$expected" "$dir/error.log" || fail "$name: the generator failed for another reason"
  [ ! -s "$dir/out.ts" ] || fail "$name: the generator wrote output"
  echo "rejected: $name"
done

echo "OK"
