#!/bin/sh
# Needs git and the installed dependencies of demo/. The last step starts workerd.
set -eu

root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
trap 'exit 1' INT TERM

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# The patches change files, so they are applied to a copy of what the plugin is built from.
copy() {
  mkdir "$1"
  (cd "$root" && tar --exclude node_modules --exclude .wrangler -cf - package.json plugins/typescript generated/typescript demo) |
    (cd "$1" && tar -xf -)
}

conform() {
  # Some versions of Node warn about node:sqlite on stderr, which the checks of the log must not see.
  node "$1/demo/scripts/conform-on-node.ts" >"$2" 2>"$2.stderr" || {
    cat "$2" "$2.stderr"
    fail "the conformance suite did not run"
  }
}

echo "== unchanged"
copy "$work/unchanged"
conform "$work/unchanged" "$work/unchanged.log"
cat "$work/unchanged.log"
if grep -vE '^[a-z_]+ 0/[1-9][0-9]*$' "$work/unchanged.log"; then
  fail "the unchanged plugin does not conform"
fi

for patch in "$root"/plugins/typescript/mutations/*.patch; do
  name=$(basename "$patch" .patch)
  case $name in
    drop-unused-condition) items="operations interleavings concurrent_exchange replay_during_exchange" ;;
    drop-taken-token-check) items="operations sequential" ;;
    revoke-does-nothing)
      items="operations sequential interleavings concurrent_exchange replay_during_exchange identifiers" ;;
    issue-overwrites) items="operations concurrent_issue" ;;
    revoke-through-another-code) items="operations" ;;
    truncate-token-keys) items="identifiers" ;;
    fixed-expiry) items="operations sequential concurrent_issue expiry_and_reread identifiers" ;;
    fixed-kind) items="sequential expiry_and_reread" ;;
    *) fail "$name: no item is expected to be violated" ;;
  esac
  echo "== mutation $name"
  dir="$work/$name"
  copy "$dir"
  (cd "$dir" && git apply "$patch")
  if diff -r -q "$root/demo/worker" "$dir/demo/worker" >/dev/null; then
    fail "$name changed nothing"
  fi
  conform "$dir" "$work/$name.log"
  cat "$work/$name.log"
  for item in $items; do
    grep -Eq "^$item [1-9][0-9]*/" "$work/$name.log" || fail "$name: $item accepted it"
  done
  echo "detected: $name"
done

echo "== a failed verification in workerd leaves no record"
dir="$work/revoke-does-nothing"
record="$dir/demo/worker/generated/code-storage.verification.json"
ln -s "$root/demo/node_modules" "$dir/demo/node_modules"
mkdir -p "$(dirname "$record")"
echo '{}' >"$record"
status=0
node "$dir/demo/scripts/verify-plugin.ts" >"$work/workerd.log" 2>&1 || status=$?
cat "$work/workerd.log"
[ "$status" -eq 1 ] || fail "the verification exited with $status"
grep -qF 'FAIL: no record: {"kind":"violated"' "$work/workerd.log" || fail "the verification failed for another reason"
[ ! -e "$record" ] || fail "a record survived a failed verification"

echo "OK"
