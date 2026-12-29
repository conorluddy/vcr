#!/usr/bin/env bash
# Hand-drawn fonts through monobit, read back without it, drawn by PixiJS, diffed with expected/. --record rewrites expected/.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
VENV="$PWD/output/venv"
mkdir -p output expected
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
# Everything after the install is offline: a stray request fails at a dead port. monobit-banner's cache stays here too.
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
export XDG_CACHE_HOME="$PWD/output/cache"
"$VENV/bin/python" check.py convert > output/convert.log 2>&1 || { tail -20 output/convert.log >&2; exit 1; }
node_modules/.bin/tsx capture.ts > output/capture.log 2>&1 || { tail -20 output/capture.log >&2; exit 1; }
"$VENV/bin/python" check.py judge > output/result.json
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "recorded expected/result.json"; fi
diff -u expected/result.json output/result.json
"$VENV/bin/python" check.py summary
echo "monobit-bitmap-font: OK"
