#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
node_modules/.bin/tsx check.ts > output/check.log 2>&1 || { cat output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "markmap-outline-states: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
grep "^KNOWN FAIL" output/check.log
echo "markmap-outline-states: OK"
