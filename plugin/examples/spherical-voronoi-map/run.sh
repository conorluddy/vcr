#!/usr/bin/env bash
# Build the cells in two processes, draw them, and judge both with numpy and SciPy.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/*.json output/*.rgb output/*.png
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  python3.12 -m venv output/venv
  output/venv/bin/pip install -q -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
pnpm exec tsx build.ts output/build.json
pnpm exec tsx build.ts output/build-2.json
pnpm exec tsx traps.ts
pnpm exec tsx draw.ts
output/venv/bin/python judge.py
if [[ "${1:-}" == "--record" ]]; then cp output/facts.json expected/facts.json; fi
diff -u expected/facts.json output/facts.json
echo "OK: spherical-voronoi-map"
