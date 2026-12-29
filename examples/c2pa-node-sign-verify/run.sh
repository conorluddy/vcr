#!/usr/bin/env bash
# Sign a PNG, a JPEG and an MP4 with c2pa-node, check them with other tools, then diff the facts with expected/.
set -euo pipefail
cd "$(dirname "$0")"
# A dead proxy: a stray request to any outside host fails here. Only the loopback stand-in server is reachable.
for v in http_proxy https_proxy all_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY; do export "$v=http://127.0.0.1:9"; done
export no_proxy=127.0.0.1 NO_PROXY=127.0.0.1
rm -rf output && mkdir -p output expected
./certs.sh output/certs > output/certs.log 2>&1 || { tail -20 output/certs.log >&2; exit 1; }
node_modules/.bin/tsx check.ts > output/check.log 2>&1 || { tail -40 output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "c2pa-node-sign-verify: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "c2pa-node-sign-verify: OK"
