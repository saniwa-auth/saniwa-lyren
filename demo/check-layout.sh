#!/bin/sh
set -eu

worker=${1:-$(cd "$(dirname "$0")" && pwd)/worker}
for dir in "$worker/plugins" "$worker/app"; do
  [ -d "$dir" ] || { echo "FAIL: $dir is missing" >&2; exit 1; }
done
[ -f "$worker/app/index.ts" ] || { echo "FAIL: $worker/app/index.ts is missing" >&2; exit 1; }
if grep -rnE "[\"'\`]\.\.?/([^\"'\`]*/)?(app|generated)/" "$worker/plugins"; then
  echo "FAIL: the plugins import nothing of app/ or generated/" >&2
  exit 1
fi

if grep -rnE "[\"'\`]\.\.?/([^\"'\`]*/)?generated/" "$worker/app" | grep -vF "$worker/app/index.ts:"; then
  echo "FAIL: only app/index.ts imports generated/" >&2
  exit 1
fi
