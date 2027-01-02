#!/bin/sh
set -eu
root=$(cd "$(dirname "$0")/../../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$root"/codegen/lyren/*.lyr "$root"/codegen/lyren/fixture/*.lyr "$work/"
(cd "$work" && lyr build --dialect full dump.lyr --out dump >&2)
"$work/dump"
