#!/bin/sh
set -eu

usage="usage: sh scripts/codegen.sh [generate|check]"
root=$(cd "$(dirname "$0")/.." && pwd)
mode=${1:-all}
case $mode in
  all | generate | check) ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac

if command -v lyr >/dev/null; then
  lyren() {
    "$@"
  }
elif [ -n "${LYREN_DIST:-}" ]; then
  LYREN_DIST=$(cd "$LYREN_DIST" && pwd)
  LYREN_IMAGE=${LYREN_IMAGE:-node:24-bookworm}
  export LYREN_DIST LYREN_IMAGE
  # Each call is one container, which toolchain/docker.sh stops after 170 seconds.
  lyren() {
    sh toolchain/docker.sh "$@"
  }
else
  echo "codegen: put lyr on PATH, or set LYREN_DIST to an unpacked toolchain to run it in Docker" >&2
  exit 2
fi

cd "$root"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

generate() {
  lyren sh scripts/generate.sh --tar >"$work/generated.tar"
  mkdir "$work/out"
  tar -C "$work/out" -xf "$work/generated.tar"
  cp -R "$work/out/generated" "$work/out/codegen" .
}

check() {
  lyren node --test "codegen/**/*.test.ts"
  lyren sh scripts/check-codegen.sh
  lyren sh scripts/check-codegen-rules.sh correct
  lyren sh scripts/check-codegen-rules.sh mutations
  for part in export rust typescript blood json readback modules text lower lower-cases \
    lower-unsupported shared; do
    lyren sh scripts/check-lyren-generator.sh "$part"
  done

  if command -v cargo >/dev/null; then
    sh scripts/observe-rust.sh .work/observed
    for part in correct decision-mutations rule-mutations; do
      lyren sh scripts/check-rust.sh .work/observed "$part"
    done
  else
    echo "cargo is not installed, so CI runs scripts/observe-rust.sh and scripts/check-rust.sh"
  fi
}

[ "$mode" = check ] || generate
[ "$mode" = generate ] || check
