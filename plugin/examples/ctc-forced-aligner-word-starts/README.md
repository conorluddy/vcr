# ctc-forced-aligner word start times

**NON-COMMERCIAL MODEL.** The default alignment model,
`MahmoudAshraf/mms-300m-1130-forced-aligner`, is CC-BY-NC-4.0. It was
downloaded on 2026-12-29 for private testing only, under an explicit approval
for this one file that lifts the 1 GB worker limit. Do not assume timings or
anything else made with it are usable in commercial work.

## Intent and scope

Claim: the `ctc-forced-aligner` CLI, given narration audio and its exact
transcript, returns word start times within 0.100 s of the known starts.

Exclusions: real human speech, natural connected prosody (words here are
synthesised one at a time), languages other than English, other models, word
end times (measured, not claimed), sentence and char levels, noise or music,
CUDA, MPS, Linux.

Input and truth: invented English, one synthetic macOS system voice (`say`,
Samantha; test input only, never committed). Each of 12 words is synthesised
alone, trimmed to its first and last sample above 0.01 of full scale
(-40 dBFS), and concatenated with chosen digital-silence gaps, so every word
start is a known sample index. Narration `joined`: 0.05 s gaps. Narration
`paused`: gaps cycling 0.3, 0.5, 0.8 s. Both have 0.5 s of silence at each end.

Tool: ctc-forced-aligner 0.3.0 at commit
`37bce4777bb17cba925e4d780a46c52aeb84f467` (2026-12-13), from GitHub.
The PyPI package of the same name (1.0.2, another publisher) is a different
project and is not used. Code licence BSD-2-Clause. Python 3.12, all
dependencies pinned in `requirements.txt` (uv resolution, nothing uploaded
after 2026-12-22). Dependency licences of note: `Unidecode` is GPL-2.0-or-later;
`uroman` has its own permissive licence that requires publications of projects
using it to say "This project uses the universal romanizer software 'uroman'
written by Ulf Hermjakob, USC Information Sciences Institute (2015-2020)";
torch and torchcodec are BSD-style, transformers Apache-2.0. `ffmpeg` on PATH
decodes the audio (system install, not shipped).

## Model files

From `https://huggingface.co/MahmoudAshraf/mms-300m-1130-forced-aligner`,
revision `49402e9577b1158620820667c218cd494cc44486`, anonymous, not gated,
licence CC-BY-NC-4.0. `run.sh` downloads them to `output/model/` and checks
`model.sha256`.

| File | Bytes |
| --- | --- |
| `model.safetensors` | 1261930388 |
| `config.json` | 2076 |
| `preprocessor_config.json` | 211 |
| `special_tokens_map.json` | 74 |
| `tokenizer_config.json` | 1047 |
| `vocab.json` | 286 |

## Plan, before running

Written before the first run of the tool. The tool's source at that commit had
been read: `get_spans` starts a word at the midpoint of the blank frames before
it, so words after a pause may start early. The checks are not adjusted for it.

Command per narration (CPU, float32):
`ctc-forced-aligner --audio_path N.wav --text_path N.words --language eng --romanize --alignment_model output/model --device cpu`

Tolerance 0.100 s: the model emits one frame per 0.020 s, the truth is a
threshold crossing (soft consonants can begin slightly before it), and 50 to
100 ms is the usual pass mark for forced alignment; the looser end is taken.

Checks:
1. `joined`: at least 11 of 12 word starts within 0.100 s.
2. `paused`: at least 11 of 12 word starts within 0.100 s.
3. Both: 12 segments, transcript order and text kept, starts non-decreasing,
   `end > start`, all times inside the file (so the unit is seconds).
4. `paused` resampled to 48 kHz stereo: every start within 0.040 s (two
   frames) of the 16 kHz run.
5. A second run of `joined`: every start within 0.001 s of the first.
6. Negative control: truth shifted by +0.5 s and by -0.5 s must fail check 1.
7. Offline: a further run with dead proxies and `HF_HUB_OFFLINE=1` succeeds,
   and the same proxies make a fresh download fail.

Informational (recorded, not gating): end times against known ends, the share
within 0.050 s, and silent-failure probes (wrong transcripts, language codes,
digits, abbreviations, empty text, no `--romanize`, long silence, output file
naming).

No comparison with `echogarden` or `whisperx` is run: the truth is known by
construction.

Stop conditions: model hash mismatch, out of memory, or an install that needs
anything outside `output/`.

## Observation, after running (2026-12-29)

**Partial.** MAC-218F58.station, macOS 26.6 arm64, Apple M3, CPU float32,
Python 3.12.13, ffmpeg 9.0.2, torch 2.16.0, transformers 5.27.1. Command:
`./run.sh`; it exits 0 only while the run reproduces `expected/observed.json`.

| Check | Result |
| --- | --- |
| 1 `joined` starts | pass: 11/12 within 100 ms; errors -129 to -8 ms; 7/12 within 50 ms |
| 2 `paused` starts | **KNOWN FAIL**: 1/12 within 100 ms; errors -509 to -20 ms |
| 3 shape, order, seconds | pass |
| 4 48 kHz stereo | pass: 0 ms difference |
| 5 rerun | pass: 0 ms difference |
| 6 shifted truth | rejected for both shifts |
| 7 offline, dead proxies | pass: identical JSON; a download through them fails |

Why check 2 fails: with the CLI default `--star_frequency edges`, each word
starts near the middle of the pause before it, so starts are early by about
half the gap (and ends late by up to 401 ms). `output/run/paused.png` shows it:
green truth, red (top) default, yellow (bottom) `segment`. The red marks sit
in the silences; the first word is the exception.

Added after the first run, not a planned check and not changing the result:
`--star_frequency segment` gave 12/12 within 100 ms on both narrations (starts
-23 to +61 ms). Its ends ran from 249 ms early to 477 ms late (the last word
absorbs most of the closing silence). The Python `preprocess_text` default is
`segment`, the CLI default is `edges`, so the two routes disagree.

Silent failures (no exception; the probes use the library with the CLI's
settings unless named; numbers in `output/run/probe-measures.json`):

- Wholly wrong transcript: 12 timed words. Mean score -1.99 against -0.09.
- A missing word, an extra word ("giraffe", score -1.86) or a repeated word:
  all timed without complaint. The first correct word scored -0.71, so a
  single low score does not identify a wrong word cleanly.
- 8 s of pure silence: all 12 words timed, scores -3.8 to -5.3.
- A digit word ("3") and a lone "-" get zero duration; "1 2 3" returns three
  segments from 0.00 to 0.26 s.
- Empty transcript: empty list.
- Language codes `fra`, `xxx` and `en` are accepted and give the same starts as
  `eng` on this text.
- CLI: outputs are `<audio stem>.json` and `<audio stem>.txt`, so a transcript
  `narration.txt` beside `narration.wav` is overwritten, exit 0.
- Cyrillic without `--romanize` raises `AssertionError: <star> != п` (loud,
  unhelpful). English without `--romanize` matched the romanised run.
- 5 s of added leading silence moved every start by exactly 5 s (no fault).

Not established: real speech, natural prosody, other languages or models,
`sentence` or `char` levels, end accuracy, long files, noise, MPS, CUDA,
Linux. Trimming at -40 dBFS may cut a soft onset, and words synthesised alone
are easier than connected speech. The venv build compiles a C++ extension and
needs Apple's command line tools. No alternative alignment model was run.
Nothing new appeared under `~/.cache` or `~/Library/Application Support`.
Revisit on a tool or model change, or with licensed real narration.
