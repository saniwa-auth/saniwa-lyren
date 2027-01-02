#!/bin/sh
set -eu

# Fetches the package from a tagged local repository, as a user fetches it from GitHub.
root=$(cd "$(dirname "$0")/.." && pwd)
. "$root/toolchain/blood.lock"
package=generated/blood
version=$(sh "$root/scripts/package-version.sh")
work=$(mktemp -d)
trap 'chmod -R u+w "$work"; rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

mkdir "$work/home" "$work/repository" "$work/example"
HOME="$work/home"
BLOOD_PKG_CACHE="$work/packages"
BLOOD_CACHE_DIR="$work/cache"
XDG_CACHE_HOME="$work/cache"
export HOME BLOOD_PKG_CACHE BLOOD_CACHE_DIR XDG_CACHE_HOME

case $(blood --version) in
  "blood $BLOOD_VERSION "*) ;;
  *) fail "blood $BLOOD_VERSION is required" ;;
esac

echo "== contents"
cmp "$root/LICENSE" "$root/$package/LICENSE" || fail "the license of the package differs"
awk '$0 == "```blood" { on = 1; next } /^```$/ { on = 0 } on' \
  "$root/packages/blood/README.md" >"$work/readme.blood"
cmp "$root/packages/blood/example/main.blood" "$work/readme.blood" ||
  fail "the example in packages/blood/README.md differs from example/main.blood"

echo "== tag v$version in a local repository"
(cd "$root" && git ls-files -z | tar --null -T - -cf -) | tar -C "$work/repository" -xf -
(
  cd "$work/repository"
  git init --quiet
  git add --all --force
  git -c user.name=check -c user.email=check@example.invalid commit --quiet -m "v$version"
  git tag "v$version"
)

echo "== add the package"
cp "$root/packages/blood/example/main.blood" "$work/example/"
printf 'Package {\n    name: "example"\n    entry: "example.main"\n    caps: []\n}\n' \
  >"$work/example/package.blood"
cd "$work/example"
blood pkg add "file://$work/repository" --tag "v$version" --path "$package" --name saniwa_oauth
found=$(find "$BLOOD_PKG_CACHE" -type f -name exchange.blood)
[ -f "$found" ] || fail "expected one fetched exchange.blood but found: $found"
for file in "$root/$package"/*; do
  cmp "$file" "$(dirname "$found")/$(basename "$file")" ||
    fail "the fetched package does not contain $(basename "$file") as it is in $package"
done

echo "== example"
blood check
blood lint
blood build example.main --dev -o "$work/example-dev"
"$work/example-dev"

echo "OK"
