#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
node_modules/.bin/tsx layout.ts > output/layout.log 2>&1 || { cat output/layout.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "elkjs-ports-layout: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
# The diff above means these failures are the recorded ones, and no others.
grep '^FAIL ' output/layout.log | sed 's/^FAIL/KNOWN FAIL/'
echo "elkjs-ports-layout: OK"
