#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))' || { echo "schemdraw-circuit-build: needs python3 3.12 or later" >&2; exit 1; }
  python3 -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
output/venv/bin/python check.py
node_modules/.bin/tsx capture.ts > output/capture.log 2>&1 || { cat output/capture.log >&2; exit 1; }
output/venv/bin/python contact.py
if [[ "${1:-}" == "--record" ]]; then
  cp output/drawing.json output/browser.json expected/
  echo "schemdraw-circuit-build: recorded expectations"
  exit 0
fi
diff -u expected/drawing.json output/drawing.json
diff -u expected/browser.json output/browser.json
echo "schemdraw-circuit-build: OK"
