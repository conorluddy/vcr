---
name: silero-vad
description: Get the start and end of each stretch of speech in a WAV with silero-vad (Python, bundled model), to place captions or duck music without a transcript. VCR evidence is partial (synthetic speech, Linux x86_64); noise trims faint phrase ends.
---

# silero-vad

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Wrong results that raise no error:
- **int16 samples**: divide by 32768 first, or spans run through the pauses.
- **Wrong rate**: 48 kHz samples declared as 16 kHz lost 7 of 8 phrases.
- **One NaN sample**: one span to the end of the file.
- **Short words**: 13 of 14 words of 200 ms vanished at the default; `min_speech_duration_ms=100` found all.
- **Noise**: faint phrase ends were cut up to 145 ms early.

Over silence, a quiet room or a music bed 10 dB down, starts were 38 ms early to 26 ms late and ends 46 ms early to 93 ms late. Synthetic speech only; real voices are not measured.

On clean narration a tuned loudness gate did as well (`auto-editor`). Over noise or music no single threshold did. Words: `whisper-cpp`, `whisperx`. Shifting an SRT: `ffsubsync`.

## Capability map
[README](https://github.com/snakers4/silero-vad/tree/v6.3) is the reference.
- **Tested:** `load_silero_vad` (TorchScript, `onnx=True`, `sequence=True`: same spans), `get_speech_timestamps`, threshold, silence, padding and minimum-length settings.
- **Documented, untested:** `VADIterator` streaming, `read_audio`, `collect_chunks`, `max_speech_duration_s`.

## Install and doctor
```sh
python3 -m venv output/venv
output/venv/bin/pip install silero-vad==6.3 onnxruntime==1.32.0
output/venv/bin/python -c "import silero_vad"
```
On Linux x86_64 PyPI's PyTorch brings gigabytes of CUDA; the fixture used conda-forge's CPU build instead (`env.lock`). This pip line is untested. `vcr doctor` does not check it.

Without PyTorch: install with `--no-deps`, add `onnxruntime` and `numpy`, and copy `examples/silero-speech-spans/torch_free.py`. It gave the same spans.

## Smoke test
```sh
examples/silero-speech-spans/run.sh
# expect: KNOWN FAIL: noise
# expect: KNOWN FAIL: rate_8k
# expect: silero-speech-spans: OK
```

## Recipe: caption or duck spans
```sh
ffmpeg -i voice.wav -ac 1 -ar 16000 -f f32le voice.f32
```
```py
import numpy as np, torch
from silero_vad import get_speech_timestamps, load_silero_vad
audio = torch.from_numpy(np.fromfile("voice.f32", np.float32))
found = get_speech_timestamps(audio, load_silero_vad(onnx=True), min_silence_duration_ms=300)
spans = [(s["start"] / 16000, s["end"] / 16000 + 0.1) for s in found]
```
- Over noise or music, 300 ms of silence stopped false splits and the extra 0.1 s covers trimmed ends. It can join phrases 0.4 s apart; keep the default 100 for tight cuts.
- Bake spans to JSON with the settings used; they repeated exactly.
- Divide samples yourself: `return_seconds=True` rounds to 0.1 s unless `time_resolution=3`.
- A span is not a caption: apply `TYPO-CAPTION-DURATION`. Start a duck before the span: `SOUND-DUCK-ATTACK`, `SOUND-DUCK-PUMP` (`vcr rules info <ID>`).

## Troubleshooting
- `More than one dimension in audio`: mix stereo to mono.
- `expected scalar type Double`: convert to float32.
- `support 8000 and 16000`: resample; prefer 16 kHz, 8 kHz split a phrase over music.
- Speech missing: peak at -50 dBFS or lower. Raise the level.
- Calling the model directly: `model.reset_states()` between files.
- Sung or vowel-like synths can count as speech.

## Official docs
- [silero-vad 6.3](https://github.com/snakers4/silero-vad/tree/v6.3), [licence (MIT)](https://github.com/snakers4/silero-vad/blob/v6.3/LICENSE)
