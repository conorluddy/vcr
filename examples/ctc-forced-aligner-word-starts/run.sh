#!/usr/bin/env bash
# NON-COMMERCIAL model (CC-BY-NC-4.0): private testing only. See README.md.
set -euo pipefail
cd "$(dirname "$0")"
for tool in say ffmpeg python3.12; do
  command -v "$tool" > /dev/null || { echo "$tool is required on PATH (macOS only)" >&2; exit 1; }
done
export HF_HOME="$PWD/output/cache/hf" TORCH_HOME="$PWD/output/cache/torch" XDG_CACHE_HOME="$PWD/output/cache/xdg" \
  PIP_CACHE_DIR="$PWD/output/cache/pip" NLTK_DATA="$PWD/output/cache/nltk" TMPDIR="$PWD/output/tmp" \
  HF_HUB_DISABLE_TELEMETRY=1
mkdir -p output/tmp output/model output/run

PYTHON=output/venv/bin/python
if [[ ! -x $PYTHON ]]; then
  python3.12 -m venv output/venv
  # build tools first, so the C++ extension is compiled with the pinned versions
  "$PYTHON" -m pip -q --disable-pip-version-check install $(grep -E '^(setuptools|wheel|pybind11)==' requirements.txt)
  "$PYTHON" -m pip -q --disable-pip-version-check install --no-build-isolation -r requirements.txt
fi

revision=49402e9577b1158620820667c218cd494cc44486
base=https://huggingface.co/MahmoudAshraf/mms-300m-1130-forced-aligner/resolve/$revision
while read -r sha name; do
  if [[ ! -f output/model/$name ]]; then
    curl -fsSL --retry 3 -A vcr-fixture -o "output/model/$name.part" "$base/$name"
    mv "output/model/$name.part" "output/model/$name"
  fi
  echo "$sha  output/model/$name" | shasum -a 256 -c --status || { echo "sha256 mismatch: $name" >&2; exit 1; }
done < model.sha256

"$PYTHON" build.py output/run
ffmpeg -nostdin -loglevel error -y -i output/run/paused.wav -ar 48000 -ac 2 output/run/paused48.wav
cp output/run/paused.words output/run/paused48.words
cp output/run/joined.wav output/run/rerun.wav
cp output/run/joined.words output/run/rerun.words
cp output/run/joined.wav output/run/offline.wav
cp output/run/joined.words output/run/offline.words

align() { # NAME [CLI flags]: writes output/run/NAME.json and NAME.txt
  local name=$1
  shift
  rm -f "output/run/$name.json"
  output/venv/bin/ctc-forced-aligner --audio_path "output/run/$name.wav" --text_path "output/run/$name.words" \
    --language eng --romanize --alignment_model output/model --device cpu "$@" > "output/run/$name.log" 2>&1 \
    || { cat "output/run/$name.log" >&2; exit 1; }
}
for name in joined paused paused48 rerun; do align "$name"; done
# added after the first run, informational only: the other --star_frequency
for name in joined paused; do
  cp "output/run/$name.wav" "output/run/$name-segment.wav"
  cp "output/run/$name.words" "output/run/$name-segment.words"
  align "$name-segment" --star_frequency segment
done

dead=http://127.0.0.1:9
(
  export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HTTPS_PROXY=$dead HTTP_PROXY=$dead ALL_PROXY=$dead NO_PROXY=
  align offline
)
if HTTPS_PROXY=$dead HTTP_PROXY=$dead ALL_PROXY=$dead NO_PROXY= \
  curl -fsSL --max-time 20 -A vcr-fixture -o output/tmp/should-not-exist "$base/config.json" 2> /dev/null; then
  echo "dead proxy did not block a download; the offline check means nothing" >&2
  exit 1
fi
cmp -s output/run/joined.json output/run/offline.json || { echo "offline result differs" >&2; exit 1; }

"$PYTHON" check.py output/run > output/checks.json
"$PYTHON" plot.py output/run # green: truth; red (top): default; yellow (bottom): segment
HF_HUB_OFFLINE=1 "$PYTHON" probes.py output/run output/model > output/probes.json 2> output/probes.log \
  || { cat output/probes.log >&2; exit 1; }

"$PYTHON" -c 'import json,sys; a,b=(json.load(open(p)) for p in sys.argv[1:]); json.dump({"checks":a,"probes":b},sys.stdout,indent=1,sort_keys=True); print()' \
  output/checks.json output/probes.json > output/observed.json
if [[ "${1:-}" == "--record" ]]; then
  mkdir -p expected
  cp output/observed.json expected/observed.json
  echo "recorded expected/"
  exit 0
fi
diff expected/observed.json output/observed.json
"$PYTHON" - <<'PY'
import json
checks = json.load(open("expected/observed.json"))["checks"]
for name in ("joined", "paused"):
    if not checks[name]["starts_pass"]:
        print(f"KNOWN FAIL: {name}: {checks[name]['starts_within_100ms']}/12 word starts within 100 ms (need 11)")
PY
echo "OK: ctc-forced-aligner-word-starts"
