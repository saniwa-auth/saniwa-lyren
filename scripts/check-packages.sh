#!/bin/sh
set -eu

usage="usage: sh scripts/check-packages.sh OUT [rust|typescript]"
root=$(cd "$(dirname "$0")/.." && pwd)
[ $# -ge 1 ] && [ $# -le 2 ] || { echo "$usage" >&2; exit 2; }
part=${2:-all}
case $part in
  all | rust | typescript) ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
out=$(cd "$1" && pwd)
version=$(sh "$root/scripts/package-version.sh")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

same_files() {
  (cd "$1" && find . -type f | LC_ALL=C sort) >"$work/files"
  printf '%s\n' "$2" | diff - "$work/files" || fail "$1 does not contain the expected files"
}

same_example() {
  awk -v fence="\`\`\`$1" '$0 == fence { on = 1; next } /^```$/ { on = 0 } on' "$2" >"$work/example"
  cmp "$3" "$work/example" || fail "the example in $2 differs from $3"
}

if [ "$part" != typescript ]; then
  echo "== Rust: contents"
  mkdir "$work/rust"
  cp "$out/rust/rust-toolchain.toml" "$work/rust/"
  tar -xzf "$out/rust/saniwa-oauth-$version.crate" -C "$work/rust"
  mv "$work/rust/saniwa-oauth-$version" "$work/rust/package"
  same_files "$work/rust/package" "./CHANGELOG.md
./Cargo.lock
./Cargo.toml
./Cargo.toml.orig
./LICENSE
./README.md
./src/exchange.rs
./src/lib.rs
./src/rules_digest.rs"
  cmp "$root/generated/rust/src/exchange.rs" "$work/rust/package/src/exchange.rs" ||
    fail "the crate does not contain the generated Rust"
  cmp "$root/packages/rust/src/lib.rs" "$work/rust/package/src/lib.rs" || fail "lib.rs differs"

  echo "== Rust: example"
  same_example rust "$root/packages/rust/README.md" "$root/packages/rust/example/src/main.rs"
  cp -R "$root/packages/rust/example" "$work/rust/example"
  (cd "$work/rust/example" && cargo run --offline && cargo clippy --offline -- -D warnings)
  (cd "$work/rust/package" && cargo clippy --offline -- -D warnings)

  echo "== Rust: dry run"
  (cd "$out/rust/package" && cargo publish --dry-run --target-dir "$work/rust/target")
  (cd "$out/rust/package" && cargo package --no-verify --target-dir "$work/rust/target")
  cmp "$out/rust/saniwa-oauth-$version.crate" \
    "$work/rust/target/package/saniwa-oauth-$version.crate" ||
    fail "a second packaging gives another crate"
fi

if [ "$part" != rust ]; then
  echo "== TypeScript: contents"
  tarball="$out/typescript/saniwa-auth-oauth-$version.tgz"
  mkdir -p "$work/typescript/example"
  tar -xzf "$tarball" -C "$work/typescript"
  same_files "$work/typescript/package" "./CHANGELOG.md
./LICENSE
./README.md
./dist/exchange.d.ts
./dist/exchange.js
./dist/index.d.ts
./dist/index.js
./dist/rules-digest.d.ts
./dist/rules-digest.js
./package.json
./src/exchange.ts
./src/index.ts
./src/rules-digest.ts"
  cmp "$root/generated/typescript/exchange.ts" "$work/typescript/package/src/exchange.ts" ||
    fail "the package does not contain the generated TypeScript"

  echo "== TypeScript: the JavaScript gives the same results as the generated TypeScript"
  mkdir "$work/source" "$work/built"
  for kind in source built; do
    module="$root/generated/typescript/exchange.ts"
    [ "$kind" = source ] || module="$work/typescript/package/dist/exchange.js"
    cp "$root"/spec/*.lyr "$work/$kind/"
    node "$root/codegen/observe.ts" "$root/spec" "$root/generated/program/exchange.json" \
      "$work/$kind" "$module" >"$work/$kind/cases.list"
    [ -s "$work/$kind/cases.list" ] || fail "no cases were observed"
    node "$root/codegen/table.ts" "$module" \
      --spec "redemption=$root/generated/program/redemption.json" \
      --spec "issue=$root/generated/program/issue.json" \
      decide=observed \
      check_redirect=observed_check_redirect \
      check_client=observed_check_client \
      check_absent_pair=observed_check_absent_pair \
      check_verifier=observed_check_verifier \
      check_issue=observed_check_issue \
      >"$work/$kind/observed.lyr"
  done
  diff -r "$work/source" "$work/built" || fail "the JavaScript gives other results"

  echo "== TypeScript: example"
  same_example ts "$root/packages/typescript/README.md" "$root/packages/typescript/example/main.ts"
  cp "$root/packages/typescript/example/main.ts" "$work/typescript/example/"
  printf '{ "private": true, "type": "module" }\n' >"$work/typescript/example/package.json"
  (cd "$work/typescript/example" &&
    npm install --offline --ignore-scripts --no-audit --no-fund "$tarball" &&
    node main.ts)
  "$root/node_modules/.bin/tsc" --ignoreConfig --noEmit --strict --target ES2023 --module nodenext \
    --types node --typeRoots "$root/node_modules/@types" "$work/typescript/example/main.ts"
fi

echo "OK"
