#!/bin/sh
set -eu

# Usage: sh scripts/check-lyren-generator.sh [PART...]
# The parts are independent, so that CI can run them side by side. Without an argument all run.
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
data="$root/codegen/testdata"
fixture="$root/codegen/lyren/fixture"
expected="$fixture/expected"
src="$work/src"
out="$work/out"
all="export rust typescript blood json readback modules text lower lower-cases lower-unsupported shared"

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

build() {
  (cd "$src" && lyr check --dialect full "$1.lyr")
  (cd "$src" && lyr build --dialect full --memory 256 "$1.lyr" --out "$1")
}

# writes EXPECTED PROGRAM ARGS...
writes() {
  want=$1
  shift
  status=0
  "$@" >"$work/stdout" 2>"$work/stderr" || status=$?
  [ "$status" -eq 0 ] || fail "status $status from $*: $(cat "$work/stderr")"
  [ ! -s "$work/stderr" ] || fail "output on stderr from $*: $(cat "$work/stderr")"
  cmp "$want" "$work/stdout" || fail "$* does not write $want"
}

# refuses MESSAGE PROGRAM ARGS...
refuses() {
  message=$1
  shift
  status=0
  "$@" >"$work/stdout" 2>"$work/stderr" || status=$?
  printf 'codegen: %s\n' "$message" >"$work/message"
  [ "$status" -eq 1 ] || fail "expected status 1 but got $status for: $message"
  [ ! -s "$work/stdout" ] || fail "output on stdout for: $message"
  cmp "$work/message" "$work/stderr" || fail "expected \"$message\" but got \"$(cat "$work/stderr")\""
  echo "refused: $message"
}

replace_line() {
  awk -v line="$2" -v from="$3" -v to="$4" '
    NR == line { if ($0 != from) exit; found = 1; print to; next }
    { print }
    END { if (!found) exit 1 }
  ' "$1" >"$work/broken.exp" || fail "line $2 of $1 is not \"$3\""
}

# What every emitter entry does besides emitting: a broken program and a missing argument.
refuses_as_entry() {
  head -n 100 "$expected/fixture.txt" >"$work/broken.txt"
  refuses 'line 100: the program is truncated' "$src/main_$1" "$work/broken.txt"
  refuses "usage: lyren-$1 PROGRAM" "$src/main_$1"
}

constants() {
  awk -v n="$1" 'BEGIN {
    print "saniwa-program 1"; print n
    for (i = 0; i < n; i++) printf "constant\nc_%d\nnumber\ntime\ntime\n%d\n", i, i
    print 0; print "end"
  }'
}

wide() {
  awk -v n="$1" 'BEGIN {
    print "saniwa-program 1"; print 1
    printf "function\nwide\n%d\n", n
    for (i = 0; i < n; i++) print "number\ntime"
    printf "number\ntime\ncalled\nwide\n%d\n", n
    for (i = 0; i < n; i++) printf "argument\n%d\n", i
    print "number\ntime"; print 0; print "end"
  }'
}

# Every list of the format that the other inputs keep short.
broad() {
  awk -v n="$1" 'BEGIN {
    print "saniwa-program 1"; print 3
    printf "type\ns\n%d\n", n
    for (i = 0; i < n; i++) printf "k_%d\n%s\n", i, (i % 2 ? "some\nnumber\ntime" : "none")
    printf "record\nr\n%d\n", n
    for (i = 0; i < n; i++) printf "f_%d\ntable\nr\nf_%d\n", i, i
    printf "function\nf\n0\nnumber\ntime\nmatched\nconstructed\ns\nk_0\ns\nnumber\ntime\n%d\n", n
    for (i = 0; i < n; i++) printf "k_%d\n%s\ntime\n%d\n", i, (i % 2 ? "some\n" i : "none"), i
    print n
    for (i = 0; i < n; i++) printf "r\nf_%d\ntoken_id\nsum\ns\nk_0\n", i
    print "end"
  }'
}

nested() {
  awk -v n="$1" 'BEGIN {
    print "saniwa-program 1"; print 1
    print "constant\ndeep\nnumber\ntime"
    for (i = 0; i < n; i++) print "successor"
    print "time\n9007199254740991"; print 0; print "end"
  }'
}

json_head() {
  printf '{\n  "declarations": [\n'
}

json_tail() {
  printf '\n  ],\n  "tables": []\n}\n'
}

