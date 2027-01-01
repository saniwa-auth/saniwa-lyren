#!/bin/sh
set -eu

dist=$(cd "${LYREN_DIST:?set LYREN_DIST to the unpacked toolchain}" && pwd)
root=$(cd "$(dirname "$0")/.." && pwd)
[ "$#" -gt 0 ] || set -- sh scripts/check.sh

exec docker run --rm --name "${LYREN_CONTAINER:-saniwa-lyren-check}" --platform linux/amd64 --network none \
  --cpus 1 --memory 2g --cap-drop ALL --security-opt no-new-privileges \
  -v "$root:/work:ro" -v "$dist:/opt/lyr:ro" -w /work \
  "${LYREN_IMAGE:-buildpack-deps:bookworm-scm}" \
  timeout 170 sh -c 'PATH=/opt/lyr:$PATH exec "$@"' sh "$@"
