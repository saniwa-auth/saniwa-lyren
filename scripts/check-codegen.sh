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
  cp "$root"/spec/*.lyr "$root"/conformance/*.lyr "$2/proof/"
  node "$root/codegen/table.ts" "$1" \
    --spec "settings=$work/spec/settings.exp" \
    --spec "redemption=$work/spec/redemption.exp" \
    decide=observed \
    default_settings=observed_default \
    on_other_client_replay=observed_choice \
    >"$2/proof/observed.lyr"
}

# A capacity error, or a failure without a message, does not count as a detection.
only_error() {
  grep -q "error\[$1\]" "$2" || return 1
  ! grep 'error\[' "$2" | grep -qv "error\[$1\]"
}

echo "== generate"
sh "$root/scripts/generate.sh" >"$work/redemption.ts"
cmp "$root/generated/typescript/redemption.ts" "$work/redemption.ts" ||
  fail "generated/typescript/redemption.ts differs from the generator output"

echo "== agreement"
mkdir "$work/spec" "$work/base"
cp "$root"/spec/*.lyr "$work/spec/"
for module in settings redemption; do
  (cd "$work/spec" && lyr check --dependent --export "$module.exp" "$module.lyr")
done
observe "$root/generated/typescript/redemption.ts" "$work/base"
for module in agrees agrees_default agrees_choice; do
  (cd "$work/base/proof" && lyr check --dependent "$module.lyr")
done

for patch in "$root"/mutations/typescript/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/$name"
  log="$dir/agreement.log"
  echo "== mutation $name"
  mkdir -p "$dir/generated"
  cp -R "$root/generated/typescript" "$dir/generated/typescript"
  cp "$root/package.json" "$dir/"
  (cd "$dir" && git apply "$patch")
  if cmp -s "$root/generated/typescript/redemption.ts" "$dir/generated/typescript/redemption.ts"; then
    fail "$name changed nothing"
  fi
  observe "$dir/generated/typescript/redemption.ts" "$dir"

  case $name in
    revoke-by-default)
      module=agrees_default code=E38
      value='settings_of (reject_only|revoke_tokens)'
      ;;
    swap-setting-choice)
      module=agrees_choice code=E37
      value='(reject_only|revoke_tokens)'
      ;;
    *)
      module=agrees code=E37
      value='(redeem|report_replay|reject_client|reject_grant)'
      ;;
  esac
  status=0
  (cd "$dir/proof" && lyr check --dependent "$module.lyr") >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the agreement check exited with $status"
  grep -Eq "^$module\.lyr:.*error\[$code\] .* mismatch\. Expected \($value = $value\)" "$log" ||
    fail "$name: the agreement check failed for another reason"
  only_error "$code" "$log" || fail "$name: the agreement check reported another error"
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
