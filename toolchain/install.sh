#!/bin/sh
set -eu

dest=${1:?usage: sh toolchain/install.sh DIR}
. "$(dirname "$0")/lyren.lock"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  --output "$tmp/lyren.tar.gz" "$LYREN_URL"

if command -v sha256sum >/dev/null; then
  actual=$(sha256sum "$tmp/lyren.tar.gz")
else
  actual=$(shasum -a 256 "$tmp/lyren.tar.gz")
fi
actual=${actual%% *}
if [ "$actual" != "$LYREN_SHA256" ]; then
  echo "SHA-256 mismatch: $LYREN_URL" >&2
  exit 1
fi

mkdir -p "$dest"
tar -xzf "$tmp/lyren.tar.gz" -C "$dest"
