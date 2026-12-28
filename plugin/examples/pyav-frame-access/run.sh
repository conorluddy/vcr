#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/*.json output/*.mp4 output/*.png
python=$(command -v python3.13 || command -v python3.12 || command -v python3)
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  "$python" -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
output/venv/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "pyav-frame-access: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "pyav-frame-access: OK"
