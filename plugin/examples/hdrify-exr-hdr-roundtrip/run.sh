#!/usr/bin/env bash
# hdrify against OpenEXR, a Radiance codec, libultrahdr, libjxl and published formulas. --record rewrites expected/.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
PY="$PWD/output/venv/bin/python"
mkdir -p output expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  python3 -m venv --clear output/venv
  "$PY" -m pip --disable-pip-version-check install -q -r requirements.txt
  cp requirements.txt output/venv/
fi
rm -rf output/in output/out output/*.json output/contact.png
"$PY" make_inputs.py
pnpm -s exec tsx run.ts
"$PY" check.py
if [[ "${1:-}" == "--record" ]]; then
  cp output/summary.json expected/summary.json
  echo "recorded expected/summary.json"
  exit 0
fi
diff -u expected/summary.json output/summary.json
echo "hdrify-exr-hdr-roundtrip: OK ($("$PY" -c 'import json; s = json.load(open("output/summary.json")); print(s["passed"], "of", s["total"])') checks pass)"
