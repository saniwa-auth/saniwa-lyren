#!/bin/sh
set -eu

src=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$src"/*.lyr "$work/"
cd "$work"
failed=0

for module in model.lyr separate.lyr invariant.lyr safety.lyr once.lyr; do
  start=$(date +%s%N)
  status=0
  lyr check --dependent "$module" >log 2>&1 || status=$?
  cat log
  ms=$((($(date +%s%N) - start) / 1000000))
  echo "$module exit=$status ms=$ms bytes=$(wc -c <"$module")"
  [ "$status" -eq 0 ] || failed=1
done

[ "$failed" -eq 0 ] || exit 1
echo OK
