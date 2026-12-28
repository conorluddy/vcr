#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  python3.12 -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
PYTHONHASHSEED=1 output/venv/bin/python render.py 2> output/render.log || { cat output/render.log; exit 1; }
PYTHONHASHSEED=2 output/venv/bin/python render.py --repeat > output/repeat.json 2>> output/render.log
node_modules/.bin/tsx renderers.ts
output/venv/bin/python judge.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "xyzrender-molecule-turn: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "xyzrender-molecule-turn: OK"
