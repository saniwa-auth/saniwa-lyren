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

# The full program cannot read claim modules, so the theorem names reach the tables through a generated module.
list_theorems() {
  for kind in requirement_id decision_id effect_id oauth_version stance; do
    constructors "$kind" "$1/standards/ids.lyr" >"$2/$kind" ||
      { echo "FAIL: cannot read $kind in standards/ids.lyr" >&2; return 1; }
  done
  tree=$1
  out=$2
  {
    while read -r id; do echo "cited_theorems $id ids.$id"; done <"$out/requirement_id"
    while read -r id; do echo "decision_theorems $id ids.$id"; done <"$out/decision_id"
    while read -r effect; do
      while read -r version; do
        while read -r stance; do
          echo "effect_theorems ${effect}_${version}_$stance ids.$effect ids.$version ids.$stance"
        done <"$out/stance"
      done <"$out/oauth_version"
    done <"$out/effect_id"
  } >"$out/claim_names"
  set -- "$tree"/proofs/*.lyr
  while read -r kind claim patterns; do
    file="$tree/standards/claims/$claim.lyr"
    [ ! -f "$file" ] || set -- "$@" "$file"
  done <"$out/claim_names"
  awk '
    function finish() {
      if (claim == "") return
      if (lines != "") { found[claim] = lines; return }
      printf "FAIL: %s_evidence names no theorem of proofs/\n", claim >"/dev/stderr"
      failed = 1
    }
    BEGIN {
      print "let env.core.mem.(ref)"
      print "let env.core.text.(str)"
      print "let env.ids"
      print "let env.ids.(decision_id, effect_id, oauth_version, requirement_id, stance)"
      signature["cited_theorems"] = "ref requirement_id -> str"
      signature["decision_theorems"] = "ref decision_id -> str"
      signature["effect_theorems"] = "ref effect_id -> ref oauth_version -> ref stance -> str"
    }
    FILENAME == ARGV[1] {
      total++
      group[total] = $1
      listed[total] = $2
      pattern[total] = $3
      for (i = 4; i <= NF; i++) pattern[total] = pattern[total] " " $i
      next
    }
    FNR == 1 {
      finish()
      depth = split(FILENAME, part, "/")
      module = part[depth]
      sub(/\.lyr$/, "", module)
      claim = part[depth - 1] == "claims" ? module : ""
      name = lines = ""
      importing = inside = 0
      split("", from)
      split("", seen)
    }
    { sub(/\/\/.*/, "") }
    claim == "" {
      if (/^let /) { name = $2 == "{pub}" ? $3 : ""; enumeration = /: type 0 :=/ }
      if (name == "") next
      proofs[module] = 1
      declared[module, name] = 1
      if (enumeration && $1 == "|") declared[module, $2] = 1
      if (/(^|[^A-Za-z0-9_])opaque($|[^A-Za-z0-9_])/) theorem[module, name] = 1
      next
    }
    index($0, "let env.") == 1 { importing = 1; import = "" }
    importing {
      import = import " " $0
      if (!index($0, ")")) next
      importing = 0
      sub(/^ *let env\./, "", import)
      split(import, side, /\.\(/)
      sub(/\).*/, "", side[2])
      count = split(side[2], list, /[ ,]+/)
      if (side[1] in proofs) for (i = 1; i <= count; i++) {
        if (list[i] == "") continue
        from[list[i]] = side[1]
        if ((side[1], list[i]) in declared) continue
        printf "FAIL: standards/claims/%s.lyr imports %s.%s, which proofs/ does not declare\n", claim, side[1], list[i] >"/dev/stderr"
        failed = 1
      }
      next
    }
    /^let / { inside = 0 }
    index($0, "let {pub} " claim "_evidence ") == 1 { inside = 1; sub(/^.*:=/, "") }
    inside {
      count = split($0, word, /[^A-Za-z0-9_]+/)
      for (i = 1; i <= count; i++) {
        w = word[i]
        if (!(w in from) || !((from[w], w) in theorem) || w in seen) continue
        seen[w] = 1
        lines = lines (lines == "" ? "" : "\\n") "- [`" w "`](../../proofs/" from[w] ".lyr)"
      }
    }
    END {
      finish()
      for (i = 1; i <= total; i++) {
        if (group[i] != group[i - 1]) printf "\nlet {pub} %s : %s :=\n", group[i], signature[group[i]]
        printf "  | %s -> \"%s\"\n", pattern[i], found[listed[i]]
      }
      exit failed
    }
  ' "$out/claim_names" "$@" >"$out/cited.lyr"
}

