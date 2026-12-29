#!/usr/bin/env bash
# Store screenshot set rendered by the open-assets CLI, judged against a separate Playwright render, then a diff with expected/.
set -euo pipefail
cd "$(dirname "$0")"
# Chromium reads proxy variables. A dead address means a stray request fails here instead of leaving through a proxy.
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
unset "${!OPEN_ASSETS_@}"
rm -rf output && mkdir -p output/home expected
export XDG_CACHE_HOME="$PWD/output/home"
# The tool has no option for browser flags; Chromium will not start as root without this Puppeteer variable.
if [[ "$(id -u)" == 0 ]]; then export PUPPETEER_DANGEROUS_NO_SANDBOX=true; fi
node_modules/.bin/tsx check.ts > output/check.log 2>&1 || { tail -40 output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "open-assets-store-set: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "open-assets-store-set: OK"
