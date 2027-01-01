#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

export_representation() {
  node "$root/codegen/main.ts" modules "$1" "$2"
  for module in representation_fields representation_base; do
    (cd "$2" && lyr check --dependent --export "$module.exp" "$module.lyr")
  done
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

only_error() {
  grep -q "error\[$1\]" "$2" || return 1
  ! grep 'error\[' "$2" | grep -qv "error\[$1\]"
}

echo "== generate"
mkdir "$work/base"
sh "$root/scripts/generate.sh" "$work/base" >"$work/exchange.ts"
cmp "$root/generated/typescript/exchange.ts" "$work/exchange.ts" ||
  fail "generated/typescript/exchange.ts differs from the generator output"
cmp "$root/codegen/testdata/exchange.exp" "$work/base/representation_fields.exp" ||
  fail "codegen/testdata/exchange.exp differs from the export"
cmp "$root/codegen/testdata/standard.exp" "$work/base/representation_base.exp" ||
  fail "codegen/testdata/standard.exp differs from the export"

echo "== read-back proof"
node "$root/codegen/main.ts" readback "$root/spec" "$work/base"
(cd "$work/base" && lyr check --dependent readback.lyr)

for patch in "$root"/mutations/readback/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/readback-$name"
  log="$dir/proof.log"
  echo "== read-back mutation $name"
  case $name in
    swap-branches) lemma=same_issue_at ;;
    swap-field) lemma=same_exchange_with ;;
    change-reply) lemma=same_reply_for ;;
    *) fail "$name: no proof is expected to fail" ;;
  esac
  mkdir "$dir"
  cp "$work"/base/*.lyr "$dir/"
  (cd "$dir" && git apply "$patch")
  if cmp -s "$work/base/readback.lyr" "$dir/readback.lyr"; then
    fail "$name changed nothing"
  fi
  status=0
  (cd "$dir" && lyr check --dependent readback.lyr) >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the read-back proof exited with $status"
  only_error E38 "$log" || fail "$name: the read-back proof failed for another reason"
  line=$(sed -n 's/^readback\.lyr:\([0-9]*\):.*error\[E38\].*/\1/p' "$log" | head -n 1)
  [ -n "$line" ] || fail "$name: the error is outside readback.lyr"
  failed=$(awk -v n="$line" '/^let / { decl = $3 } NR == n { print decl }' "$dir/readback.lyr")
  [ "$failed" = "$lemma" ] || fail "$name: $failed failed instead of $lemma"
  echo "rejected: $name ($failed)"
done

echo "== agreement"
mkdir "$work/spec" "$work/table"
cp "$root"/spec/*.lyr "$work/spec/"
for module in settings redemption; do
  (cd "$work/spec" && lyr check --dependent --export "$module.exp" "$module.lyr")
done
observe "$root/generated/typescript/exchange.ts" "$work/table"
for module in agrees agrees_default agrees_choice; do
  (cd "$work/table/proof" && lyr check --dependent "$module.lyr")
done

for patch in "$root"/mutations/typescript/*.patch; do
  name=$(basename "$patch" .patch)
  case $name in
    rule-* | apply-*) continue ;;
  esac
  dir="$work/$name"
  log="$dir/agreement.log"
  echo "== mutation $name"
  mkdir -p "$dir/generated"
  cp -R "$root/generated/typescript" "$dir/generated/typescript"
  cp "$root/package.json" "$dir/"
  (cd "$dir" && git apply "$patch")
  if cmp -s "$root/generated/typescript/exchange.ts" "$dir/generated/typescript/exchange.ts"; then
    fail "$name changed nothing"
  fi
  observe "$dir/generated/typescript/exchange.ts" "$dir"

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
  mkdir "$dir" "$dir/spec" "$dir/work"
  cp "$root"/spec/*.lyr "$source" "$dir/spec/"
  export_representation "$dir/spec" "$dir/work"

  status=0
  node "$root/codegen/reject.ts" "$dir/spec" "$dir/work" "$name" \
    >"$dir/out.ts" 2>"$dir/error.log" || status=$?
  cat "$dir/error.log"
  [ "$status" -eq 1 ] || fail "$name: the generator exited with $status"
  grep -qF -- "$expected" "$dir/error.log" || fail "$name: the generator failed for another reason"
  [ ! -s "$dir/out.ts" ] || fail "$name: the generator wrote output"
  echo "rejected: $name"
done

sh "$root/scripts/check-codegen-rules.sh"

echo "OK"
