# Beat This! beat and downbeat fixture

## Intent and scope

Tool: `beat-this==1.1.0` (PyPI, 2026-04-14), model `final0`, CPU (`--gpu=-1`).

Claim: on generated accented click tracks of known tempo and metre, the `beat_this` CLI writes beats and downbeats each within 70 ms of the true time (70 ms is the usual beat-tracking evaluation window), none missing and none extra.

Exclusions: no real music, no tempo changes, swing, pickups or metres other than 3/4 and 4/4 in the claim, no `--dbn` (needs madmom), no CUDA or MPS, no Linux, no other checkpoint, no accuracy claim against the paper's figures.

Sources checked 2026-12-29: https://github.com/CPJKU/beat_this (README, tag v1.1.0), https://pypi.org/pypi/beat-this/json, the installed source and licence files.

Environment: macOS 26.6 arm64, Apple M3, 18 GB, Python 3.12.13 venv in `output/venv`. Network once (PyPI, and the checkpoint from the JKU cloud share). Nothing system-wide.

Input: `tracks.py` writes mono 44.1 kHz WAV clicks: 30 ms bursts with 4 ms decay, downbeat 1500 Hz at 0.8, other beats 1000 Hz at 0.4, first click at 0.5 s. All invented, no asset licence.

| Track | Tempo | Metre | Bars | Length |
| --- | --- | --- | --- | --- |
| a | 120 BPM | 4/4 | 12 | about 24 s |
| b | 90 BPM | 3/4 | 12 | about 25 s |
| c | 128 BPM | 4/4 | 24 | about 46 s, longer than the model's 30 s window |

Explored before this plan: read the installed source and installed the package and checkpoint; the model had not been run on any audio.

## Plan, before running

Commands: `./run.sh --record`, then `./run.sh`.

Gating checks, per track (booleans in `expected/checks.json`):
1. Beat count equals click count, and the i-th beat is within 70 ms of the i-th click.
2. Downbeat (beat number 1) count equals bar count, and the i-th is within 70 ms of the i-th true downbeat.
3. Every complete bar in the output has the true number of beats (3 or 4).
4. A second CLI run writes byte-identical files.
5. Negative control: the same checker, given the truth for 100 BPM, must reject track a's output; given 4/4 bars, must reject track b's downbeats.

A failed check stays, prints `KNOWN FAIL` and makes the evidence partial. Limits are not loosened after seeing results.

Probes (not gating; observations recorded in `expected/probes.json`): silence, white noise, 0.05 s and 1 s files, 8 kHz and 96 kHz, stereo, 40 and 240 BPM, equal-loudness clicks, misspelt model name, `--gpu=3` without CUDA, a folder holding a non-audio file, two inputs with one stem, and loading without `soundfile`.

Added after the first run, without changing any gating check: every real output was rejected, so `check.py` also has to accept the truth shifted by 50 ms (a positive control), and `probes.py` splits each click output into the sounding span and the silence around it and repeats the three grids as synthesised drums with one chord per bar (`arrangement` in `tracks.py`).

## Observation, after running

2026-12-29, MAC-218F58.station, macOS 26.6 arm64 (Apple M3), Python 3.12.13, CPU. **Fail.** `run.sh` exits 0 because it reproduces the recorded failure.

| Click track | Beats written / true | Downbeats written / true | Gating checks 1, 2, 3 |
| --- | --- | --- | --- |
| a, 120 BPM 4/4 | 51 / 48 | 15 / 12 | all fail |
| b, 90 BPM 3/4 | 37 / 36 | 25 / 12 | all fail |
| c, 128 BPM 4/4 | 98 / 96 | 97 / 24 | all fail |

- Inside the sounding span every click had a beat within 70 ms and there were no others. The count failures are extra beats in the silence before and after (1 and 2 on a, 0 and 1 on b, 1 and 1 on c).
- Downbeats were wrong: on a mostly one beat late, on b and c most beats marked as downbeats.
- Drums and chords on the same grids (not gating, added afterwards): beats and downbeats inside the span matched on all three, including the 46 s one; extra beats in silence remained (1+3, 0+2, 1+3). So the downbeat failure is specific to bare clicks here, and says nothing either way about recorded music.
- Rerun byte-identical; both negative controls rejected; positive control accepted. Rebuilt from an empty `output/`. A second run with dead proxies passed, and a download into an empty `TORCH_HOME` under the same proxies failed (as a `ValueError` naming the model, not the network).
- Inspected a timeline drawing of truth against output for a, b and their arrangements. Not listened to.
- Exploratory: `rotary-embedding-torch` 0.8.9 in place of 0.9.2 gave identical click outputs, so the newer dependency is not the cause.

Probes (`expected/probes.json`), all exit 0 unless said:

- Silence: no beats. White noise: 1 beat, 1 downbeat. 0.05 s and 1 s files: 1 beat. The only signal is a printed `WARNING` about downbeat count.
- 40 BPM came out at a median 78.9 BPM (48 beats for 24 clicks); 240 BPM at 120 (33 for 64). No warning.
- Accented 2/4 clicks were numbered in bars of 4.
- Stereo with inverted channels is averaged to silence: no beats.
- `--gpu=3` without CUDA runs on CPU without saying so. A misspelt `--model` exits 1.
- A folder with a text file prints `Could not process` and exits 0. `take.wav` and `take.flac` into one folder leave one `take.beats`.
- With `soundfile` hidden, a WAV does not load at all: `torchaudio` 2.11 needs `torchcodec`, which is not a dependency, and `beat-this` does not declare `soundfile` either.

The 8 kHz, 96 kHz and stereo probes used bare clicks, so their wrong downbeats say nothing about the sample rate or channel count.

## Licences and model

| File | Size | SHA-256 | Licence |
| --- | --- | --- | --- |
| https://cloud.cp.jku.at/public.php/dav/files/7ik4RrBKTS273gp/final0.ckpt | 81058141 bytes | `8c328b45f59d8dd3dff219253ff6a8d6482be57d0133a29140e2febbf8eb8331` | MIT per the project README ("code and the published model weights"), which also says some training files are copyrighted or under limited Creative Commons licences |

`beat-this` MIT; torch BSD-3-Clause and others; `soxr` LGPL-2.1-or-later; the `soundfile` wheel is BSD-3-Clause and bundles LGPL `libsndfile`. Nothing is redistributed here.
