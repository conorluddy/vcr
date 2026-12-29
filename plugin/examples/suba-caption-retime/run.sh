#!/usr/bin/env bash
# Synthetic speech at known times -> captions made wrong in a known way -> suba -> every cue against its known time.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
NAME=suba-caption-retime
command -v ffmpeg >/dev/null || { echo "$NAME: ffmpeg is required" >&2; exit 1; }
mkdir -p output expected
if ! cat requirements.txt requirements-compare.txt | cmp -s - output/venv/requirements.stamp; then
  rm -rf output/venv
  "${PYTHON:-python3}" -m venv output/venv
  output/venv/bin/python -m pip --disable-pip-version-check -q install --no-deps -r requirements.txt -r requirements-compare.txt
  cat requirements.txt requirements-compare.txt > output/venv/requirements.stamp
fi
py=output/venv/bin/python
if ! cat speech.py cases.py requirements.txt | cmp -s - output/speech.stamp; then  # the speech and films are kept until their source changes
  rm -rf output/speech.stamp output/work output/cache
  $py speech.py output
  $py -c "import cases; cases.build()"
  cat speech.py cases.py requirements.txt > output/speech.stamp
fi
if [[ "${1:-}" == "--sweep" ]]; then exec $py sweep.py; fi
rm -f output/{checks,measured}.json output/contact.png
$py check.py
$py sheet.py
if [[ "${1:-}" == "--record" ]]; then cp output/checks.json expected/checks.json; echo "recorded expected/"; fi
diff expected/checks.json output/checks.json || { echo "$NAME: output differs from expected/" >&2; exit 1; }
sed -nE '/"checks"/,/\}/s/^ +"(.*)": false,?$/KNOWN FAIL: \1/p' output/checks.json
echo "$NAME: OK"
