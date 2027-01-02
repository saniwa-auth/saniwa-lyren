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

proved() {
  sed -n 's/^let {pub} same_\([a-z0-9_]*\) .*/\1/p' "$1"
}

only_error() {
  grep -q "error\[$1\]" "$2" || return 1
  ! grep 'error\[' "$2" | grep -qv "error\[$1\]"
}

echo "== generate"
sh "$root/scripts/generate.sh" "$work/base"
written="codegen/testdata/exchange.exp
codegen/testdata/redemption.exp
codegen/testdata/standard.exp
generated/blood/exchange.blood
generated/program/exchange.json
generated/program/issue.json
generated/program/redemption.json
generated/rust/src/exchange.rs
generated/typescript/exchange.ts"
found=$(cd "$work/base" && find generated codegen -type f | LC_ALL=C sort)
[ "$found" = "$written" ] || fail "generate.sh wrote other files: $found"
for file in $written; do
  cmp "$root/$file" "$work/base/$file" || fail "$file differs from the generator output"
done

echo "== read-back proof"
node -e '
  const { declarations } = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
  for (const { kind, name } of declarations) {
    if (kind === "function" || kind === "constant") console.log(name);
  }
' "$root/generated/program/exchange.json" >"$work/declared"
[ -s "$work/declared" ] || fail "exchange.json declares no function or constant"
proved "$work/base/work/readback.lyr" >"$work/proved"
diff "$work/declared" "$work/proved" ||
  fail "the read-back does not prove every function and constant of exchange.json"
echo "proved: $(wc -l <"$work/proved") functions and constants"
(cd "$work/base/work" && lyr check --dependent readback.lyr)

for mutation in "$root"/mutations/readback/*.json; do
  name=$(basename "$mutation" .json)
  dir="$work/readback-$name"
  log="$dir/proof.log"
  echo "== read-back mutation $name"
  case $name in
    swap-branches) lemma=same_issue_at ;;
    swap-field) lemma=same_exchange_with ;;
    change-reply) lemma=same_reply_for ;;
    drop-lifetime) lemma=same_check_lifetime ;;
    drop-declaration) lemma= ;;
    *) fail "$name: no proof is expected to fail" ;;
  esac
  mkdir "$dir"
  cp "$work"/base/work/*.lyr "$dir/"
  node "$root/codegen/mutate-readback.ts" "$mutation" "$dir/readback.lyr" ||
    fail "$name: the mutation does not apply"
  if cmp -s "$work/base/work/readback.lyr" "$dir/readback.lyr"; then
    fail "$name changed nothing"
  fi
  status=0
  (cd "$dir" && lyr check --dependent readback.lyr) >"$log" 2>&1 || status=$?
  cat "$log"
  if [ "$name" = drop-declaration ]; then
    [ "$status" -eq 0 ] || fail "$name: the remaining read-back proofs exited with $status"
    proved "$dir/readback.lyr" >"$dir/proved"
    missing=$(diff "$work/declared" "$dir/proved") && fail "$name: no proof is missing"
    [ "$(echo "$missing" | sed -n 's/^[<>] //p')" = initial ] ||
      fail "$name: other proofs differ: $missing"
    echo "rejected: $name (initial)"
    continue
  fi
  [ "$status" -eq 1 ] || fail "$name: the read-back proof exited with $status"
  only_error E38 "$log" || fail "$name: the read-back proof failed for another reason"
  line=$(sed -n 's/^readback\.lyr:\([0-9]*\):.*error\[E38\].*/\1/p' "$log" | head -n 1)
  [ -n "$line" ] || fail "$name: the error is outside readback.lyr"
  failed=$(awk -v n="$line" '/^let / { decl = $3 } NR == n { print decl }' "$dir/readback.lyr")
  [ "$failed" = "$lemma" ] || fail "$name: $failed failed instead of $lemma"
  echo "rejected: $name ($failed)"
done

echo "== agreement"
mkdir "$work/table"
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

echo "OK"
