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
  cp "$root"/spec/*.lyr "$root"/conformance/*.lyr "$root/codegen/agrees_check_redirect.lyr" \
    "$root/codegen/agrees_check_client.lyr" "$root/codegen/agrees_check_verifier.lyr" \
    "$root/codegen/agrees_check_issue.lyr" "$2/proof/"
  node "$root/codegen/table.ts" "$1" \
    --spec "redemption=$root/generated/program/redemption.json" \
    --spec "issue=$root/generated/program/issue.json" \
    decide=observed \
    check_redirect=observed_check_redirect \
    check_client=observed_check_client \
    check_absent_pair=observed_check_absent_pair \
    check_verifier=observed_check_verifier \
    check_issue=observed_check_issue \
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
node "$root/codegen/main.ts" rust "$root/spec" "$work/base" >"$work/exchange.rs"
cmp "$root/generated/rust/src/exchange.rs" "$work/exchange.rs" ||
  fail "generated/rust/src/exchange.rs differs from the generator output"
mkdir "$work/blood"
sh "$root/scripts/generate.sh" blood "$work/blood" >"$work/exchange.blood"
cmp "$root/generated/blood/exchange.blood" "$work/exchange.blood" ||
  fail "generated/blood/exchange.blood differs from the generator output"
cmp "$root/codegen/testdata/exchange.exp" "$work/base/representation_fields.exp" ||
  fail "codegen/testdata/exchange.exp differs from the export"
cmp "$root/codegen/testdata/standard.exp" "$work/base/representation_base.exp" ||
  fail "codegen/testdata/standard.exp differs from the export"
node "$root/codegen/main.ts" program "$root/spec" "$work/base" >"$work/exchange.json"
cmp "$root/generated/program/exchange.json" "$work/exchange.json" ||
  fail "generated/program/exchange.json differs from the generator output"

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
for module in redemption issue; do
  (cd "$work/spec" && lyr check --dependent --export "$module.exp" "$module.lyr")
  node "$root/codegen/main.ts" standalone "$work/spec/$module.exp" >"$work/$module.json"
  cmp "$root/generated/program/$module.json" "$work/$module.json" ||
    fail "generated/program/$module.json differs from the generator output"
done
observe "$root/generated/typescript/exchange.ts" "$work/table"
(cd "$work/table/proof" && lyr check --dependent agrees.lyr)
(cd "$work/table/proof" && lyr check --dependent agrees_check_redirect.lyr)
(cd "$work/table/proof" && lyr check --dependent agrees_check_client.lyr)
(cd "$work/table/proof" && lyr check --dependent agrees_check_verifier.lyr)
(cd "$work/table/proof" && lyr check --dependent agrees_check_issue.lyr)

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
    accept-omitted-redirect)
      proof=agrees_check_redirect
      value='(redirect_allowed|redirect_mismatch|redirect_missing)'
      ;;
    accept-confidential-client-without-credentials)
      proof=agrees_check_client
      value='(client_accepted|client_rejected)'
      ;;
    accept-public-client-without-pkce | accept-missing-verifier)
      proof=agrees_check_verifier
      value='(verifier_allowed|verifier_mismatch|verifier_unpaired)'
      ;;
    accept-issue-without-challenge)
      proof=agrees_check_issue
      value='(issue_allowed|challenge_missing)'
      ;;
    *)
      proof=agrees
      value='(redeem|report_replay|reject_client|reject_grant|reject_request)'
      ;;
  esac
  status=0
  (cd "$dir/proof" && lyr check --dependent "$proof.lyr") >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the agreement check exited with $status"
  grep -Eq "^$proof\.lyr:.*error\[E37\] .* mismatch\. Expected \($value = $value\)" "$log" ||
    fail "$name: the agreement check failed for another reason"
  only_error E37 "$log" || fail "$name: the agreement check reported another error"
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

echo "OK"
