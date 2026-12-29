#!/usr/bin/env bash
# Pocket TTS reads one sentence with the supplied voice "marius"; whisper.cpp must recover it.
set -euo pipefail
cd "$(dirname "$0")"
command -v whisper-cli >/dev/null || { echo "whisper-cli not found (brew install whisper-cpp)" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg not found" >&2; exit 1; }

# Everything a library might write goes under output/; no Hugging Face token is read.
mkdir -p output/models output/home
export HOME="$PWD/output/home" HF_HOME="$PWD/output/hf" TORCH_HOME="$PWD/output/torch"
export XDG_CACHE_HOME="$PWD/output/xdg" HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DISABLE_IMPLICIT_TOKEN=1
unset HF_TOKEN HUGGING_FACE_HUB_TOKEN

if [[ ! -x output/venv/bin/pocket-tts ]]; then
  "${PYTHON312:-python3.12}" -m venv output/venv
  output/venv/bin/python -m pip install --quiet --no-cache-dir --disable-pip-version-check -r requirements.txt
fi
MODEL=output/models/ggml-base.en.bin
if [[ ! -f $MODEL ]]; then
  curl -sSfL -A generic-evidence-client -o "$MODEL" \
    https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en.bin
fi

output/venv/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then
  mkdir -p expected && cp output/checks.json expected/
  echo "recorded expected/"
  exit 0
fi
diff expected/checks.json output/checks.json
echo "OK: pocket-tts-sentence"
