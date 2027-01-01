#!/bin/sh
set -eu

dist=$(cd "${LYREN_DIST:?set LYREN_DIST to the unpacked toolchain}" && pwd)
src=$(cd "$(dirname "$0")" && pwd)
[ "$#" -gt 0 ] || set -- sh check.sh

running=$(docker ps --format '{{.Names}}' | grep -cE '^(saniwa-)?lyren-' || true)
if [ "$running" -ge 2 ]; then
  echo "$running check containers are running; try later" >&2
  exit 75
fi

exec docker run --rm --name saniwa-lyren-plugin-tx --platform linux/amd64 --network none \
  --cpus 1 --memory 2g --cap-drop ALL --security-opt no-new-privileges \
  -v "$src:/work:ro" -v "$dist:/opt/lyr:ro" -w /work \
  "${LYREN_IMAGE:-buildpack-deps:bookworm-scm}" \
  timeout 170 sh -c 'PATH=/opt/lyr:$PATH exec "$@"' sh "$@"
