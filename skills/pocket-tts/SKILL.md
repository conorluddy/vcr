---
name: pocket-tts
description: Narrate English text on CPU with Kyutai Pocket TTS and a supplied voice. Load before generating; text it cannot read still yields a WAV with exit 0, and voice licences differ.
---

# Pocket TTS

## Use cases and limits
Observed in 4.0.1, exit 0:
- `...` and Japanese gave a WAV; the recogniser heard blank or unrelated words ("All right.", "Yes.", "Nice"). Emoji and French gave unrelated English. Filter text and set `--language` first.
- `--temperature 5` gave speech unlike the text ("Bigger pound of people").
- `--eos-threshold -50` gave under 2 s of blank audio; `50` ran to the length cap with only a warning, which `-q` hides.
- `approx.` came out as "of rocks". A 7-digit number was not recovered. Spell these out.
- No CLI seed: each run differs in length and delivery. Transcribe every take; keep the WAV.

Licences: code MIT. The weights are CC-BY-4.0 (commercial use, modification, redistribution with attribution), with a stated prohibited-use list (cloning without consent, deception). `marius` comes from a CC0 recording. **`cosette` and `jean` are non-commercial (CC-BY-NC).** `alba`, the English default, is CC-BY-4.0. Check others on [tts-voices](https://huggingface.co/kyutai/tts-voices). Always pass `--voice`.

Cloning from a sample needs a gated download and accepted terms: untested, and only with the speaker's explicit consent. For settled narration elsewhere use kokoro-onnx or piper.

## Capability map
[Docs](https://kyutai-labs.github.io/pocket-tts/): `generate`, `serve`, `export-voice`, Python API. Exercised: English `generate`, `marius`. Untested: other voices and languages, `serve`, `export-voice`, `--quantize`, GPU.

## Install and doctor
In a project venv (Python 3.12 tested); `vcr doctor` does not check it.
```bash
pip install pocket-tts==4.0.1 tokenizers==0.23.3
```
Pin `tokenizers`: 4.0.1 allows 1.0.1, which fails at load (`no attribute 'get_vocab_size'`). Venv 0.7 to 0.9 GB; anonymous model download 225 MB. Set `HF_HOME` to keep the cache in the project.

## Smoke test
```bash
examples/pocket-tts-sentence/run.sh
# expect: OK: pocket-tts-sentence
```

## Recipe
```bash
pocket-tts generate --voice marius --text "$LINE" --output-path line.wav
```
Output: 24 kHz mono 16-bit, quiet (about -29 LUFS in one take): normalise before mixing. A 15-word line ran 4.6 to 5.3 s. `--text -` reads stdin. Twelve short sentences and a 96-token unpunctuated list both came through whole.

Offline after one run: `HF_HUB_OFFLINE=1`.

Python: `torch.manual_seed(7)` before `generate_audio` usually repeated samples across processes, not always. Do not rely on it.

## Troubleshooting
- "could not download the weights for the model with voice cloning": usually a misspelt or wrong-case `--voice` (`Marius`), treated as a file to clone.
- A failed run can leave an invalid WAV (`--temperature -1`): check the exit code.
- A recogniser may mishear one word ("baker counted" as "Baker County").

## Official docs
https://github.com/kyutai-labs/pocket-tts, https://huggingface.co/kyutai/pocket-tts
