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
drop=
# The positions in the exports of spec/ move with spec/, so their messages are compared without.
position='s/line [0-9]*: \(.*\) in "[^"]*"$/\1/'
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
  sed "$drop" "$work/stderr" >"$work/reason"
  cmp "$work/message" "$work/reason" || fail "expected \"$message\" but got \"$(cat "$work/stderr")\""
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

# NAME STATUS EXPECTED
emitted_row() {
  case $2 in
    ok) want="emit/$target/$3" ;;
    *) want=$3 ;;
  esac
  gives "$2" "$want" "$src/main_$target" "$expected/emit/$target/$1.txt"
}

emitted() {
  target=$1
  row_of=emitted_row
  each_row "$expected/emit/$target.tsv"
}

check_rust() {
  build main_rust
  writes "$expected/fixture.rs" "$src/main_rust" "$expected/fixture.txt"
  emitted rust
  refuses_as_entry rust
}

check_typescript() {
  build main_typescript
  build main_lower
  writes "$expected/fixture.ts.txt" "$src/main_typescript" "$expected/fixture.txt"
  emitted typescript

  "$src/main_lower" "$data/mixed.exp" >"$work/mixed.txt" || fail "main_lower refuses mixed.exp"
  "$src/main_typescript" "$work/mixed.txt" >"$work/mixed.ts" ||
    fail "main_typescript refuses mixed.exp"
  sed '1s|spec/|codegen/testdata/mixed.lyr|' "$work/mixed.ts" >"$work/named.ts"
  cmp "$data/mixed.ts" "$work/named.ts" || fail "mixed.exp does not give codegen/testdata/mixed.ts"
  echo "emitted: mixed.exp"
  refuses_as_entry typescript
}

check_blood() {
  build main_blood
  writes "$expected/fixture.blood" "$src/main_blood" "$expected/fixture.txt"
  refuses_as_entry blood
  emitted blood
}

check_json() {
  build main_json
  writes "$expected/fixture.json" "$src/main_json" "$expected/fixture.txt"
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
  head -n 100 "$expected/fixture.txt" >"$work/broken.txt"
  refuses 'line 100: the program is truncated' "$src/main_readback" "$expected/spec" "$out" "$work/broken.txt"
  refuses 'usage: lyren-readback SPEC WORK PROGRAM' "$src/main_readback"
}

# meant FUNCTION...: the field names that representation.lyr gives a meaning
meant() {
  for definition in "$@"; do
    sed -n "/^let \({pub} \)\{0,1\}$definition /,/^\$/s/.*(meant \"\([a-z0-9_]*\)\".*/\1/p" \
      "$root/codegen/lyren/representation.lyr"
  done
}

check_modules() {
  build main_modules
  mkdir "$out" "$work/reserved" "$work/unnamed"
  printf 'let {pub} a := ()\n' >"$work/reserved/readback.lyr"
  printf 'let a := ()\n' >"$work/unnamed/a.lyr"
  refuses 'module name "readback" is used by the generator' "$src/main_modules" "$work/reserved" "$out"
  refuses 'module "a" declares no public name' "$src/main_modules" "$work/unnamed" "$out"
  refuses 'usage: lyren-modules SPEC WORK' "$src/main_modules"

  numbers=$(meant spec_numbers attempt_numbers | sed 's/$/ : nat/' | paste -s -d , -)
  keys=$(meant key_meanings | sed 's/$/ : nat -> side/' | paste -s -d , -)
  [ -n "$numbers" ] && [ -n "$keys" ] || fail "no meaning is found in representation.lyr"

  records="$expected/records"
  mkdir "$work/records"
  cp "$records/spec/records.lyr" "$work/records/"
  # Every meaning has to be used, so this record has all of them.
  printf 'let {pub} every : type 0 := (%s)\n' "$numbers,$keys" >"$work/records/rest.lyr"
  writes /dev/null "$src/main_modules" "$work/records" "$out"
  grep '^let {pub} representation_field_[01]_' "$out/representation_fields.lyr" \
    >"$work/accessors.lyr" || fail "main_modules writes no accessor"
  cmp "$records/accessors.lyr" "$work/accessors.lyr" ||
    fail "the accessors of $records/spec differ"
  echo "read: records over several lines with comments"

  for type in 'nat -> nat -> side' 'side -> side' 'box side' '(nat)' 'nat -> (side)'; do
    refuses_record "client : side, code : $type" \
      'field "code" of record "bad" has a type that is not "nat", a name or "nat -> name"'
  done
  refuses_record 'client : nat, amount : nat' \
    'field "amount" of record "bad" is a natural number without a declared meaning'
  refuses_record 'client : nat, holders : nat -> side' \
    'field "holders" of record "bad" is a table whose keys have no declared meaning'
  refuses_record 'client : nat, other : side' \
    'a meaning is declared for the natural number field "code", which no record has'
  refuses_record "$numbers" \
    'a meaning is declared for the table field "codes", which no record has'
}

