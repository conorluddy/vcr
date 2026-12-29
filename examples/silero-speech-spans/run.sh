#!/usr/bin/env bash
# Speech at known positions -> silero-vad -> span errors. Diffs the verdicts against expected/. Linux x86_64 only.
# PyTorch comes from conda-forge (CPU build, env.lock); PyPI's Linux x86_64 wheel requires the CUDA libraries.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
NAME=silero-speech-spans
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "$NAME: env.lock is Linux x86_64 only" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "$NAME: ffmpeg is required" >&2; exit 1; }
mkdir -p output/models expected

fetch() {  # url sha256 destination
  [[ -f "$3" ]] && echo "$2  $3" | sha256sum -c --status && return
  curl -fsSL --retry 3 -o "$3.part" "$1"
  echo "$2  $3.part" | sha256sum -c --status || { rm -f "$3.part"; echo "$NAME: checksum mismatch: $1" >&2; exit 1; }
  mv "$3.part" "$3"
}
KOKORO=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1
fetch "$KOKORO/kokoro-v1.0.onnx" beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a output/models/kokoro-v1.0.onnx
fetch "$KOKORO/voices-v1.0.bin" bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d output/models/voices-v1.0.bin
fetch https://raw.githubusercontent.com/openai/whisper/main/tests/jfk.flac 63a4b1e4c1dc655ac70961ffbf518acd249df237e5a0152faae9a4a836949715 output/models/jfk.flac

# venv: speech source, torch-free route and judge. env: silero-vad as published, with PyTorch.
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  "${PYTHON:-python3}" -m venv output/venv
  output/venv/bin/python -m pip --disable-pip-version-check -q install --no-deps -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
if ! cmp -s env.lock output/env/env.lock; then
  fetch https://conda.anaconda.org/conda-forge/linux-64/micromamba-2.10.0-0.tar.bz2 9a97976244929bbae28fb1fae504e74a3e7e6d1932870e3a03321f01b7fbd07b output/models/micromamba.tar.bz2
  tar -xjf output/models/micromamba.tar.bz2 -C output/models bin/micromamba
  rm -rf output/env
  MAMBA_ROOT_PREFIX="$PWD/output/mamba" output/models/bin/micromamba create -y -q --no-rc -p "$PWD/output/env" --file env.lock
  output/env/bin/python -m pip --disable-pip-version-check -q install --root-user-action ignore --no-deps \
    silero-vad==6.3 onnxruntime==1.32.0 protobuf==7.37.1 flatbuffers==26.12.11
  rm -rf output/mamba
  cp env.lock output/env/env.lock
fi

venv=output/venv/bin/python env=output/env/bin/python
if ! cat speech.py requirements.txt | cmp -s - output/clips.stamp; then  # about 40 s, so kept until its source changes
  rm -f output/clips.*
  $venv speech.py output/models output
  cat speech.py requirements.txt > output/clips.stamp
fi
rm -f output/{audio,audio8k}.npz output/{truth,spans,second,torch_free,measured,checks}.json output/contact.png output/jfk.f32
$venv build.py output
ffmpeg -v error -i output/models/jfk.flac -ac 1 -ar 16000 -f f32le output/jfk.f32
$env detect.py output
$env detect.py output second > output/second.json
$venv torch_free.py output
$venv judge.py output
$venv sheet.py output
if [[ "${1:-}" == "--record" ]]; then cp output/checks.json expected/checks.json; echo "recorded expected/"; fi
diff expected/checks.json output/checks.json || { echo "$NAME: output differs from expected/" >&2; exit 1; }
sed -nE 's/^ +"(.*)": false,?$/KNOWN FAIL: \1/p' output/checks.json
echo "$NAME: OK"
