#!/usr/bin/env bash
# Bake and draw twice with REBOUND, then compare positions and pixels with independent solutions.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
PYTHON="${PYTHON:-python3}"
mkdir -p output expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  "$PYTHON" -m venv output/venv
  output/venv/bin/pip --disable-pip-version-check install -q -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
output/venv/bin/python taylor.py output/taylor.npy &
taylor=$!
output/venv/bin/python render.py output/frames &
first=$!
output/venv/bin/python render.py output/again reverse
wait "$first"
wait "$taylor"
output/venv/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; fi
diff -u expected/result.json output/result.json
echo "OK: rebound-orbit-bake"
