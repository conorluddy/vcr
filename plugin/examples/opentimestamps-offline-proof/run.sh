#!/usr/bin/env bash
# Read shipped OpenTimestamps proofs, then stamp, upgrade and verify a clip against stand-ins on 127.0.0.1. No real calendar is contacted.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
VENV="$PWD/output/venv"
mkdir -p output/upstream/sha1 output/home expected
if ! cmp -s requirements.txt output/requirements.installed; then
  PYTHON=""
  for candidate in python3.13 python3.12 python3; do
    if "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; then PYTHON="$candidate"; break; fi
  done
  [[ -n "$PYTHON" ]] || { echo "needs Python 3.12 or later" >&2; exit 1; }
  rm -rf output/venv
  "$PYTHON" -m venv "$VENV"
  "$VENV/bin/python" -m pip --disable-pip-version-check -q install -r requirements.txt
  cp requirements.txt output/requirements.installed
fi
BASE=https://raw.githubusercontent.com/opentimestamps/opentimestamps-client/f3a9e92e4dcb89ed93396d71ec808b3290a438c4/examples
while read -r _ file; do
  [[ -f "output/upstream/$file" ]] || curl -fsSL --retry 2 -o "output/upstream/$file" "$BASE/$file"
done < upstream.sha256
(cd output/upstream && sha256sum --quiet -c ../../upstream.sha256)
# From here on: a dead proxy for everything but loopback, and a private home and cache. check.py also refuses non-loopback calendars.
for v in http_proxy https_proxy all_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY; do export "$v=http://127.0.0.1:9"; done
export no_proxy=127.0.0.1 NO_PROXY=127.0.0.1 HOME="$PWD/output/home" XDG_CACHE_HOME="$PWD/output/cache"
rm -rf output/cache
"$VENV/bin/python" check.py > output/check.log 2>&1 || { tail -30 output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "recorded expected/result.json"; fi
diff -u expected/result.json output/result.json
"$VENV/bin/python" -c 'import json; r=json.load(open("output/result.json")); print("failed checks:", r["failed"] or "none"); print("real calendar and block:", r["8 real calendar and real block"])'
echo "opentimestamps-offline-proof: OK"
