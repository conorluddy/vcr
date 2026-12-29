#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output/dl output/home output/cache
export HOME="$PWD/output/home" PIP_CACHE_DIR="$PWD/output/cache/pip" XDG_CACHE_HOME="$PWD/output/cache/xdg" \
  TORCH_HOME="$PWD/output/cache/torch" HF_HOME="$PWD/output/cache/hf" PYTHONDONTWRITEBYTECODE=1
COMMIT=2b90b9f5ceec907a1c18123530e92e794ad901a4
SOURCE_URL="https://codeload.github.com/facebookresearch/sam2/tar.gz/$COMMIT"
MODEL_URL="https://dl.fbaipublicfiles.com/segment_anything_2/092824/sam2.1_hiera_tiny.pt"
MODEL=output/dl/sam2.1_hiera_tiny.pt

fetch() { # url file sha256
  [[ -f "$2" ]] || curl -sSfL -A vcr-evidence --max-filesize 1000000000 -o "$2" "$1"
  echo "$3  $2" | shasum -a 256 -c - > /dev/null || { echo "$2: SHA-256 mismatch, expected $3; delete it and rerun" >&2; exit 1; }
}
fetch "$SOURCE_URL" output/dl/sam2.tar.gz 1f2fbfad3ffa38110368abac76c6ef9df9c282a66d5c2807bc94abf4d2fb30f8
fetch "$MODEL_URL" "$MODEL" 7402e0d864fa82708a20fbd15bc84245c2f26dff0eb43a4b5b93452deb34be69

PYTHON=output/venv/bin/python
pip() { "$PYTHON" -m pip --disable-pip-version-check "$@"; }
if ! "$PYTHON" -c "import sam2" 2> /dev/null; then
  rm -rf output/venv output/src
  "${PYTHON312:-python3.12}" -m venv output/venv
  pip install -q -r requirements.txt
  mkdir -p output/src
  tar -xzf output/dl/sam2.tar.gz -C output/src
  SAM2_BUILD_CUDA=0 pip install -q --no-deps --no-build-isolation "./output/src/sam2-$COMMIT"
fi
pip freeze --all | grep -v -e '^pip=' -e '^SAM-2 ' | diff requirements.txt - || { echo "venv does not match requirements.txt; delete output/venv and rerun" >&2; exit 1; }

# From here on: offline, for this process tree only.
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HTTPS_PROXY=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9 NO_PROXY=
if curl -sf -A vcr-evidence --max-time 20 -o output/should-not-exist "$MODEL_URL"; then
  echo "a download succeeded through the dead proxy, so the offline test means nothing" >&2; exit 1
fi

quiet() { "$@" 2> output/stderr.log || { tail -30 output/stderr.log >&2; exit 1; }; }
rm -rf output/clips output/run-a output/run-b
quiet "$PYTHON" generate.py output/clips > /dev/null
quiet "$PYTHON" track.py "$MODEL" output/clips output/run-a clean occlusion distractor leave
quiet "$PYTHON" track.py "$MODEL" output/clips output/run-b clean
quiet "$PYTHON" check.py output/clips output/run-a output/run-b output
quiet "$PYTHON" probes.py "$MODEL" output/clips output/run-a output
quiet "$PYTHON" sheet.py output/clips output/run-a output/sheet.png

if [[ "${1:-}" == "--record" ]]; then
  mkdir -p expected
  cp output/checks.json output/probes.json expected/
  echo "recorded expected/"
  exit 0
fi
diff expected/checks.json output/checks.json
diff expected/probes.json output/probes.json
echo "sam2-click-track-mask: OK"
