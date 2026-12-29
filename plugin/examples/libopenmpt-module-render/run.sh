#!/usr/bin/env bash
# Usage: ./run.sh [--record]. The first run also builds openmpt123 (20 minutes on a busy 4-core machine, 10.5 of CPU time); later runs reuse it.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1

for tool in ffprobe python3; do
  command -v "$tool" >/dev/null || { echo "blocked: $tool is not on PATH" >&2; exit 2; }
done
python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))' || { echo "blocked: Python 3.12 or later is needed" >&2; exit 2; }
./build.sh

if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  python3 -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
output/venv/bin/python check.py "$@"
