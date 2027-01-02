#!/bin/sh
set -eu

dest=${1:?usage: sh toolchain/install-blood.sh DIR}
. "$(dirname "$0")/blood.lock"

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64)
    url=$BLOOD_URL_LINUX_X86_64
    expected=$BLOOD_SHA256_LINUX_X86_64
    ;;
  Darwin-arm64)
    url=$BLOOD_URL_MACOS_ARM64
    expected=$BLOOD_SHA256_MACOS_ARM64
    ;;
  *)
    echo "no pinned Blood for $(uname -s) $(uname -m)" >&2
    exit 1
    ;;
esac

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
  --output "$tmp/blood.tar.gz" "$url"

if command -v sha256sum >/dev/null; then
  actual=$(sha256sum "$tmp/blood.tar.gz")
else
  actual=$(shasum -a 256 "$tmp/blood.tar.gz")
fi
actual=${actual%% *}
if [ "$actual" != "$expected" ]; then
  echo "SHA-256 mismatch: $url" >&2
  exit 1
fi

mkdir -p "$dest"
tar -xzf "$tmp/blood.tar.gz" -C "$dest"
