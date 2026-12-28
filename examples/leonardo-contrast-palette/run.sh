#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/*.json output/sheet.png
npx tsx check.ts
npx tsx check.ts --repeat
cmp output/rows.json output/rows-repeat.json
echo "pass  repeat_identical"
npx tsx sheet.ts
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "leonardo-contrast-palette: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "leonardo-contrast-palette: OK"
