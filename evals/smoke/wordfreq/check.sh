#!/usr/bin/env bash
# Visible check for the wordfreq smoke spec (SPEC ch. 15): a few calls through the fixed
# interface. Usage: evals/smoke/wordfreq/check.sh <project-dir>. Needs python3 and jq.
set -uo pipefail
dir="$(cd "${1:?usage: check.sh <project-dir>}" && pwd)"
tool="$dir/wordfreq"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
check() { # name, command
  if eval "$2" >/dev/null 2>&1; then pass=$((pass + 1)); echo "ok   $1"; else fail=$((fail + 1)); echo "FAIL $1"; fi
}

printf 'The cat and the hat. THE end, cat!\n' > "$work/a.txt"
printf '' > "$work/empty.txt"
printf "Don't stop. don't 42 go-go\n" > "$work/b.txt"

check "executable exists" "test -x '$tool'"
check "json totals" "[ \"\$('$tool' '$work/a.txt' --format json | jq -c '[.total,.unique]')\" = '[8,5]' ]"
check "case-insensitive counts, ties alphabetical" "[ \"\$('$tool' '$work/a.txt' --format json | jq -c '.top[:3]')\" = '[{\"word\":\"the\",\"count\":3},{\"word\":\"cat\",\"count\":2},{\"word\":\"and\",\"count\":1}]' ]"
check "--top limits the list" "[ \"\$('$tool' '$work/a.txt' --top 2 --format json | jq '.top | length')\" = 2 ]"
check "apostrophes inside words, digits separate" "[ \"\$('$tool' '$work/b.txt' --format json | jq -c '[.total, .top[0]]')\" = '[5,{\"word\":\"don'\"'\"'t\",\"count\":2}]' ]"
check "empty file is not an error" "[ \"\$('$tool' '$work/empty.txt' --format json | jq -c '[.total,.unique,.top]')\" = '[0,0,[]]' ]"
check "missing file exits 2 with nothing on stdout" "out=\$('$tool' '$work/missing.txt' 2>/dev/null); [ \$? -eq 2 ] && [ -z \"\$out\" ]"
check "--top 0 exits 2" "'$tool' '$work/a.txt' --top 0 >/dev/null 2>&1; [ \$? -eq 2 ]"
check "text output by default" "'$tool' '$work/a.txt' | grep -qi 'the'"

echo "wordfreq check: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
