#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/../.." && pwd)
src="$root/spike/plugin/lyren"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$src"/*.lyr "$src"/rejected/*.lyr "$work/"
cd "$work"
failed=0

check() {
  start=$(date +%s%N)
  status=0
  lyr check --dependent "$1" >log 2>&1 || status=$?
  cat log
  ms=$((($(date +%s%N) - start) / 1000000))
  echo "$1 exit=$status ms=$ms bytes=$(wc -c <"$1")"
}

for module in "$src"/*.lyr; do
  check "${module##*/}"
  [ "$status" -eq 0 ] || failed=1
done

for module in "$src"/rejected/*.lyr; do
  name=${module##*/}
  case $name in
    read_then_write_disciplined.lyr)
      expected='error[E37] Argument type mismatch. Expected (0 = 1), found (1 = 1).' ;;
    lossy_round_trip.lyr)
      expected='error[E38] Declared result mismatch. Expected ((g.0, 0) = g), found ((g.0, 0) = (g.0, 0)).' ;;
    *)
      echo "FAIL: $name has no expected diagnostic"
      failed=1
      continue ;;
  esac
  check "$name"
  if [ "$status" -eq 1 ] && grep -qF "$expected" log && [ "$(grep -c 'error\[' log)" -eq 1 ]; then
    echo "rejected: $name"
  else
    echo "FAIL: $name was not rejected for the expected reason"
    failed=1
  fi
done

[ "$failed" -eq 0 ] || exit 1
echo OK
