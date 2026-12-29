---
name: ctc-forced-aligner
description: Time a known transcript against narration with ctc-forced-aligner (default weights are non-commercial). Load before running it; its default CLI puts word starts early after pauses and accepts wrong text without error.
---

# ctc-forced-aligner

## Use cases and limits

**The default model is CC-BY-NC-4.0: non-commercial. Do not assume output made with it is usable in commercial work.** The code is BSD-2-Clause. `--alignment_model` takes another CTC model; VCR has run none and checked no alternative's licence.

Word times for a script you already have. For transcription use whisperx. Proven in part: synthetic English, one voice, words synthesised singly, macOS arm64 CPU.

Silent wrong answers:

- **Pass `--star_frequency segment`.** With the CLI default (`edges`), words after 0.3 to 0.8 s pauses started up to 509 ms early: 1 of 12 within 100 ms. With 0.05 s gaps: 11 of 12. `segment` gave 12 of 12 on both (tried after the planned run). The Python `preprocess_text` default is already `segment`.
- Ends are weak either way: `segment` ran 249 ms early to 477 ms late, `edges` up to 401 ms late. Do not cut on them.
- A wholly wrong, short, long or repeated transcript, or pure silence, still returns timed words (library probes). Check `score` (mean log probability: -0.09 right, -1.99 wrong transcript); set any threshold on your own material.
- Digits ("3") and a lone "-" get zero duration. Spell numbers out.
- Wrong `--language` codes (`xxx`, `en`) are accepted.
- Outputs are `<audio stem>.json` and `.txt` beside the audio: a transcript `narration.txt` next to `narration.wav` is **overwritten**, exit 0. Name it `.words`.

## Capability map

[README](https://github.com/MahmoudAshraf97/ctc-forced-aligner): CLI `ctc-forced-aligner` (word tested; `sentence`, `char` untested), Python functions (probed), other CTC models, CUDA (untested).

## Install and doctor

The PyPI package `ctc-forced-aligner` is a **different project**. Install from GitHub at a pinned commit, in a venv, with ffmpeg on PATH and a C++ compiler:

```
pip install "ctc-forced-aligner @ https://github.com/MahmoudAshraf97/ctc-forced-aligner/archive/37bce4777bb17cba925e4d780a46c52aeb84f467.tar.gz"
```

`vcr doctor` does not check it. The default model downloads 1.26 GB on first use; the example pins its revision and hashes and passes a local directory.

## Smoke test

```
examples/ctc-forced-aligner-word-starts/run.sh
# expect: KNOWN FAIL: paused: 1/12 word starts within 100 ms (need 11)
# expect: OK: ctc-forced-aligner-word-starts
```

## Recipe

```
ctc-forced-aligner --audio_path narration.wav --text_path narration.words \
  --language eng --romanize --star_frequency segment --device cpu
```

JSON `segments[]`: `start`, `end` (seconds), `text`, `score`. Any ffmpeg-readable audio; 48 kHz stereo matched 16 kHz mono exactly. Keep `--romanize` for the default model.

## Troubleshooting

- `AssertionError: <star> != ...`: non-Latin text without `--romanize`.
- No output where expected: files are named after the audio, not the transcript.

## Official docs

- Code at the tested commit: https://github.com/MahmoudAshraf97/ctc-forced-aligner/tree/37bce4777bb17cba925e4d780a46c52aeb84f467
- Model and licence: https://huggingface.co/MahmoudAshraf/mms-300m-1130-forced-aligner
