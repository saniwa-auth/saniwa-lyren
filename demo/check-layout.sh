#!/bin/sh
set -eu

worker=${1:-$(cd "$(dirname "$0")" && pwd)/worker}
for dir in "$worker/plugins" "$worker/app"; do
  [ -d "$dir" ] || { echo "FAIL: $dir is missing" >&2; exit 1; }
done
rules="$worker/app/provider/domain/rules.ts"
for file in "$worker/app/index.ts" "$rules"; do
  [ -f "$file" ] || { echo "FAIL: $file is missing" >&2; exit 1; }
done
if grep -rnE --include='*.ts' "[\"'\`]\.\.?/([^\"'\`]*/)?contract/development(\.ts)?[\"'\`]" "$worker"; then
  echo "FAIL: the Worker connects only verified plugins, so nothing of it imports contract/development.ts" >&2
  exit 1
fi
if grep -rnE "[\"'\`]\.\.?/([^\"'\`]*/)?(app|generated)/" "$worker/plugins"; then
  echo "FAIL: the plugins import nothing of app/ or of either generated/" >&2
  exit 1
fi

imports=$(grep -rnoE "[\"'\`]\.\.?/([^\"'\`]*/)?generated/[^\"'\`]*" "$worker/app" || true)
if printf '%s\n' "$imports" | grep -vF "generated/typescript/" | grep -vF "$worker/app/index.ts:" | grep .; then
  echo "FAIL: only app/index.ts imports worker/generated/" >&2
  exit 1
fi
if printf '%s\n' "$imports" | grep -F "generated/typescript/" | grep -vF "$rules:"; then
  echo "FAIL: only app/provider/domain/rules.ts imports generated/typescript/" >&2
  exit 1
fi
