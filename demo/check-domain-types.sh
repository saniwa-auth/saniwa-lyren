#!/bin/sh
set -eu

dir=${1:-$(cd "$(dirname "$0")" && pwd)/lyren}
for module in "$dir/login.lyr" "$dir/grant.lyr" "$dir/session.lyr" "$dir/signout.lyr" "$dir/throttle.lyr"; do
  [ -f "$module" ] || { echo "FAIL: $module is missing" >&2; exit 1; }
done
if grep -nwE 'string|str|i64|u32|u8|bool' "$dir/login.lyr" "$dir/grant.lyr" "$dir/session.lyr" "$dir/signout.lyr" "$dir/throttle.lyr"; then
  echo "FAIL: the modules with states name only the types of their own values, see ids.lyr" >&2
  exit 1
fi

domain=$(cd "$(dirname "$0")" && pwd)/worker/app/client/domain
provider=${4:-$(cd "$(dirname "$0")" && pwd)/worker/app/provider/domain}
[ -f "$provider/code.ts" ] || { echo "FAIL: $provider/code.ts is missing" >&2; exit 1; }
for states in "${2:-$domain/attempt.ts}" "${3:-$domain/session.ts}" "$provider"/*.ts; do
  [ "$states" != "$provider/brand.ts" ] || continue
  [ -f "$states" ] || { echo "FAIL: $states is missing" >&2; exit 1; }
  if grep -nwE 'string|number|boolean' "$states"; then
    echo "FAIL: the modules with states name only the types of their own values, see brand.ts" >&2
    exit 1
  fi
done
