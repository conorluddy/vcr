# Pocket TTS: one sentence in a supplied voice

**Licence first.** The weights used are declared CC-BY-4.0 (commercial use, modification and
redistribution allowed with attribution), and the model card adds a prohibited-use statement
(no cloning or impersonation without explicit lawful consent, no presenting output as a genuine
recording, no unlawful or harmful content). The voice used, `marius`, derives from a
`voice-donations` recording, listed as CC0. So weights and this voice allow commercial use,
subject to attribution for the weights and the stated use policy. **Other supplied voices differ:
`cosette` (Expresso) and `jean` (EARS) are CC-BY-NC, non-commercial, not free.**

## Intent and scope

Claim: Pocket TTS 4.0.1, on CPU, with the supplied catalogue voice `marius` and anonymous
downloads, reads one English sentence into a WAV of plausible duration from which an independent
speech recogniser (whisper.cpp `ggml-base.en`) recovers the sentence.

Sentence (invented): `In Lisbon, the baker counted 27 yellow lanterns along the garden wall before
midnight.` (15 spoken words, with a number and a proper noun.)

Excluded: voice cloning from a sample (needs a Hugging Face login and accepted terms; not
attempted, no voice was cloned), other voices and languages, the `serve` command, quantisation,
GPU, naturalness, pronunciation quality, resemblance to any speaker, bit determinism.

Sources, read 2026-12-29: PyPI `pocket-tts` 4.0.1 source (`main.py`, `models/tts_model.py`,
`utils/utils.py`, `config/english.yaml`), model cards of `kyutai/pocket-tts-without-voice-cloning`
and `kyutai/tts-voices`, card of `ggerganov/whisper.cpp` (MIT).

## Plan, before running

Written before the first run of the tool. The package source and model cards had been read and the
venv installed; no audio had been generated.

- Environment: macOS 26.6 arm64, Apple M3, CPU. Python 3.12 venv in `output/venv` from
  `requirements.txt`. `HOME`, `HF_HOME`, `TORCH_HOME`, `XDG_CACHE_HOME` all under `output/`; no
  Hugging Face token. whisper-cli (Homebrew whisper.cpp, already installed) with `ggml-base.en`
  downloaded to `output/models/`.
- Command: `pocket-tts generate --voice marius --text "<sentence>" --output-path output/run1.wav`,
  twice as separate processes, then once offline.

Checks, each on every run:

