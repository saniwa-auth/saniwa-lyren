#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
typescript="$root/plugins/typescript"
contract="$typescript/contract"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

[ -f "$contract/storage.ts" ] || fail "there is no contract to check"

echo "== branded primitives"
found=$(find "$contract" -name '*.ts' ! -name '*.test.ts' ! -path "$contract/testing/*" \
  ! -name brand.ts ! -name conformance.ts \
  -exec grep -HnwE 'string|number|boolean' {} +) || true
[ -z "$found" ] || fail "a primitive type outside brand.ts:
$found"

echo "== generated rules"
found=$(find "$typescript" -name '*.ts' ! -path "$contract/rules.ts" \
  -exec grep -HnE "(from|import)[[:space:]]*\(?[[:space:]]*[\"'][^\"']*generated/" {} +) || true
[ -z "$found" ] || fail "only contract/rules.ts may import the generated rules:
$found"

echo "== portable sources"
found=$(find "$contract" -name '*.ts' ! -name '*.test.ts' ! -path "$contract/testing/*" \
  -exec grep -HnE "(from|import)[[:space:]]*\(?[[:space:]]*[\"']node:" {} +) || true
[ -z "$found" ] || fail "the contract must not import from node:
$found"

echo "== tests"
cd "$root"
pnpm test:plugins

echo "OK"
