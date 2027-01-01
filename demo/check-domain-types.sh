#!/bin/sh
set -eu

dir=${1:-$(cd "$(dirname "$0")" && pwd)/lyren}
for module in "$dir/login.lyr" "$dir/grant.lyr"; do
  [ -f "$module" ] || { echo "FAIL: $module is missing" >&2; exit 1; }
done
if grep -nwE 'string|str|i64|u32|u8|bool' "$dir/login.lyr" "$dir/grant.lyr"; then
  echo "FAIL: the modules with states name only the types of their own values, see ids.lyr" >&2
  exit 1
fi
