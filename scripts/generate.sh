#!/bin/sh
set -eu

usage="usage: sh scripts/generate.sh OUT|--tar"
root=$(cd "$(dirname "$0")/.." && pwd)
if [ "$#" -ne 1 ]; then
  echo "$usage" >&2
  exit 2
fi
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
if [ "$1" = --tar ]; then
  out="$build/out"
else
  out=$1
fi
mkdir -p "$out/work" "$out/codegen/testdata" "$out/generated/typescript" \
  "$out/generated/rust/src" "$out/generated/blood" "$out/generated/program"
out=$(cd "$out" && pwd)
work="$out/work"

run() {
  program=$1
  shift
  "$build/main_$program" "$@"
}

export_module() {
  (cd "$work" && lyr check --dependent --export "$1.exp" "$1.lyr") >&2
}

echo "== build the generator" >&2
cp "$root"/codegen/lyren/*.lyr "$build/"
for name in modules lower typescript rust blood json readback; do
  (cd "$build" && lyr check --dialect full "main_$name.lyr") >&2
  (cd "$build" && lyr build --dialect full --memory 256 "main_$name.lyr" --out "main_$name") >&2
done

echo "== export" >&2
run modules "$root/spec" "$work"
for module in representation_fields representation_base redemption issue; do
  export_module "$module"
done
cp "$work/representation_fields.exp" "$out/codegen/testdata/exchange.exp"
cp "$work/representation_base.exp" "$out/codegen/testdata/standard.exp"
cp "$work/redemption.exp" "$out/codegen/testdata/redemption.exp"

echo "== generate" >&2
run lower "$work/representation_fields.exp" "$work/representation_base.exp" "$root/spec" >"$build/exchange.txt"
run typescript "$build/exchange.txt" >"$out/generated/typescript/exchange.ts"
run rust "$build/exchange.txt" >"$out/generated/rust/src/exchange.rs"
run blood "$build/exchange.txt" >"$out/generated/blood/exchange.blood"
run json "$build/exchange.txt" >"$out/generated/program/exchange.json"
for module in redemption issue; do
  run lower "$work/$module.exp" >"$build/$module.txt"
  run json "$build/$module.txt" >"$out/generated/program/$module.json"
done
run readback "$root/spec" "$work" "$build/exchange.txt"

if [ "$1" = --tar ]; then
  tar -C "$out" -cf - generated codegen
fi
