fail() {
  echo "FAIL: $*" >&2
  exit 1
}

claim_output() {
  [ -z "$(ls -A "$out")" ] || [ -f "$out/observed-$target" ] ||
    fail "$out is not empty and was not written by this script"
  : >"$out/observed-$target"
  rm -rf "$out/build" "$out/correct" "$out/mutations"
  mkdir -p "$out/build/misuse" "$out/mutations"
}

write_observer() {
  node "$root/codegen/observe-$target.ts" program "$root/generated/program/exchange.json" \
    "$root/$1" "$out/build/observer"
}

prove() {
  mkdir -p "$2"
  cp "$root"/spec/*.lyr "$2/"
  node "$root/codegen/observe-$target.ts" proofs "$root/spec" "$root/generated/program/exchange.json" \
    "$2" "$1" >"$2/cases.list"
}

observe_mutations() {
  number=0
  checked=0
  for patch in "$root"/mutations/"$target"/*.patch; do
    number=$((number + 1))
    in_shard "$number" "$2" || continue
    checked=$((checked + 1))
    name=$(basename "$patch" .patch)
    dir="$out/build/$name"
    echo "== mutation $name"
    prepare "$dir"
    (cd "$dir" && GIT_CEILING_DIRECTORIES="$out/build" git apply "$patch")
    if cmp -s "$root/$1" "$dir/$1"; then
      fail "$name changed nothing"
    fi
    observe "$dir" "$out/mutations/$name"
  done
  [ "$checked" -gt 0 ] || fail "no mutation was observed"
}
