#!/usr/bin/env bash
# Fetch SFX Kit at a pinned commit, measure every sound, place seven on a beat sheet, and diff the facts against expected/.
set -euo pipefail
cd "$(dirname "$0")"
PYTHON="${PYTHON:-python3}"
COMMIT=71815349a59fd9aa157fd61fedb2ae8482c96f39  # tag v1.0.0
SHA256=31033237288175cf1bb8465a2b69597456c73956acf74ff390b43390ba87eb4b
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "ffmpeg and ffprobe are needed to measure and mix." >&2; exit 1; }
mkdir -p output expected
find output -mindepth 1 -maxdepth 1 ! -name venv ! -name pack.tgz -exec rm -rf {} +
if [[ ! -f output/pack.tgz ]]; then
  curl -fsSL --retry 3 -o output/pack.part "https://codeload.github.com/wyzowl/sfx-kit/tar.gz/$COMMIT"
  mv output/pack.part output/pack.tgz
fi
echo "$SHA256  output/pack.tgz" | sha256sum -c --quiet - || { echo "The archive is not the one measured here. Delete output/pack.tgz to fetch it again." >&2; exit 1; }
mkdir output/pack
tar -xzf output/pack.tgz -C output/pack --strip-components=1
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  "$PYTHON" -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
OPENBLAS_NUM_THREADS=1 output/venv/bin/python -IB judge.py  # -I ignores PYTHONDONTWRITEBYTECODE, so -B
if [[ "${1:-}" == "--record" ]]; then cp output/facts.json expected/facts.json; echo "sfx-kit-sync-placement: recorded expectations"; exit 0; fi
diff -u expected/facts.json output/facts.json
echo "sfx-kit-sync-placement: OK"
