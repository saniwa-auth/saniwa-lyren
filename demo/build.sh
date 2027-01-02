#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
out="$root/demo/worker/generated"
mkdir -p "$root/.work"
# Docker on macOS may share only the home directory with its containers, so the mount stays in the repository.
work=$(mktemp -d "$root/.work/demo.XXXXXX")
trap 'rm -rf "$work"' EXIT

sh "$root/demo/check-domain-types.sh"
sh "$root/demo/check-layout.sh"
cp "$root"/demo/lyren/*.lyr "$work/"
# Exit status 2 of lyr check means that something was not checked, which fails the build too.
steps='lyr check --dialect full main.lyr && lyr build --dialect full --wasm-core --abi main.lyr --out idp.wasm'

if command -v lyr >/dev/null 2>&1; then
  (cd "$work" && sh -c "$steps")
else
  dist=$(cd "${LYREN_DIST:?put lyr on PATH, or set LYREN_DIST to the unpacked toolchain}" && pwd)
  docker run --rm --name "${LYREN_CONTAINER:-saniwa-lyren-demo}" --platform linux/amd64 --network none \
    --cpus 1 --memory 2g --cap-drop ALL --security-opt no-new-privileges \
    -v "$work:/work" -v "$dist:/opt/lyr:ro" -w /work \
    "${LYREN_IMAGE:-buildpack-deps:bookworm-scm}" \
    timeout 170 sh -c "PATH=/opt/lyr:\$PATH; $steps"
fi

# A module without imports can reach nothing of the host, so every judgement stays inside it.
node -e '
  const wasm = new WebAssembly.Module(require("node:fs").readFileSync(process.argv[1]));
  const imports = WebAssembly.Module.imports(wasm);
  if (imports.length > 0) {
    console.error("FAIL: the Wasm module imports " + JSON.stringify(imports));
    process.exit(1);
  }
' "$work/idp.wasm"

mkdir -p "$out"
cp "$work/idp.wasm" "$work/idp.abi.json" "$out/"

# The Worker does not bundle without the record that this writes.
node "$root/demo/scripts/verify-plugin.ts"
