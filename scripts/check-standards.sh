#!/bin/sh
# `--print en` and `--print ja` write a table to stdout, because toolchain/docker.sh mounts the repository read-only.
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

# Fails on any line that is not one constructor, so that no constructor goes unread.
constructors() {
  awk -v head="let {pub} $1 : type 0 := (" '
    $0 == head { inside = 1; next }
    inside && /^\)$/ { closed = 1; exit }
    inside && /^[ \t]*(\/\/.*)?$/ { next }
    inside && NF == 2 && $1 == "|" { print $2; next }
    inside { exit }
    END { if (!closed) exit 1 }
  ' "$2"
}

check_versions() {
  constructors oauth_version "$1/spec/redemption.lyr" >"$2/spec_versions" ||
    { echo "FAIL: cannot read oauth_version in spec/redemption.lyr" >&2; return 1; }
  constructors oauth_version "$1/standards/ids.lyr" >"$2/declared_versions" ||
    { echo "FAIL: cannot read oauth_version in standards/ids.lyr" >&2; return 1; }
  cmp -s "$2/spec_versions" "$2/declared_versions" ||
    { echo "FAIL: oauth_version differs between spec/redemption.lyr and standards/ids.lyr" >&2; return 1; }
}

build_tables() {
  mkdir "$2/standards" && cp "$1"/standards/*.lyr "$2/standards/" || return
  (cd "$2/standards" && lyr check --dialect full main.lyr) || return
  (cd "$2/standards" && lyr build --dialect full main.lyr --out main) || return
  "$2/standards/main" >"$2/standards/output" || return
  [ "$(tail -n 1 "$2/standards/output")" = 'value ()' ] ||
    { echo "FAIL: unexpected last line from the standards program" >&2; return 1; }
  sed '$d' "$2/standards/output" |
    awk -v dir="$2/standards" '/^%%% / { file = dir "/" $2; next } file != "" { print >file }'
}

check_citations() {
  mkdir "$2/citations" && cp "$1"/spec/*.lyr "$1"/proofs/*.lyr "$2/citations/" || return
  LC_ALL=C sort -u "$2/standards/citations" >"$2/citations/citations.lyr" || return
  (cd "$2/citations" && lyr check --dependent citations.lyr) || return
  for module in $(sed -n 's/^let env\.\([a-z0-9_]*\)\..*/\1/p' "$2/citations/citations.lyr"); do
    [ -f "$1/proofs/$module.lyr" ] ||
      { echo "FAIL: the cited module $module is not in proofs/" >&2; return 1; }
  done
}

# A listed item that is missing leaves elim short of a branch, and a repeated one is imported twice.
check_complete() {
  mkdir "$2/complete" && cp "$1/standards/ids.lyr" "$2/complete/" || return
  kinds=$(sed -n 's/^let {pub} \([a-z0-9_]*\) : type 0 := ($/\1/p' "$1/standards/ids.lyr")
  [ -n "$kinds" ] || { echo "FAIL: standards/ids.lyr has no enumeration" >&2; return 1; }
  {
    echo 'let env.core.num.(nat)'
    echo 'let env.core.proof.(elim)'
    for kind in $kinds; do
      echo "let env.ids.($kind)"
      awk -v kind="$kind" '$1 == kind { print "let env.ids.(" $2 ")" }' "$2/standards/items"
    done
    for kind in $kinds; do
      echo
      echo "let count_$kind : $kind -> nat :="
      echo "  | v -> elim (| (x : $kind) -> nat)"
      awk -v kind="$kind" '$1 == kind { print "    0" }' "$2/standards/items"
      echo "    v"
    done
  } >"$2/complete/complete.lyr"
  (cd "$2/complete" && lyr check --dependent complete.lyr) || return
}

compare_tables() {
  for file in conformance.md conformance.ja.md; do
    cmp "$1/generated/standards/$file" "$2/standards/$file" ||
      { echo "FAIL: generated/standards/$file differs from the output of standards/" >&2; return 1; }
  done
}

# The versions come first, because a version added to standards/ alone also breaks the program.
check_tree() {
  mkdir "$2" || return
  echo "== versions"
  check_versions "$1" "$2" || return
  echo "== program"
  build_tables "$1" "$2" || return
  echo "== citations"
  check_citations "$1" "$2" || return
  echo "== completeness"
  check_complete "$1" "$2" || return
  echo "== tables"
  compare_tables "$1" "$2" || return
}

if [ "$#" -gt 0 ]; then
  case "$*" in
    '--print en') table=conformance.md ;;
    '--print ja') table=conformance.ja.md ;;
    *) fail "usage: check-standards.sh [--print en|ja]" ;;
  esac
  mkdir "$work/print"
  build_tables "$root" "$work/print" >&2
  cat "$work/print/standards/$table"
  exit 0
fi

check_tree "$root" "$work/base"

for patch in "$root"/mutations/standards/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/$name"
  log="$dir/check.log"
  echo "== mutation $name"
  errors=1
  case $name in
    rename-theorem)
      stage=citations message='error[E32] Unknown name'
      cause='let env.properties.(at_most_twice)' ;;
    rename-module)
      stage=citations message='error[E32] Unknown name' cause='let env.pkce2.(oauth_2_1_requires_pkce)' ;;
    drop-treatment-arm)
      stage=program message='error[N30] Some values match nothing here'
      cause='such as verifier_mismatch_rejected' ;;
    drop-effect-arm)
      stage=program message='error[N30] Some values match nothing here'
      cause='oauth_2_1, third_party' ;;
    drop-requirement)
      stage=completeness message='error[E37] Argument type mismatch.'
      cause='Expected nat, found requirement_id.' ;;
    repeat-requirement)
      stage=completeness message='error[E33] Duplicate name' cause='let env.ids.(code_reuse_denied)' ;;
    drop-decision)
      stage=completeness message='error[E37] Argument type mismatch.'
      cause='Expected nat, found decision_id.' ;;
    drop-effect)
      stage=completeness message='error[E37] Argument type mismatch.'
      cause='Expected nat, found effect_id.' ;;
    add-version)
      stage=versions errors=0
      message='FAIL: oauth_version differs' cause='standards/ids.lyr' ;;
    change-table-line)
      stage=tables errors=0
      message='FAIL: generated/standards/conformance.md differs' cause='output of standards/' ;;
    *) fail "$name: no failure is expected" ;;
  esac
  mkdir -p "$dir/tree/generated"
  cp -R "$root/standards" "$root/spec" "$root/proofs" "$dir/tree/"
  cp -R "$root/generated/standards" "$dir/tree/generated/"
  (cd "$dir/tree" && git apply "$patch")
  if diff -r -q "$root/standards" "$dir/tree/standards" >/dev/null &&
    diff -r -q "$root/generated/standards" "$dir/tree/generated/standards" >/dev/null; then
    fail "$name changed nothing"
  fi

  status=0
  check_tree "$dir/tree" "$dir/run" >"$log" 2>&1 || status=$?
  cat "$log"
  [ "$status" -eq 1 ] || fail "$name: the check exited with $status"
  [ "$(grep '^== ' "$log" | tail -n 1)" = "== $stage" ] || fail "$name: another stage failed"
  grep -qF "$message" "$log" || fail "$name: the check failed for another reason"
  grep -qF "$cause" "$log" || fail "$name: the check failed for another reason"
  [ "$(grep -c 'error\[' "$log")" -eq "$errors" ] || fail "$name: the check reported another error"
  echo "rejected: $name"
done

echo "OK"
