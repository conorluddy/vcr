#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/result.json output/shapes.svg
if [[ ! -x output/venv/bin/python ]]; then
  python3.12 -m venv output/venv
  output/venv/bin/pip install -q -r requirements.txt
fi
output/venv/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "shapely-polygon-ops: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "shapely-polygon-ops: OK"
