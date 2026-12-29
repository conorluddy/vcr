#!/usr/bin/env bash
# Converts generated DNGs of known colour with a pinned rawtoaces and judges the EXRs against the formula.
# ./run.sh --record writes expected/facts.json; plain ./run.sh compares with it. The first run builds (about 2 minutes).
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected
./build.sh
PY=output/venv/bin/python
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  python3 -m venv output/venv
  "$PY" -m pip install -q --disable-pip-version-check --no-deps -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
rm -f output/facts.json output/measured.json output/contact.png
"$PY" judge.py
rm -rf output/work/camera
if [[ "${1:-}" == "--record" ]]; then
  cp output/facts.json expected/facts.json
  echo "rawtoaces-dng-ingest: recorded"
else
  diff -u expected/facts.json output/facts.json
  echo "rawtoaces-dng-ingest: OK"
fi
