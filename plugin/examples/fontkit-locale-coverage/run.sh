#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
[[ -x node_modules/.bin/tsx ]] || { echo "Run pnpm install at the repository root first." >&2; exit 1; }
mkdir -p output expected
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  PYTHON="$(command -v python3.12 || command -v python3.13 || command -v python3)"
  rm -rf output/venv && "$PYTHON" -m venv output/venv
  output/venv/bin/pip install --quiet --disable-pip-version-check -r requirements.txt > output/pip.log 2>&1 || { cat output/pip.log >&2; exit 1; }
  cp requirements.txt output/venv/requirements.txt
fi
output/venv/bin/python -I oracle.py node_modules output > output/oracle.log 2>&1 || { cat output/oracle.log >&2; exit 1; }
node_modules/.bin/tsx check.ts
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "fontkit-locale-coverage: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "fontkit-locale-coverage: OK"
