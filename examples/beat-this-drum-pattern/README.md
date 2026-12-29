# Beat This! drum-and-chord pattern fixture

## Intent and scope

Tool: `beat-this==1.1.0` (PyPI, 2026-04-14), model `final0`, CPU (`--gpu=-1`).

Claim: on generated drum-and-chord patterns, the beats and downbeats that `beat_this` writes within the sounding span are each within 70 ms of the true time (70 ms is the usual beat-tracking evaluation window), with the same counts as the truth.

**This claim was chosen after seeing informal results.** `../beat-this-click-track` failed its predeclared claim on bare accented clicks (extra beats in silence, wrong downbeats). After that failure, synthesised drums and chords on its grids (120 BPM 4/4, 90 BPM 3/4, 128 BPM 4/4) matched inside the sounding span. The material here (tempi, patterns, noise seeds, chords) is new and the model has not been run on it. That makes this a test of the same kind of input on new examples, not an independent choice of input.

Precondition: the audio is trimmed, because the click fixture showed beats written into silence. Each file starts 50 ms before the first beat and ends one beat after the last, with sound up to the end.

Span rule, fixed now: the sounding span is first true beat - 70 ms to last true beat + 70 ms. Output beats outside it are left out of the matching, counted, and recorded in `expected/outside.json`. They do not gate, and nothing is claimed about them.

Exclusions: recorded or performed music, tempo changes, swing, pickups, compound metres such as 6/8, metres other than 3/4 and 4/4, very slow or fast tempi, untrimmed audio, `--dbn`, CUDA, MPS, Linux, other checkpoints.

Environment: macOS arm64, Python 3.12 venv in `output/venv` from the same pinned `requirements.txt` as the click fixture. Checkpoint, size, hash and licence: see that fixture's README (MIT per the project README, with its training-data caveat); `run.sh` downloads and checks its own copy.

Input: `patterns.py` synthesises mono 44.1 kHz WAV. All invented.

| Track | Tempo | Metre | Bars | Kick | Snare | Hats | Noise seed |
| --- | --- | --- | --- | --- | --- | --- | --- |
| a | 100 BPM | 4/4 | 16 (about 38 s, over the model's 30 s window) | 1, 3, "and" of 3 | 2, 4 | eighths | 11 |
| b | 140 BPM | 3/4 | 20 | 1 | 2, 3 | eighths | 23 |
| c | 76 BPM | 4/4 | 8 | 1, "and" of 2, 3 | 2, 4 | sixteenths | 37 |

One minor chord and bass note per bar.

## Plan, before running

Commands: `./run.sh --record`, then `./run.sh`.

Gating checks, per track, on output inside the span:
1. Beat count equals the true count, and the i-th beat is within 70 ms of the i-th true beat.
2. Downbeat count equals the bar count, and the i-th is within 70 ms of the i-th true downbeat.
3. Every complete bar has the true number of beats.

And:
4. A second run writes byte-identical files.
5. Wrong tempo: truth at 1.1 times the track's tempo must be rejected for beats and downbeats on all three tracks.
6. Wrong metre: track a's downbeats judged as 3/4, and b's as 4/4, must be rejected.
7. Positive control: the truth shifted by 50 ms must be accepted.

A failed check stays, prints `KNOWN FAIL` and makes the evidence partial. Nothing here is loosened or regenerated after seeing results.

## Observation, after running

2026-12-29, MAC-218F58.station, macOS 26.6 arm64 (Apple M3), Python 3.12.13, CPU. **Partial.**

| Pattern | Beats in span / true | Downbeats in span / true | Worst beat error | Outside span | Checks 1, 2, 3 |
| --- | --- | --- | --- | --- | --- |
| a, 100 BPM 4/4 | 64 / 64 | 16 / 16 | 10.0 ms | 1 after | pass, pass, pass |
| b, 140 BPM 3/4 | 60 / 60 | 23 / 20 | 52.9 ms | none | pass, **KNOWN FAIL**, **KNOWN FAIL** |
| c, 76 BPM 4/4 | 32 / 32 | 8 / 8 | 21.6 ms | 1 after | pass, pass, pass |

- b: all 20 true downbeats are there, plus 3 more in the last two bars (23.62, 24.92 and 25.36 s).
- The extra beat after the span on a and c is at the very end of the file, where the next bar would start, and is marked as a downbeat. Trimming did not stop it: drop beats at or after the file's end minus a small margin.
- Checks 4 to 7 pass: identical rerun, wrong tempo and wrong metre rejected, truth accepted.
- Rebuilt from an empty `output/`; passed again with dead proxies, and a download into an empty `TORCH_HOME` under the same proxies failed.
- Inspected a timeline drawing of truth against output. Not listened to.

Does not establish: recorded music, other patterns or tempi, other metres, untrimmed audio, CUDA, MPS or Linux. The patterns are regular, synthetic and written by the same author as the earlier trials.
