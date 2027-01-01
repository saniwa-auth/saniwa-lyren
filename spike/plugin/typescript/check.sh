#!/bin/sh
set -eu

cd "$(dirname "$0")"
timeout 120 node_modules/.bin/tsc -p tsconfig.json
timeout 300 node_modules/.bin/oxlint src tests
# A disable comment can switch off any rule, including one that would report it, so it is searched for as text.
if grep -rnE '(oxlint|eslint)-disable' src tests; then
  echo "lint disable comments are not allowed" >&2
  exit 1
fi
timeout 600 node --test --test-concurrency=2 tests/local-conditions.test.ts tests/receipt.test.ts \
  tests/admission.test.ts tests/types.test.ts tests/lint.test.ts
sh lemma.sh
