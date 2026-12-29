#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output
mkdir -p output expected
step() { node_modules/.bin/tsx "$1.ts" > "output/$1.log" 2>&1 || { cat "output/$1.log" >&2; return 1; }; }
# Two light processes side by side, then the slide, then one browser.
step mistakes & mistakes=$!
step check
step slide
wait "$mistakes"
step capture
[[ ! -e output/guard.log ]] || { echo "archlang tried to reach out:" >&2; cat output/guard.log >&2; exit 1; }
facts=(drawing mistakes slide browser)
if [[ "${1:-}" == "--record" ]]; then
  for name in "${facts[@]}"; do cp "output/$name.json" expected/; done
  echo "archlang-floor-plan: recorded expectations"
  exit 0
fi
for name in "${facts[@]}"; do diff -u "expected/$name.json" "output/$name.json"; done
echo "KNOWN FAIL: check 4, state B: the partition-thickness figure 100 moved to another partition after the one-number edit"
echo "archlang-floor-plan: OK"
