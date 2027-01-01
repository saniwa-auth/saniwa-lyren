#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

cp "$root"/spec/*.lyr "$work/"
(cd "$work" && lyr check --dependent --export redemption.exp redemption.lyr) >&2
node "$root/codegen/main.ts" "$work/redemption.exp" spec/redemption.lyr