json_constants() {
  json_head
  awk -v n="$1" 'BEGIN {
    for (i = 0; i < n; i++) {
      if (i) printf ",\n"
      printf "    {\n      \"kind\": \"constant\",\n      \"name\": \"c_%d\",\n", i
      printf "      \"type\": {\n        \"kind\": \"number\",\n        \"meaning\": \"time\"\n      }\n    }"
    }
  }'
  json_tail
}

json_wide() {
  json_head
  awk -v n="$1" 'BEGIN {
    printf "    {\n      \"kind\": \"function\",\n      \"name\": \"wide\",\n      \"parameters\": [\n"
    for (i = 0; i < n; i++) {
      if (i) printf ",\n"
      printf "        {\n          \"kind\": \"number\",\n          \"meaning\": \"time\"\n        }"
    }
    printf "\n      ],\n      \"result\": {\n        \"kind\": \"number\",\n        \"meaning\": \"time\"\n      },\n"
    printf "      \"fallible\": false\n    }"
  }'
  json_tail
}

# An output equal to the input shows that every argument of every node was read.
check_export() {
  build main_reprint
  reprint="$src/main_reprint"
  for name in exchange standard mixed redemption; do
    writes "$data/$name.exp" "$reprint" "$data/$name.exp"
    echo "read: $name.exp"
  done

  mixed="$data/mixed.exp"
  redemption="$data/redemption.exp"
  methods="elim_sum 19 1 9 21 1 24"

  replace_line "$mixed" 1 "lyren export 1" "lyren export 2"
  refuses 'line 1: expected header "lyren export 1" but found "lyren export 2"' "$reprint" "$work/broken.exp"

  sed '/^end 229 18$/d' "$redemption" >"$work/broken.exp"
  refuses 'line 231: truncated export, missing end line' "$reprint" "$work/broken.exp"

  offset=$(grep -b -o 'def 189' "$redemption" | head -n 1 | cut -d: -f1)
  head -c "$((offset + 7))" "$redemption" >"$work/broken.exp"
  refuses 'line 230: wrong number of arguments in "def 189"' "$reprint" "$work/broken.exp"

  head -c -1 "$redemption" >"$work/broken.exp"
  refuses 'line 231: expected exactly one newline after the end line in "end 229 18"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 104 "end 102 11" "end 101 11"
  refuses 'line 104: expected "end 102 11" in "end 101 11"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 104 "end 102 11" "end 102 10"
  refuses 'line 104: expected "end 102 11" in "end 102 10"' "$reprint" "$work/broken.exp"

  { cat "$redemption" && echo "lconst 0"; } >"$work/broken.exp"
  refuses 'line 231: expected exactly one newline after the end line in "end 229 18"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 12 "pi 10 3 9" "pi 10 3 40"
  refuses 'line 12: reference 40 is not an earlier node in "pi 10 3 40"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 12 "pi 10 3 9" "pi 10 3 11"
  refuses 'line 12: reference 11 is not an earlier node in "pi 10 3 11"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 15 "app 12 4" "app 12 99"
  refuses 'line 15: reference 99 is not an earlier node in "app 12 99"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 3 "univ 1" "univ 0"
  refuses 'line 3: reference 0 is not an earlier node in "univ 0"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 2 "lconst 0" "effrow"
  refuses 'line 2: unsupported node "effrow" in "effrow"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 15 "app 12 4" "proj 12 2"
  refuses 'line 15: projection 2 is not 0 or 1 in "proj 12 2"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 11 "key 0" "key 4"
  refuses 'line 11: unsupported binder key in "key 4"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 11 "key 0" "key 0 5"
  refuses 'line 11: unsupported binder key in "key 0 5"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 3 "univ 1" "univ 1 1"
  refuses 'line 3: wrong number of arguments in "univ 1 1"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 2 "lconst 0" "lconst 00"
  refuses 'line 2: "00" is not a decimal integer in "lconst 00"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 26 "$methods" "elim_sum 19 1 9 21 2 24"
  refuses 'line 26: wrong number of arguments in "elim_sum 19 1 9 21 2 24"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 26 "$methods" "elim_sum 19 1 9 21 0 24"
  refuses 'line 26: wrong number of arguments in "elim_sum 19 1 9 21 0 24"' "$reprint" "$work/broken.exp"

  replace_line "$mixed" 7 "sumgroup 1 3 2 4 5" "sumgroup 1 3 3 4 5"
  refuses 'line 7: wrong number of arguments in "sumgroup 1 3 3 4 5"' "$reprint" "$work/broken.exp"
}

