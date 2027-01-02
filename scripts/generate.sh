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
if [ "$target" != blood ]; then
  node "$root/codegen/main.ts" "$target" "$root/spec" "$work"
  exit
fi

mkdir -p "$work/lyren"
cp "$root"/codegen/lyren/*.lyr "$work/lyren/"
for entry in main_lower main_blood; do
  (cd "$work/lyren" && lyr build --dialect full --memory 256 "$entry.lyr" --out "$entry") >&2
done
"$work/lyren/main_lower" "$work/representation_fields.exp" "$work/representation_base.exp" >"$work/program.txt"
"$work/lyren/main_blood" "$work/program.txt"
