fail() {
  echo "FAIL: $*" >&2
  exit 1
}

copy_exports() {
  cp "$root/codegen/testdata/exchange.exp" "$1/representation_fields.exp"
  cp "$root/codegen/testdata/standard.exp" "$1/representation_base.exp"
}

claim_output() {
  [ -z "$(ls -A "$out")" ] || [ -f "$out/observed-$target" ] ||
    fail "$out is not empty and was not written by this script"
  : >"$out/observed-$target"
  rm -rf "$out/build" "$out/correct" "$out/mutations"
  mkdir -p "$out/build/base" "$out/build/misuse" "$out/mutations"
}

generate() {
  echo "== generate"
  copy_exports "$out/build/base"
  node "$root/codegen/main.ts" "$target" "$root/spec" "$out/build/base" >"$out/build/base/$1"
  cmp "$root/$2" "$out/build/base/$1" || fail "$2 differs from the generator output"
  node "$root/codegen/observe-$target.ts" program "$root/spec" "$out/build/base" >"$out/build/$3"
}

prove() {
  mkdir -p "$2"
  cp "$root"/spec/*.lyr "$2/"
  copy_exports "$2"
  node "$root/codegen/observe-$target.ts" proofs "$root/spec" "$2" "$1" >"$2/cases.list"
}

observe_mutations() {
  for patch in "$root"/mutations/"$target"/*.patch; do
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
}
