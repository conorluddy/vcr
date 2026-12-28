#!/usr/bin/env bash
# Reference values from Python, the scene from satellite.js, then compare the two.
set -euo pipefail
cd "$(dirname "$0")"
PYTHON="${PYTHON:-python3}"
mkdir -p output expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  "$PYTHON" -m venv output/venv
  output/venv/bin/pip --disable-pip-version-check install -q -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
output/venv/bin/python -I reference.py
pnpm exec tsx build.ts
pnpm exec tsx capture.ts
pnpm exec tsx check.ts
if [[ "${1:-}" == "--record" ]]; then cp output/facts.json expected/facts.json; fi
diff -u expected/facts.json output/facts.json
echo "OK: satellite-ground-track"
