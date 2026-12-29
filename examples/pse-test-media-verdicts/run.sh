#!/usr/bin/env bash
# The clips this makes flash by design. They stay in output/; look only at output/sheet.png.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
COMMIT=5ab24fec9de3c320b19d46b82bebf8731f92bd2f
SHA256=9474b687d1a01da62a5512ec4bad9ce28d58c947817b461da9a4e062c94ff60f
command -v ffmpeg >/dev/null || { echo "ffmpeg not on PATH" >&2; exit 1; }
mkdir -p output expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  python3.12 -m venv output/venv
  output/venv/bin/pip install --disable-pip-version-check -q -r requirements.txt
  cp requirements.txt output/venv/
fi
[[ -f output/src.tgz ]] || curl -fsSL -o output/src.tgz "https://codeload.github.com/traceRERC/pse-test-media/tar.gz/$COMMIT"
echo "$SHA256  output/src.tgz" | sha256sum -c --quiet
rm -rf output/src && mkdir output/src
tar xzf output/src.tgz -C output/src --strip-components=1
export PATH="$PWD/output/venv/bin:$PATH" # the tool starts "python" from PATH
MODE=() ; [[ "${1:-}" == "--all" ]] && MODE=(--all) # every listed case, codec and IRIS run; minutes, not diffed
python check.py "${MODE[@]}" > output/check.log 2> output/check.err || { tail -20 output/check.err >&2; exit 1; }
cat output/check.log
if [[ "${1:-}" == "--all" ]]; then
  echo "wrote output/facts-all.json and output/measured-all.json"
elif [[ "${1:-}" == "--record" ]]; then
  cp output/facts.json expected/facts.json
  echo "recorded expected/facts.json"
else
  diff expected/facts.json output/facts.json
  echo "pse-test-media-verdicts: OK"
fi