check_rust() {
  build main_rust
  writes "$expected/fixture.rs" "$src/main_rust" "$expected/fixture.txt"
  writes "$root/generated/rust/src/exchange.rs" "$src/main_rust" "$expected/exchange.txt"
  refuses_as_entry rust
}

check_typescript() {
  build main_typescript
  writes "$expected/fixture.ts.txt" "$src/main_typescript" "$expected/fixture.txt"
  writes "$root/generated/typescript/exchange.ts" "$src/main_typescript" "$expected/exchange.txt"
  refuses_as_entry typescript
}

check_blood() {
  build main_blood
  writes "$expected/fixture.blood" "$src/main_blood" "$expected/fixture.txt"
  writes "$root/generated/blood/exchange.blood" "$src/main_blood" "$expected/exchange.txt"
  refuses_as_entry blood

  cases="$expected/blood"
  count=0
  while IFS="$(printf '\t')" read -r name result want; do
    case $result in
      ok) writes "$cases/$want" "$src/main_blood" "$cases/$name.txt" ;;
      refused) refuses "$want" "$src/main_blood" "$cases/$name.txt" ;;
      *) fail "unknown status $result" ;;
    esac
    count=$((count + 1))
  done <"$cases/cases.tsv"
  [ "$count" -gt 0 ] || fail "no case in $cases/cases.tsv"
  echo "cases of Blood: $count"
}

check_json() {
  build main_json
  writes "$expected/fixture.json" "$src/main_json" "$expected/fixture.txt"
  writes "$root/generated/program/exchange.json" "$src/main_json" "$expected/exchange.txt"
  constants 10000 >"$work/large.txt"
  json_constants 10000 >"$work/large.json"
  writes "$work/large.json" "$src/main_json" "$work/large.txt"
  wide 1000 >"$work/large.txt"
  json_wide 1000 >"$work/large.json"
  writes "$work/large.json" "$src/main_json" "$work/large.txt"
  refuses_as_entry json
}

# reads_back SPEC PROGRAM EXPECTED
reads_back() {
  rm -rf "$out"
  mkdir "$out"
  writes /dev/null "$src/main_readback" "$1" "$out" "$2"
  [ "$(ls "$out")" = readback.lyr ] || fail "main_readback wrote $(ls "$out")"
  cmp "$3" "$out/readback.lyr" || fail "the read-back of $2 differs"
}

check_readback() {
  build main_readback
  reads_back "$expected/spec" "$expected/fixture.txt" "$expected/readback.txt"
  reads_back "$root/spec" "$expected/exchange.txt" "$expected/exchange.readback"
  head -n 100 "$expected/fixture.txt" >"$work/broken.txt"
  refuses 'line 100: the program is truncated' "$src/main_readback" "$expected/spec" "$out" "$work/broken.txt"
  refuses 'usage: lyren-readback SPEC WORK PROGRAM' "$src/main_readback"
}

