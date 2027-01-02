#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
data="$root/codegen/testdata"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

replace_line() {
  awk -v line="$2" -v from="$3" -v to="$4" '
    NR == line { if ($0 != from) exit; found = 1; print to; next }
    { print }
    END { if (!found) exit 1 }
  ' "$1" >"$work/broken.exp" || fail "line $2 of $1 is not \"$3\""
}

refuses() {
  status=0
  "$work/lyren/codegen" "$1" "$2" >"$work/stdout" 2>"$work/stderr" || status=$?
  printf 'codegen: %s\n' "$3" >"$work/message"
  [ "$status" -eq 1 ] || fail "expected status 1 but got $status for: $3"
  [ ! -s "$work/stdout" ] || fail "output on stdout for: $3"
  cmp "$work/message" "$work/stderr" || fail "expected \"$3\" but got \"$(cat "$work/stderr")\""
  echo "refused: $3"
}

echo "== program"
mkdir "$work/lyren"
cp "$root"/codegen/lyren/*.lyr "$work/lyren/"
(cd "$work/lyren" && lyr check --dialect full main.lyr)
(cd "$work/lyren" && lyr build --dialect full main.lyr --out codegen)

echo "== check_redirect"
awk '
  /^#\[must_use\]$/ { attribute = $0; next }
  /^pub fn check_redirect\($/ { inside = 1; print attribute }
  inside { print }
  inside && /^\}$/ { exit }
' "$root/generated/rust/src/exchange.rs" >"$work/committed.rs"
[ -s "$work/committed.rs" ] || fail "check_redirect is not in generated/rust/src/exchange.rs"
"$work/lyren/codegen" rust "$data/exchange.exp" >"$work/generated.rs"
cmp "$work/committed.rs" "$work/generated.rs" || fail "check_redirect differs from exchange.rs"

echo "== methods"
replace_line "$data/exchange.exp" 3567 \
  "elim_sum 3559 1 3506 3561 3 3514 3515 3565" "elim_sum 3559 1 3506 3561 3 3515 3514 3565"
"$work/lyren/codegen" rust "$work/broken.exp" >"$work/swapped.rs"
sed -e 's/SameRedirectUri => RedirectCheck::RedirectAllowed/SameRedirectUri => RedirectCheck::RedirectMismatch/' \
  -e 's/DifferentRedirectUri => RedirectCheck::RedirectMismatch/DifferentRedirectUri => RedirectCheck::RedirectAllowed/' \
  "$work/committed.rs" >"$work/expected.rs"
cmp "$work/expected.rs" "$work/swapped.rs" || fail "the body does not follow the methods of the export"

# An output equal to the input shows that every argument of every node was read.
echo "== exports"
for name in exchange standard mixed redemption; do
  "$work/lyren/codegen" reprint "$data/$name.exp" >"$work/$name.exp"
  cmp "$data/$name.exp" "$work/$name.exp" || fail "$name.exp is not read back as it is"
  echo "read: $name.exp"
done

echo "== refusals"
mixed="$data/mixed.exp"
redemption="$data/redemption.exp"
methods="elim_sum 19 1 9 21 1 24"

replace_line "$mixed" 1 "lyren export 1" "lyren export 2"
refuses reprint "$work/broken.exp" 'line 1: expected header "lyren export 1" but found "lyren export 2"'

sed '/^end 229 18$/d' "$redemption" >"$work/broken.exp"
refuses reprint "$work/broken.exp" 'line 231: truncated export, missing end line'

offset=$(grep -b -o 'def 189' "$redemption" | head -n 1 | cut -d: -f1)
head -c "$((offset + 7))" "$redemption" >"$work/broken.exp"
refuses reprint "$work/broken.exp" 'line 230: wrong number of arguments in "def 189"'

head -c -1 "$redemption" >"$work/broken.exp"
refuses reprint "$work/broken.exp" 'line 231: expected exactly one newline after the end line in "end 229 18"'

replace_line "$mixed" 104 "end 102 11" "end 101 11"
refuses reprint "$work/broken.exp" 'line 104: expected "end 102 11" in "end 101 11"'

replace_line "$mixed" 104 "end 102 11" "end 102 10"
refuses reprint "$work/broken.exp" 'line 104: expected "end 102 11" in "end 102 10"'

{ cat "$redemption" && echo "lconst 0"; } >"$work/broken.exp"
refuses reprint "$work/broken.exp" 'line 231: expected exactly one newline after the end line in "end 229 18"'

replace_line "$mixed" 12 "pi 10 3 9" "pi 10 3 40"
refuses reprint "$work/broken.exp" 'line 12: reference 40 is not an earlier node in "pi 10 3 40"'

replace_line "$mixed" 12 "pi 10 3 9" "pi 10 3 11"
refuses reprint "$work/broken.exp" 'line 12: reference 11 is not an earlier node in "pi 10 3 11"'

replace_line "$mixed" 15 "app 12 4" "app 12 99"
refuses reprint "$work/broken.exp" 'line 15: reference 99 is not an earlier node in "app 12 99"'

replace_line "$mixed" 3 "univ 1" "univ 0"
refuses reprint "$work/broken.exp" 'line 3: reference 0 is not an earlier node in "univ 0"'

replace_line "$mixed" 2 "lconst 0" "effrow"
refuses reprint "$work/broken.exp" 'line 2: unsupported node "effrow" in "effrow"'

replace_line "$mixed" 15 "app 12 4" "proj 12 2"
refuses reprint "$work/broken.exp" 'line 15: projection 2 is not 0 or 1 in "proj 12 2"'

replace_line "$mixed" 11 "key 0" "key 4"
refuses reprint "$work/broken.exp" 'line 11: unsupported binder key in "key 4"'

replace_line "$mixed" 11 "key 0" "key 0 5"
refuses reprint "$work/broken.exp" 'line 11: unsupported binder key in "key 0 5"'

replace_line "$mixed" 3 "univ 1" "univ 1 1"
refuses reprint "$work/broken.exp" 'line 3: wrong number of arguments in "univ 1 1"'

replace_line "$mixed" 2 "lconst 0" "lconst 00"
refuses reprint "$work/broken.exp" 'line 2: "00" is not a decimal integer in "lconst 00"'

replace_line "$mixed" 26 "$methods" "elim_sum 19 1 9 21 2 24"
refuses reprint "$work/broken.exp" 'line 26: wrong number of arguments in "elim_sum 19 1 9 21 2 24"'

replace_line "$mixed" 26 "$methods" "elim_sum 19 1 9 21 0 24"
refuses reprint "$work/broken.exp" 'line 26: wrong number of arguments in "elim_sum 19 1 9 21 0 24"'

replace_line "$mixed" 7 "sumgroup 1 3 2 4 5" "sumgroup 1 3 3 4 5"
refuses reprint "$work/broken.exp" 'line 7: wrong number of arguments in "sumgroup 1 3 3 4 5"'

refuses rust "$data/standard.exp" \
  '"check_redirect" is declared but is not a function or constant in the export'

echo "== fixture"
fixture="$root/codegen/lyren/fixture"
mkdir "$work/fixture"
cp "$root"/codegen/lyren/*.lyr "$fixture"/*.lyr "$work/fixture/"
for name in dump shared guard; do
  (cd "$work/fixture" && lyr check --dialect full "$name.lyr")
  (cd "$work/fixture" && lyr build --dialect full "$name.lyr" --out "$name")
done
"$work/fixture/dump" >"$work/program.json"
cmp "$fixture/expected/program.json" "$work/program.json" ||
  fail "fixture.lyr changed. Write expected/ again with fixture/dump.sh and fixture/expected.mjs"
"$work/fixture/shared" >"$work/shared.txt"
cmp "$fixture/expected/shared.txt" "$work/shared.txt" || fail "a shared function differs"
"$work/fixture/guard" "$data/exchange.exp" >"$work/guard.txt"
cmp "$fixture/expected/guard.txt" "$work/guard.txt" || fail "an unported shape is not refused"

echo "OK"
