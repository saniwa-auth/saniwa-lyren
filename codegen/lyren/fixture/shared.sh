#!/bin/sh
set -eu
root=$(cd "$(dirname "$0")/../../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$root"/codegen/lyren/*.lyr "$root"/codegen/lyren/fixture/*.lyr "$work/"
(cd "$work" && lyr check --dialect full shared.lyr && lyr build --dialect full shared.lyr --out shared) >&2
"$work/shared"