# A comment "// standards: <name>, <name>. <text>" in spec/ refers to declarations by name.
check_references() {
  awk '
    FILENAME != ARGV[1] && FILENAME != ARGV[2] && FILENAME != ARGV[3] {
      if (!match($0, /\/\/[ \t]*[Ss]tandards?[ \t]*:/)) next
      place = FILENAME
      sub(/^.*\/spec\//, "spec/", place)
      place = place ":" FNR
      comment = substr($0, RSTART)
      if (comment !~ /^\/\/ standards: [a-z0-9_]+(, [a-z0-9_]+)*(\. .+)?$/) {
        printf "FAIL: %s has a malformed reference: %s\n", place, comment >"/dev/stderr"
        failed = 1
        next
      }
      sub(/^\/\/ standards: /, "", comment)
      sub(/\. .*$/, "", comment)
      count = split(comment, name, /, /)
      for (i = 1; i <= count; i++) {
        references++
        if (name[i] in declared) continue
        printf "FAIL: %s refers to %s, which standards/ does not declare\n", place, name[i] >"/dev/stderr"
        failed = 1
      }
      next
    }
    { declared[$1] = 1 }
    END {
      if (!references) { print "FAIL: spec/ has no reference to a declaration" >"/dev/stderr"; failed = 1 }
      exit failed
    }
  ' "$2/requirement_id" "$2/decision_id" "$2/effect_id" "$1"/spec/*.lyr
}

# Over-approximates use: a local variable that is named like a definition counts as a use of it.
check_citations() {
  awk '
    function add(node) { if (!(node in body)) { order[++total] = node; body[node] = ""; home[node] = module; place[node] = folder } }
    function read_uses(node,   text, token, after_dot, depth, pending, waiting, i) {
      text = source[node]
      while (match(text, /[A-Za-z0-9_]+|[^A-Za-z0-9_ \t]/)) {
        token = substr(text, RSTART, RLENGTH)
        text = substr(text, RSTART + RLENGTH)
        if (token ~ /^[A-Za-z0-9_]/) {
          if (!after_dot) pending[++waiting] = token
          after_dot = 0
          continue
        }
        # Inside parentheses, the names before a colon are field labels or bound variables.
        if (token != ":" || depth == 0) for (i = 1; i <= waiting; i++) body[node] = body[node] " " pending[i]
        waiting = 0
        after_dot = token == "."
        if (token == "(") depth++
        if (token == ")") depth--
      }
      for (i = 1; i <= waiting; i++) body[node] = body[node] " " pending[i]
    }
    # An exception covers no definition in spec/ that it uses, so that each unused rule needs its own reason.
    function visit(start, excepted,   stack, top, node, i, count, word, next_node) {
      stack[top = 1] = start
      while (top > 0) {
        node = stack[top--]
        if (node in reached) continue
        reached[node] = 1
        if (node in source) read_uses(node)
        count = split(body[node], word, " ")
        for (i = 1; i <= count; i++) {
          next_node = ((home[node], word[i]) in from ? from[home[node], word[i]] : home[node]) "." word[i]
          if (!(next_node in body) || next_node in reached) continue
          if (!excepted || place[next_node] != "spec") stack[++top] = next_node
        }
      }
    }
    function whole_module(entry,   i, count) {
      for (i = 1; i <= total; i++) if (order[i] in checked && home[order[i]] ".*" == entry) {
        if (order[i] in reached) {
          problem("standards/uncited.txt lists " entry ", but a claim uses " order[i])
          return
        }
        member[++members] = order[i]
        count++
      }
      if (!count) problem("standards/uncited.txt lists " entry ", which has no rule or public theorem")
    }
    function problem(text) { printf "FAIL: %s\n", text >"/dev/stderr"; failed = 1 }
    FILENAME == ARGV[1] {
      if (/^[ \t]*(#.*)?$/) next
      if (!match($0, /^[a-z0-9_]+\.([a-z0-9_]+|\*): [^ ]/)) {
        problem("standards/uncited.txt has a line without a name and a reason: " $0)
        next
      }
      entry = substr($0, 1, index($0, ":") - 1)
      if (entry in allowed) problem("standards/uncited.txt lists " entry " twice")
      allowed[entry] = 1
      entries[++listed] = entry
      next
    }
    FNR == 1 {
      depth = split(FILENAME, part, "/")
      module = part[depth]
      sub(/\.lyr$/, "", module)
      folder = part[depth - 1]
      node = ""
      importing = 0
    }
    { sub(/\/\/.*/, "") }
    index($0, "let env.") == 1 { importing = 1; import = ""; node = "" }
    importing {
      import = import " " $0
      if (import ~ /\.\(/ && !index($0, ")")) next
      importing = 0
      sub(/^ *let env\./, "", import)
      if (split(import, side, /\.\(/) < 2) next
      sub(/\).*/, "", side[2])
      count = split(side[2], list, /[ ,]+/)
      for (i = 1; i <= count; i++) if (list[i] != "") from[module, list[i]] = side[1]
      next
    }
    /^let / {
      public = $2 == "{pub}"
      name = public ? $3 : $2
      node = module "." name
      add(node)
      if (folder == "spec") checked[node] = 1
      if (folder == "proofs" && public) candidate[node] = 1
      if (folder == "claims" && (name == module "_claim" || name == module "_evidence")) roots[++starts] = node
      enumeration = /: type 0 :=/
    }
    node != "" {
      if (/(^|[^A-Za-z0-9_])opaque($|[^A-Za-z0-9_])/ && node in candidate) checked[node] = 1
      if (enumeration && $1 == "|") { add(module "." $2); body[module "." $2] = name }
      source[node] = source[node] " " $0
    }
    END {
      for (i = 1; i <= starts; i++) visit(roots[i], 0)
      for (i = 1; i <= listed; i++) {
        if (entries[i] ~ /\*$/) whole_module(entries[i])
        else if (!(entries[i] in checked)) problem("standards/uncited.txt lists " entries[i] ", which is no rule or public theorem")
        else if (entries[i] in reached) problem("standards/uncited.txt lists " entries[i] ", but a claim uses it")
      }
      for (i = 1; i <= listed; i++) if (entries[i] in checked) visit(entries[i], 1)
      for (i = 1; i <= members; i++) visit(member[i], 1)
      for (i = 1; i <= total; i++) if (order[i] in checked) {
        seen++
        if (!(order[i] in reached)) problem(order[i] " is used by no claim and is not in standards/uncited.txt")
      }
      if (!starts || !seen) problem("found no claim or no rule to check")
      exit failed
    }
  ' "$1/standards/uncited.txt" "$1"/spec/*.lyr "$1"/proofs/*.lyr "$1"/standards/claims/*.lyr
}

build_tables() {
  mkdir "$2/standards" && cp "$1"/standards/*.lyr "$2/cited.lyr" "$2/standards/" || return
  # The full dialect cannot import constructors from a type declared with ": type 0", which the dependent checks require.
  sed 's/^\(let {pub} [a-z0-9_]*\) : type 0 := ($/\1 := (/' "$1/standards/ids.lyr" \
    >"$2/standards/ids.lyr" || return
  # One native program for all the output exceeds the generator's limits at about 100 requirements.
  for output in print_en:conformance.md print_ja:conformance.ja.md print_items:items print_treatments:treatments; do
    file="$2/standards/${output#*:}"
    (cd "$2/standards" && lyr run --interpret --dialect full "${output%%:*}.lyr") >"$file.out" || return
    [ "$(tail -n 1 "$file.out")" = 'value ()' ] ||
      { echo "FAIL: unexpected last line from standards/${output%%:*}.lyr" >&2; return 1; }
    sed '$d' "$file.out" >"$file" || return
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

# The binding goes into a copy of the module, because importing the module exceeds the checker capacity.
check_claim() {
  printf '\nlet bound : %s_claim := %s_evidence\n' "$2" "$2" >>"$1/$2.lyr"
  code=0
  (cd "$1" && lyr check --dependent "$2.lyr") </dev/null >"$1/$2.log" 2>&1 || code=$?
  cat "$1/$2.log"
  [ "$code" -ne 0 ] || return 0
  if [ -s "$1/$2.log" ]; then
    echo "FAIL: the evidence for $2 does not check" >&2
  else
    echo "FAIL: lyr printed nothing for $2. The checker capacity may be exceeded" >&2
  fi
  return 1
}

check_evidence() {
  while read -r claim support; do
    file="$1/standards/claims/$claim.lyr"
    case $support in
      met | partly | partly_proven)
        [ -f "$file" ] ||
          { echo "FAIL: $claim is $support but has no standards/claims/$claim.lyr" >&2; return 1; } ;;
      *)
        [ ! -f "$file" ] ||
          { echo "FAIL: $claim is $support but has standards/claims/$claim.lyr" >&2; return 1; } ;;
    esac
  done <"$2/standards/treatments"
  for file in "$1"/standards/claims/*.lyr; do
    claim=$(basename "$file" .lyr)
    [ "$claim" = vocabulary ] || grep -q "^$claim " "$2/standards/treatments" ||
      { echo "FAIL: standards/claims/$claim.lyr names no requirement, design decision or effect" >&2; return 1; }
  done
  [ "$evidence" != no ] || return 0
  mkdir "$2/evidence" && cp "$1"/spec/*.lyr "$1"/proofs/*.lyr "$1"/standards/claims/*.lyr "$2/evidence/" ||
    return
  while read -r claim support; do
    [ "$evidence" = yes ] || [ "$evidence" = "$claim" ] || continue
    case $support in
      met | partly | partly_proven) check_claim "$2/evidence" "$claim" || return ;;
    esac
  done <"$2/standards/treatments"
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
  echo "== theorems"
  list_theorems "$1" "$2" || return
  echo "== references"
  check_references "$1" "$2" || return
  echo "== program"
  build_tables "$1" "$2" || return
  echo "== completeness"
  check_complete "$1" "$2" || return
  echo "== evidence"
  check_evidence "$1" "$2" || return
  echo "== citations"
  check_citations "$1" || return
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
  list_theorems "$root" "$work/print" >&2
  build_tables "$root" "$work/print" >&2
  cat "$work/print/standards/$table"
  exit 0
fi

evidence=yes
check_tree "$root" "$work/base"

for patch in "$root"/mutations/standards/*.patch; do
  name=$(basename "$patch" .patch)
  dir="$work/$name"
  log="$dir/check.log"
  echo "== mutation $name"
  errors=1
  evidence=no
  case $name in
    rename-theorem)
      stage=theorems errors=0
      message='FAIL: standards/claims/code_reuse_denied.lyr imports properties.at_most_twice'
      cause='which proofs/ does not declare' ;;
    wrong-theorem)
      stage=evidence evidence=code_expires_shortly message='error[E37] Argument type mismatch.'
      cause='FAIL: the evidence for code_expires_shortly does not check' ;;
    wrong-effect-theorem)
      stage=evidence evidence=redirect_uri_omission_oauth_2_0_third_party
      message='error[E38] Declared result mismatch.'
      cause='FAIL: the evidence for redirect_uri_omission_oauth_2_0_third_party does not check' ;;
    drop-evidence)
      stage=evidence errors=0
      message='FAIL: matching_verifier_continues is partly'
      cause='but has no standards/claims/matching_verifier_continues.lyr' ;;
    drop-decision-evidence)
      stage=evidence errors=0
      message='FAIL: mismatched_redirect_uri_is_invalid is partly_proven'
      cause='but has no standards/claims/mismatched_redirect_uri_is_invalid.lyr' ;;
    extra-effect-evidence)
      stage=evidence errors=0
      message='FAIL: redirect_uri_omission_oauth_2_0_user is unproven'
      cause='but has standards/claims/redirect_uri_omission_oauth_2_0_user.lyr' ;;
    extra-evidence)
      stage=evidence errors=0
      message='FAIL: code_lifetime_is_limited is host_duty'
      cause='but has standards/claims/code_lifetime_is_limited.lyr' ;;
    rename-module)
      stage=evidence evidence=redirect_uri_omission_oauth_2_1_third_party
      message='error[E32] Unknown name' cause='let env.pkce2.(differs_never_allowed, oauth_2_1_requires_pkce)' ;;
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
    drop-uncited-entry)
      stage=citations errors=0
      message='FAIL: overwrite.never_overwritten is used by no claim' cause='is not in standards/uncited.txt' ;;
    extra-uncited-entry)
      stage=citations errors=0
      message='FAIL: standards/uncited.txt lists properties.at_most_once' cause='but a claim uses it' ;;
    unknown-uncited-entry)
      stage=citations errors=0
      message='FAIL: standards/uncited.txt lists overwrite.always_overwritten'
      cause='which is no rule or public theorem' ;;
    add-uncited-rule)
      stage=citations errors=0
      message='FAIL: issue.accept_every_issue is used by no claim' cause='is not in standards/uncited.txt' ;;
    add-rule-of-exception)
      stage=citations errors=0
      message='FAIL: issue.accept_every_issue is used by no claim' cause='is not in standards/uncited.txt' ;;
    add-rule-named-as-field)
      stage=citations errors=0
      message='FAIL: model.client is used by no claim' cause='is not in standards/uncited.txt' ;;
    unknown-reference)
      stage=references errors=0
      message='FAIL: spec/redemption.lyr:183 refers to invalid_client_errors'
      cause='which standards/ does not declare' ;;
    malformed-reference)
      stage=references errors=0
      message='FAIL: spec/redemption.lyr:156 has a malformed reference' cause='code_reuse_denied code_reuse_revokes' ;;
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
    diff -r -q "$root/spec" "$dir/tree/spec" >/dev/null &&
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
