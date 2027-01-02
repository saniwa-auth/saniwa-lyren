# check_cases DIR MODULE LOG
# What a comparison costs the checker is not known beforehand, so a module over capacity is halved.
check_cases() (
  status=0
  (cd "$1" && lyr check --dependent "$2.lyr") >"$3" 2>&1 || status=$?
  [ "$status" -ne 0 ] || return 0
  grep -q 'error\[E39\] Dependent checker capacity exceeded' "$3" || return "$status"
  total=$(grep -c '^let {pub} case_' "$1/$2.lyr")
  [ "$total" -gt 1 ] || return "$status"
  for half in 1 2; do
    awk -v half="$half" -v first="$((total / 2))" '
      /^let \{pub\} case_/ { count++; if ((count <= first) != (half == 1)) next }
      { print }
    ' "$1/$2.lyr" >"$1/$2_$half.lyr"
    check_cases "$1" "$2_$half" "$3" || return $?
  done
)

# A shard I/N takes every Nth item from the Ith one, counting from 1.
valid_shard() {
  case $1 in
    *[!0-9/]* | */*/*) return 1 ;;
    [1-9]*/[1-9]*) [ "${1%/*}" -le "${1#*/}" ] ;;
    *) return 1 ;;
  esac
}

# in_shard NUMBER SHARD
in_shard() {
  [ "$((($1 - 1) % ${2#*/}))" -eq "$((${2%/*} - 1))" ]
}
