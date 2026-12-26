#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
node check.mjs
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "bwip-js-qr-roundtrip: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "bwip-js-qr-roundtrip: OK"