check_modules() {
  build main_modules
  mkdir "$out" "$work/written" "$work/reserved" "$work/unnamed"
  writes /dev/null "$src/main_modules" "$root/spec" "$out"
  cp "$root"/spec/*.lyr "$expected"/modules/*.lyr "$work/written/"
  diff -r "$work/written" "$out" || fail "main_modules writes another directory than codegen/main.ts"
  printf 'let {pub} a := ()\n' >"$work/reserved/readback.lyr"
  printf 'let a := ()\n' >"$work/unnamed/a.lyr"
  refuses 'module name "readback" is used by the generator' "$src/main_modules" "$work/reserved" "$out"
  refuses 'module "a" declares no public name' "$src/main_modules" "$work/unnamed" "$out"
  refuses 'usage: lyren-modules SPEC WORK' "$src/main_modules"
}

rewrites() {
  writes "$1" "$src/text_rewrite" "$1"
}

# broken MESSAGE, on the input in $work/broken.txt
broken() {
  refuses "$1" "$src/text_rewrite" "$work/broken.txt"
}

# set_line NUMBER TEXT
set_line() {
  awk -v line="$1" -v to="$2" 'NR == line { print to; next } { print }' "$good" >"$work/broken.txt"
}

# The number of the first line that is the word.
at() {
  grep -n -x -m 1 -e "$1" "$good" | cut -d: -f1
}

check_text() {
  build text_write
  build text_rewrite
  good="$expected/fixture.txt"
  writes "$good" "$src/text_write"
  rewrites "$good"
  rewrites "$expected/exchange.txt"
  for made in "constants 10000" "wide 10000" "broad 1000" "nested 500"; do
    $made >"$work/large.txt"
    rewrites "$work/large.txt"
    echo "read and written: $made"
  done

  lines=$(($(wc -l <"$good")))
  : >"$work/broken.txt"
  broken 'line 1: the program is truncated'
  echo >"$work/broken.txt"
  broken 'line 1: expected "saniwa-program 1" but found ""'
  set_line 1 'saniwa-program 2'
  broken 'line 1: expected "saniwa-program 1" but found "saniwa-program 2"'
  head -c -1 "$good" >"$work/broken.txt"
  broken "line $lines: the program does not end with a newline"
  head -c 200 "$good" >"$work/broken.txt"
  broken "line $(($(wc -l <"$work/broken.txt") + 1)): the program does not end with a newline"
  head -n 100 "$good" >"$work/broken.txt"
  broken 'line 100: the program is truncated'
  head -n -1 "$good" >"$work/broken.txt"
  broken "line $((lines - 1)): the program is truncated"
  set_line "$lines" fin
  broken "line $lines: expected \"end\" but found \"fin\""
  { cat "$good" && echo end; } >"$work/broken.txt"
  broken "line $((lines + 1)): content follows the end line"
  { cat "$good" && echo; } >"$work/broken.txt"
  broken "line $((lines + 1)): content follows the end line"

  set_line 2 many
  broken 'line 2: "many" is not a number up to 4294967295'
  set_line 2 0
  broken 'line 3: "type" is not a number up to 4294967295'
  set_line 3 typ
  broken 'line 3: unknown declaration "typ"'

  found=$(at argument)
  set_line "$found" argumen
  broken "line $found: unknown expression \"argumen\""
  for number in x 07 -1 4294967296; do
    set_line $((found + 1)) "$number"
    broken "line $((found + 1)): \"$number\" is not a number up to 4294967295"
  done
  # "time" also names a meaning, so the literal is the first one with a number behind it.
  found=$(awk 'previous == "time" && /^[0-9]+$/ { print NR; exit } { previous = $0 }' "$good")
  set_line "$found" 9007199254740992
  broken "line $found: \"9007199254740992\" is not a number up to 9007199254740991"

  found=$(at sum)
  set_line "$found" summ
  broken "line $found: unknown type \"summ\""
  set_line $((found + 1)) ''
  broken "line $((found + 1)): \"\" is not a name"
  set_line $((found + 1)) 'a b'
  broken "line $((found + 1)): \"a b\" is not a name"
  returned="$(sed -n "$((found + 1))p" "$good")$(printf '\r')"
  set_line $((found + 1)) "$returned"
  broken "line $((found + 1)): \"$returned\" is not a name"

  found=$(at number)
  set_line $((found + 1)) minute
  broken "line $((found + 1)): unknown meaning \"minute\""
  found=$(at none)
  set_line "$found" null
  broken "line $found: unknown option \"null\""
  found=$(at identifier_match)
  set_line "$found" match
  broken "line $found: unknown operation \"match\""
  set_line $((found + 1)) time
  broken "line $((found + 1)): unknown identifier \"time\""

  refuses 'cannot read none.txt: there is no such file' "$src/text_rewrite" none.txt
}

# fixture/lower_expected.mjs records these cases from the tests of the TypeScript lowering.
lowering="$expected/lower"

input_file() {
  if [ -f "$data/$1" ]; then
    echo "$data/$1"
  else
    echo "$lowering/$1"
  fi
}

# edited FILE [LINE FROM TO]...: leaves the result in $work/case.exp
edited() {
  cp "$(input_file "$1")" "$work/case.exp"
  shift
  while [ "$#" -gt 0 ]; do
    replace_line "$work/case.exp" "$1" "$2" "$3"
    mv "$work/broken.exp" "$work/case.exp"
    shift 3
  done
}

# gives STATUS EXPECTED PROGRAM ARGS...
gives() {
  result=$1
  want=$2
  shift 2
  case $result in
    ok) writes "$expected/$want" "$@" ;;
    refused) refuses "$want" "$@" ;;
    *) fail "unknown status $result" ;;
  esac
}

# each_row TABLE: calls $row_of with the tab separated fields of each row
each_row() {
  table="$lowering/$1"
  count=0
  while IFS= read -r row; do
    set -f
    IFS=$(printf '\t')
    set -- $row
    unset IFS
    set +f
    echo "case: $1"
    "$row_of" "$@"
    count=$((count + 1))
  done <"$table"
  [ "$count" -gt 0 ] || fail "no case in $table"
  echo "cases in $(basename "$table"): $count"
}

# NAME EXPORT - STATUS EXPECTED [LINE FROM TO]...
standalone_row() {
  source=$2
  status_wanted=$4
  wanted=$5
  shift 5
  edited "$source" "$@"
  gives "$status_wanted" "$wanted" "$src/main_lower" "$work/case.exp"
}

# NAME EXPORT BASE STATUS EXPECTED PREFIX SUFFIX [LINE FROM TO]...
represented_row() {
  name=$1
  source=$2
  base=$(input_file "$3")
  status_wanted=$4
  wanted=$5
  {
    head -n "$6" "$lowering/representation.txt"
    cat "$lowering/representation/$name.txt"
    tail -n "$7" "$lowering/representation.txt"
  } >"$work/representation.txt"
  shift 7
  writes "$work/representation.txt" "$src/lower_represented" "$name"
  edited "$source" "$@"
  gives "$status_wanted" "$wanted" "$src/lower_represented" "$name" "$work/case.exp" "$base"
}

check_lower() {
  build main_lower
  build main_json
  writes "$expected/exchange.txt" "$src/main_lower" "$data/exchange.exp" "$data/standard.exp"
  echo "lowered: exchange.exp with standard.exp"

  mkdir "$work/issue"
  cp "$root"/spec/*.lyr "$work/issue/"
  (cd "$work/issue" && lyr check --dependent --export issue.exp issue.lyr)
  for made in "redemption $data/redemption.exp" "issue $work/issue/issue.exp"; do
    name=${made%% *}
    "$src/main_lower" "${made#* }" >"$work/$name.txt" || fail "main_lower refuses $name.exp"
    writes "$root/generated/program/$name.json" "$src/main_json" "$work/$name.txt"
    echo "lowered: $name.exp"
  done

  refuses 'usage: lyren-lower EXPORT [BASE]' "$src/main_lower"

  row_of=standalone_row
  each_row alone.tsv
  each_row cases.tsv
}

check_lower_cases() {
  build lower_represented
  row_of=represented_row
  each_row represented.tsv
}

check_lower_unsupported() {
  build main_modules
  build lower_example
  count=0
  for source in "$root"/codegen/unsupported/*.lyr; do
    [ -f "$source" ] || continue
    name=$(basename "$source" .lyr)
    dir="$work/unsupported-$name"
    wanted=$(sed -n '1s|^// expect: ||p' "$source")
    [ -n "$wanted" ] || fail "$name: the first line has no expectation"
    mkdir "$dir" "$dir/spec" "$dir/work"
    cp "$root"/spec/*.lyr "$source" "$dir/spec/"
    writes /dev/null "$src/main_modules" "$dir/spec" "$dir/work"
    for module in representation_fields representation_base; do
      (cd "$dir/work" && lyr check --dependent --export "$module.exp" "$module.lyr")
    done

    status=0
    "$src/lower_example" "$dir/spec" "$dir/work" "$name" \
      >"$work/stdout" 2>"$work/stderr" || status=$?
    [ "$status" -eq 1 ] || fail "$name: status $status"
    [ ! -s "$work/stdout" ] || fail "$name: output on stdout"
    grep -qF -- "$wanted" "$work/stderr" ||
      fail "$name: refused for another reason: $(cat "$work/stderr")"
    echo "rejected: $name: $(cat "$work/stderr")"
    count=$((count + 1))
  done
  [ "$count" -gt 0 ] || fail "no unsupported example"
  echo "unsupported examples: $count"
}

check_shared() {
  build_small() {
    (cd "$src" && lyr check --dialect full "$1.lyr")
    (cd "$src" && lyr build --dialect full "$1.lyr" --out "$1")
  }
  build_small dump
  build_small shared
  writes "$expected/program.json" "$src/dump"
  writes "$expected/shared.txt" "$src/shared"
}

[ "$#" -gt 0 ] || set -- $all
for part in "$@"; do
  case " $all " in
    *" $part "*) ;;
    *) fail "unknown part $part, not one of: $all" ;;
  esac
done

mkdir "$src"
cp "$root"/codegen/lyren/*.lyr "$fixture"/*.lyr "$src/"
for part in "$@"; do
  echo "== $part"
  rm -rf "$out"
  "check_$(echo "$part" | tr - _)"
done

echo "OK"