# refuses_record FIELDS MESSAGE
refuses_record() {
  rm -rf "$work/record" "$out"
  mkdir "$work/record" "$out"
  printf 'let {pub} bad : type 0 := (%s)\n' "$1" >"$work/record/a.lyr"
  refuses "$2" "$src/main_modules" "$work/record" "$out"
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
  for tally in zero next; do
    found=$(at "$tally")
    set_line $((found + 1)) time
    broken "line $((found + 1)): unknown tally \"time\""
  done

  refuses 'cannot read none.txt: there is no such file' "$src/text_rewrite" none.txt
}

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
  table=$1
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
  case $source in
    exchange.exp | standard.exp) drop=$position ;;
  esac
  gives "$status_wanted" "$wanted" "$src/main_lower" "$work/case.exp"
  drop=
}

# misplaced EXPORT RECORD: the accessor of the first field of RECORD reads the second position, in $work/case.exp.
misplaced() {
  awk -v record="$2" '
    { held[NR] = $0 }
    $1 == "def" && $4 == record { type = $3 }
    $1 == "def" && $4 ~ /^representation_field_[0-9]+_0$/ { values[++count] = $3 }
    END {
      if (type == "") exit 1
      for (i = 1; i <= count; i++) {
        if (split(held[values[i] + 1], lambda, " ") != 4 || lambda[1] != "lam") exit 1
        if (lambda[3] == type) { found++; at = lambda[4] + 1 }
      }
      if (found != 1) exit 1
      if (split(held[at], node, " ") != 3 || node[1] != "proj" || node[3] != "0") exit 1
      held[at] = "proj " node[2] " 1"
      for (i = 1; i <= NR; i++) print held[i]
    }
  ' "$(input_file "$1")" >"$work/case.exp" || fail "no accessor of $2 in $1 reads the first position"
}

# NAME EXPORT BASE STATUS EXPECTED [RECORD]
represented_row() {
  if [ "$#" -gt 5 ]; then
    misplaced "$2" "$6"
  else
    edited "$2"
  fi
  drop=$position
  gives "$4" "$5" "$src/lower_represented" "$1" "$work/case.exp" "$(input_file "$3")" "$root/spec"
  drop=
}

check_lower() {
  build main_lower
  refuses 'usage: lyren-lower EXPORT [BASE SPEC]' "$src/main_lower"

  row_of=standalone_row
  each_row "$lowering/alone.tsv"
  each_row "$lowering/cases.tsv"
}

check_lower_cases() {
  build lower_represented
  row_of=represented_row
  each_row "$lowering/represented.tsv"
}

# lowers DIR
lowers() {
  status=0
  "$src/main_modules" "$1/spec" "$1/work" >"$work/stdout" 2>"$work/stderr" || status=$?
  [ "$status" -eq 0 ] || return 0
  for module in representation_fields representation_base; do
    (cd "$1/work" && lyr check --dependent --export "$module.exp" "$module.lyr")
  done
  "$src/main_lower" "$1/work/representation_fields.exp" "$1/work/representation_base.exp" \
    "$1/spec" >"$work/stdout" 2>"$work/stderr" || status=$?
}

# renamed NAME
renamed() {
  dir="$work/renamed-$1"
  mkdir "$dir" "$dir/spec" "$dir/work"
  for file in "$root"/spec/*.lyr; do
    sed "s/\\<$1\\>/renamed_$1/g" "$file" >"$dir/spec/$(basename "$file")"
  done
  lowers "$dir"
  [ "$status" -eq 1 ] || fail "renamed $1: status $status"
  [ ! -s "$work/stdout" ] || fail "renamed $1: output on stdout"
  grep -qxF -- "codegen: \"$1\" is declared but is not a function or constant in the export" \
    "$work/stderr" || fail "renamed $1: refused for another reason: $(cat "$work/stderr")"
  echo "rejected: renamed $1"
}

check_lower_unsupported() {
  build main_modules
  build main_lower
  count=0
  for source in "$root"/codegen/unsupported/*.lyr; do
    [ -f "$source" ] || continue
    name=$(basename "$source" .lyr)
    dir="$work/unsupported-$name"
    wanted=$(sed -n '1s|^// expect: ||p' "$source")
    [ -n "$wanted" ] || fail "$name: the first line has no expectation"
    mkdir "$dir" "$dir/spec" "$dir/work"
    cp "$root"/spec/*.lyr "$source" "$dir/spec/"

    lowers "$dir"
    [ "$status" -eq 1 ] || fail "$name: status $status"
    [ ! -s "$work/stdout" ] || fail "$name: output on stdout"
    grep -qF -- "$wanted" "$work/stderr" ||
      fail "$name: refused for another reason: $(cat "$work/stderr")"
    echo "rejected: $name: $(cat "$work/stderr")"
    count=$((count + 1))
  done
  [ "$count" -gt 0 ] || fail "no unsupported example"
  echo "unsupported examples: $count"

  # One name that only has a meaning and one that is expanded.
  renamed judge_access
  renamed choose
}

check_shared() {
  build_small() {
    (cd "$src" && lyr check --dialect full "$1.lyr")
    (cd "$src" && lyr build --dialect full "$1.lyr" --out "$1")
  }
  build_small shared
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
