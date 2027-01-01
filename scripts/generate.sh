#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
target=typescript
case ${1:-} in
  typescript | rust | blood)
    target=$1
    shift
    ;;
esac
if [ "$#" -gt 0 ]; then
  work=$1
else
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
fi

node "$root/codegen/main.ts" modules "$root/spec" "$work"
for module in representation_fields representation_base; do
  (cd "$work" && lyr check --dependent --export "$module.exp" "$module.lyr") >&2
done
node "$root/codegen/main.ts" "$target" "$root/spec" "$work"