- G0: SHA-256 of the three Pocket TTS files and the Whisper model match the table.
- G1: `pcm_s16le`, 24000 Hz (the config's rate), mono.
- G2: duration 3.75 to 8.5 s. 15 words at 2 to 4 words per second is 3.75 to 7.5 s; 1 s is allowed
  for leading and trailing pause.
- G3: RMS between -35 and -10 dBFS (audible narration, not silence or noise at full scale), peak at
  least -20 dBFS, no sample at full scale (no clipping).
- G4: RMS of the last 100 ms at least 20 dB below the whole file (speech ended, not cut off).
- G5: word error rate at most 1/15 after lowercasing, removing punctuation and writing digits as
  words (one slip allowed for the recogniser on a name or number), and `lisbon`, `twenty seven`
  and the last word `midnight` present.
- G6 negative control: the same checker given a different sentence must fail G5.
- G7: a third run with `HF_HUB_OFFLINE=1` and dead proxies passes G1 to G5, and a run with an empty
  cache and the same dead proxies (no offline flag) exits non-zero.

Informational: whether runs 1 and 2 are byte-identical (no seed option is known, so not expected),
their durations and transcripts, wall time.

Exploratory probes, not gated (what happens is reported): empty, blank and stdin text; very long
text; digits, abbreviations, symbols; non-English text; all capitals; misspelt voice and language;
out-of-range generation options.

Stop conditions: weights or voice need a login: `blocked`. A gate fails: kept as `KNOWN FAIL`,
result `partial`; limits are not changed.

## Files downloaded (into `output/`, not committed)

| File | Bytes | SHA-256 | Licence |
| --- | --- | --- | --- |
| [`model.safetensors`](https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/a7056f505a4a8ca72d8b5fb1440071d6f1a35739/languages/english/model.safetensors) | 219029196 | `4c56cbd171c63e8a26ea61f5d48b8a0cd8f3c51f4652c0ab9a19bfcced8c931d` | CC-BY-4.0 + use policy |
| [`tokenizer.json`](https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/00eac05ed3d16bdc3f6b5d598874019c34a89214/languages/english/tokenizer.json) | 245020 | `f498428e1eafee50492f7be13dc9bfafcfc12e508cd0eb1b01c92ecd5d8c6687` | CC-BY-4.0 + use policy |
| [`marius.safetensors`](https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/a7056f505a4a8ca72d8b5fb1440071d6f1a35739/languages/english/embeddings/marius.safetensors) | 6244152 | `05621a1fa88bfe110063dd6fd206d0262891e374a36a04edc309317e961f14c9` | voice source CC0; file in the CC-BY-4.0 repo |
| [`ggml-base.en.bin`](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.en.bin) | 147964211 | `a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002` | MIT (checker only) |

Python packages: pocket-tts MIT; torch a BSD-style bundle; numpy, scipy BSD; huggingface-hub,
safetensors, tokenizers, sentencepiece Apache-2.0; einops MIT. Nothing is redistributed.

## Observation, after running

2026-12-29, MAC-218F58.station, macOS 26.6 (Darwin 25.6.0), arm64, Apple M3, CPU, one torch
thread. pocket-tts 4.0.1, torch 2.16.0, tokenizers 0.23.3, huggingface-hub 2.8.0, numpy 2.6.0,
Python 3.12.13; whisper.cpp 1.9.6 (checker). Other model jobs were running (load average up to
360).

**Result: pass.** G0 to G7 held in every completed run of `run.sh`.

- **Install finding, before any audio:** `pocket-tts==4.0.1` resolved `tokenizers` 1.0.1 (released
  2026-12-24) and failed at model load with `'tokenizers.Tokenizer' object has no attribute
  'get_vocab_size'`. Pinned to 0.23.3.
- Format `pcm_s16le`, 24000 Hz, mono. Duration 4.6 to 5.32 s. RMS about -31 to -27 dBFS, peak
  -10 to -6 dBFS, no full-scale sample. Last 100 ms digital silence. One take measured
  -29.2 LUFS.
- Word errors 0 of 15 in most takes, **1 in some** ("the baker counted" heard as "the Baker County"
  or "Baker counted"). That is at the limit: a take with two slips would fail G5, so this gate can
  fail by chance on unseeded output.
- Spectrum and waveform of one take looked at: word-shaped bursts with harmonics, a pause after
  "Lisbon", speech ending about 0.3 s before the end. Nobody listened by ear.
- Offline run passed; the empty-cache run with dead proxies failed with a connection error.
- The same checker against a different sentence failed (negative control).
- Byte-identical runs: no. Real-time factor 1.3 to 3 under heavy load, 6 to 9 when lighter.
- Anonymous downloads only. No Hugging Face token; the gated weights were refused and the package
  fell back to the `without-voice-cloning` repository. No voice was cloned.

### Probes (exploratory)

`expected/checks.json` holds the exit codes; wording varies per run.

- Exit 0 with wrong or no speech: `...` (heard as blank, "All right.", "then"), Japanese ("Nice,
  nice, nice.", "Yes.", "That's what I said."), emoji ("That's it."), French (unrelated English),
  `--temperature 5` ("Bigger pound of people."), `--eos-threshold -50` (under 2 s, blank).
- `--eos-threshold 50` ran to the length cap (7.9 s for one sentence) with a warning and exit 0;
  `-q` removes the warning.
- `Dr. Lee walked 3.5 km & paid $4.20 for 2 St. James maps, approx. 15% off.` was heard with
  "kilometres", "and" and "two" correct and `approx.` as "of rocks". `4071998` was heard as
  `4-7-1-19-9-8`. One take each; recogniser error is not ruled out.
- Errors, as wanted: empty or blank text; `--voice mariuss` and `--voice Marius` (the message
  blames voice-cloning weights, not the name); misspelt `--language`; unknown option; missing
  output directory.
- `--temperature -1` and `--sampler-decode-steps 0` crash and leave an invalid WAV behind.
- All capitals read normally. Twelve numbered sentences (36 s) and an unpunctuated 17-item list
  (96 tokens, over the 50 limit, warning only) lost no item.
- `torch.manual_seed(7)` through the Python API repeated samples within a process and usually
  across processes, but not always (a different result in several of about a dozen pairs or
  singles). An early version of `check.py` gated it; it was never a planned check, passed once,
  failed on the next two runs and was moved to `output/info.json`. Two other probe fields
  (length of the speech made from `...` and Japanese text) were dropped for the same reason.

## Limits of this evidence

One voice, one sentence, English, CPU, one Mac. The transcript shows the words are recoverable,
not that the delivery is natural or names are pronounced well. Cloning, other voices, other
languages, `serve`, `export-voice`, quantisation, GPU and Linux were not run.
