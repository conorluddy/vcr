#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v magick > /dev/null || { echo "ImageMagick (magick) is required on PATH" >&2; exit 1; }
mkdir -p output/home output/tmp
if [[ ! -x output/venv/bin/rclip ]]; then
  python3.12 -m venv output/venv
  PIP_CACHE_DIR="$PWD/output/pip-cache" output/venv/bin/python -m pip --disable-pip-version-check -q install --require-hashes -r requirements.txt
fi
installed=$(output/venv/bin/python -m pip --disable-pip-version-check --no-cache-dir freeze)
[[ "$installed" == "rclip==5.1.5" ]] || { echo "venv does not match requirements.txt: $installed" >&2; exit 1; }
output/venv/bin/python -I fixture.py
if [[ "${1:-}" == "--record" ]]; then mkdir -p expected; cp output/checks.json expected/checks.json; echo "recorded expected/"; exit 0; fi
diff expected/checks.json output/checks.json && echo "rclip-text-query-rank: OK"
