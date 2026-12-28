#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
node check.mjs > output/metrics.json
ONLY_DIGEST=1 node check.mjs > output/second-digest.txt
diff output/digest.txt output/second-digest.txt
node sheet.mjs
if [[ "${1:-}" == "--record" ]]; then
  cp output/metrics.json expected/metrics.json
  echo "recorded expected/metrics.json"
  exit 0
fi
diff expected/metrics.json output/metrics.json
sed -n 's/^    "\([a-z0-9_]*\)": false,\{0,1\}$/KNOWN FAIL: \1/p' output/metrics.json
echo "material-seed-scheme: OK"
