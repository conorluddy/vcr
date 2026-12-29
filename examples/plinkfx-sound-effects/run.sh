#!/usr/bin/env bash
# Export the plinkfx catalogue, render it again in a second process, measure both, and diff the facts against expected/.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
PYTHON="${PYTHON:-python3}"
command -v ffmpeg >/dev/null || { echo "ffmpeg is needed to measure." >&2; exit 1; }
[[ -d node_modules/plinkfx ]] || { echo "Run 'pnpm install' at the repository root first." >&2; exit 1; }
mkdir -p output expected
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  "$PYTHON" -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
CLI=node_modules/plinkfx/dist/cli.js
node "$CLI" export output/all --variants > output/export.log & a=$!
node library.mjs output/library.json & b=$!
node "$CLI" check --all --json > output/check.json & c=$!
wait $a; wait $b
output/venv/bin/python measure.py  # while the check finishes
wait $c
output/venv/bin/python judge.py
if [[ "${1:-}" == "--record" ]]; then cp output/facts.json expected/facts.json; echo "plinkfx-sound-effects: recorded expectations"; exit 0; fi
diff -u expected/facts.json output/facts.json
echo "plinkfx-sound-effects: OK"
