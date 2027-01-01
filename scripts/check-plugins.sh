#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# A capacity error, or a failure without a message, does not count as a detection.
only_error() {
  grep -q "error\[$1\]" "$2" || return 1
  ! grep 'error\[' "$2" | grep -qv "error\[$1\]"
}

echo "== plugins"
mkdir "$work/plugins"
cp "$root"/plugins/lyren/*.lyr "$work/plugins/"
for module in "$root"/plugins/lyren/*.lyr; do
  echo "plugin ${module##*/}"
  (cd "$work/plugins" && lyr check --dependent "${module##*/}")
done

for module in "$root"/plugins/lyren/rejected/*.lyr; do
  name=$(basename "$module" .lyr)
  log="$work/$name.log"
  echo "== rejected $name"
  case $name in
    read_then_write_disciplined)
      expected='error[E37] Argument type mismatch. Expected (0 = 1), found (1 = 1).' ;;
    *) fail "$name: no diagnostic is expected" ;;
  esac
  cp "$module" "$work/plugins/"

  status=0
  (cd "$work/plugins" && lyr check --dependent "$name.lyr") >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the check exited with $status"
  grep -qF "$expected" "$log" || fail "$name: the check failed for another reason"
  [ "$(grep -c 'error\[' "$log")" -eq 1 ] || fail "$name: the check reported another error"
  echo "rejected: $name"
done

for patch in "$root"/plugins/mutations/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/model-$name"
  log="$dir/proof.log"
  echo "== model mutation $name"
  case $name in
    claim-used-row) file=safety lemma=keeps_used ;;
    *) fail "$name: no lemma is expected to fail" ;;
  esac
  mkdir -p "$dir/plugins"
  cp -R "$root/plugins/lyren" "$dir/plugins/lyren"
  (cd "$dir" && git apply "$patch")
  if diff -r -q "$root/plugins/lyren" "$dir/plugins/lyren" >/dev/null; then
    fail "$name changed nothing"
  fi
  cp "$root/plugins/mutations/$name.lyr" "$dir/plugins/lyren/counterexample.lyr"

  status=0
  (cd "$dir/plugins/lyren" && lyr check --dependent "$file.lyr") >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the proof check exited with $status"
  only_error E37 "$log" || fail "$name: the proof check failed for another reason"
  line=$(sed -n "s/^$file\.lyr:\([0-9]*\):.*error\[E37\].*/\1/p" "$log" | head -n 1)
  [ -n "$line" ] || fail "$name: the error is outside $file.lyr"
  failed=$(awk -v n="$line" '/^let / { decl = $2 == "{pub}" ? $3 : $2 } NR == n { print decl }' \
    "$dir/plugins/lyren/$file.lyr")
  [ "$failed" = "$lemma" ] || fail "$name: $failed failed instead of $lemma"
  echo "rejected: $name ($failed)"
  (cd "$dir/plugins/lyren" && lyr check --dependent counterexample.lyr) ||
    fail "$name: the counterexample does not check"
  echo "counterexample holds: $name"
done

echo "OK"
