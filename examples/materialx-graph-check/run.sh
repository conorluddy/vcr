#!/usr/bin/env bash
# MaterialX: author and check documents, run the generated ESSL in Chromium, judge it against formulas, diff with expected/.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  "${PYTHON:-python3}" -c 'import sys; sys.exit(sys.version_info < (3, 12))' || { echo "Python 3.12 or newer is needed" >&2; exit 1; }
  "${PYTHON:-python3}" -m venv output/venv
  output/venv/bin/python -m pip --disable-pip-version-check -q install --only-binary :all: -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
rm -rf output/run && mkdir -p output/run
PY=output/venv/bin/python
"$PY" graph_check.py author output/run
# Chromium reads proxy variables. A dead address means a stray request fails here instead of leaving through a proxy.
env http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9 \
  HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9 \
  timeout 90 node render.mjs output/run
"$PY" graph_check.py judge output/run
if [[ "${1:-}" == "--record" ]]; then cp output/run/result.json expected/result.json; echo "materialx-graph-check: recorded expected/"; exit 0; fi
diff -u expected/result.json output/run/result.json
echo "materialx-graph-check: OK"
