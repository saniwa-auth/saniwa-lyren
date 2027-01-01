#!/bin/sh
set -eu

cd "$(dirname "$0")"
home=${LEMMASCRIPT_HOME:?set LEMMASCRIPT_HOME to the LemmaScript toolchain}
export PATH="$home/dafny-4.11.0/dafny:$PATH" DOTNET_CLI_TELEMETRY_OPTOUT=1
rm -rf proofs
log=$(mktemp)
trap 'rm -f "$log"' EXIT
failed=0

# check <source> <verified> <errors> [<postcondition that must be reported>...]
check() {
  source=$1
  summary="Dafny program verifier finished with $2 verified, $3 error"
  shift 3
  timeout 150 node "$home/npm/node_modules/lemmascript/tools/dist/lsc.js" check --backend=dafny "$source" >"$log" 2>&1 || true
  cat "$log"
  ok=1
  grep -qF "$summary" "$log" || ok=0
  for condition in "$@"; do
    grep -qF "$condition" "$log" || ok=0
  done
  if [ "$ok" -eq 1 ]; then
    echo "as expected: $source"
  else
    echo "FAIL: $source"
    failed=1
  fi
}

no_write='ensures (!next(state).write?)'
earned='ensures (answer(resume(decode, state, response)).granted?'
check src/domain/plugins/conditional-update.ts 12 0
check src/domain/plugins/read-then-write.ts 3 2 "$no_write" "$earned"
check src/domain/plugins/reset-then-claim.ts 2 1 "$no_write"
check src/domain/plugins/reset-at-one-time.ts 3 1 "$no_write"
check src/domain/storage.ts 3 2 \
  'ensures (decodeOwner(reloadDropped(grant)) == grant)' \
  'ensures (decodeKept(reloadConstant(grant).record) == grant)'

[ "$failed" -eq 0 ] || exit 1
echo OK
