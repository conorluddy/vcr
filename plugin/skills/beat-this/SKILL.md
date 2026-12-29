---
name: beat-this
description: Use Beat This! (beat_this CLI) to get beat and downbeat times from music. VCR evidence is partial for beat-this 1.1.0, CPU, macOS arm64; bare click tracks failed.
---

# Beat This!

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
It exits 0 and writes plausible times when wrong:
- **Bare clicks fail.** At 120, 90 and 128 BPM every click got a beat, but downbeats were wrong (on 120 BPM 4/4, mostly one beat late).
- **Extra beats in silence**, and one at the end of trimmed files, marked as a downbeat. Drop beats outside the sounding span, including at the file's end.
- **3/4 downbeats are not reliable:** a 140 BPM pattern gave 23 for 20 (extras in the last two bars). 2/4 clicks were numbered as 4/4.
- **Tempo halves or doubles:** 40 BPM clicks came out near 79, 240 BPM near 120.
- **Inverted-phase stereo** averages to silence: zero beats.
- `take.wav` and `take.flac` into one folder leave one `take.beats`.
- A folder with a non-audio file prints `Could not process` and exits 0.
- Silence gives no beats; noise or 0.05 s give one; only a printed `WARNING`.

What passed: generated drum-and-chord patterns, trimmed, inside the sounding span. All beats at 100, 140 and 76 BPM within 70 ms (worst 52.9 ms); downbeats exact on the two 4/4 ones. Recorded music is untested, so listen or overlay before cutting to it. For onsets or pitch use aubio; for wider analysis librosa.

## Capability map
Reference: https://github.com/CPJKU/beat_this
- **Tested:** `beat_this` CLI with `--model final0`, `--gpu=-1`, `-o`, WAV input.
- **Documented, untested:** Python `File2Beats` / `Audio2Beats`, other checkpoints (`small*`, `fold*`), `--dbn` (needs madmom), `--float16`, `--activations`, CUDA, training.

## Install and doctor
```sh
python3.12 -m venv output/venv
output/venv/bin/python -m pip install -r examples/beat-this-drum-pattern/requirements.txt
```
`vcr doctor` does not check this tool. `pip install beat-this` alone could not load a WAV: add `soundfile` (`beat_this --help` passes without it). First run downloads `final0` (81 MB, no hash check by the tool) under `TORCH_HOME`. Code and weights are MIT per the README, which warns that some training files are copyrighted or under limited CC licences.

## Smoke test
```sh
examples/beat-this-drum-pattern/run.sh
# expect: KNOWN FAIL: see false entries in expected/checks.json
# expect: OK: beat-this-drum-pattern
```

## Recipe
```sh
TORCH_HOME="$PWD/output/torch" output/venv/bin/beat_this track.wav -o track.beats --model final0 --gpu=-1
```
Each line is `seconds<TAB>number`; 1 is a downbeat. Times step in 20 ms. Without CUDA, any `--gpu` runs on CPU without saying so.

## Troubleshooting
- `Could not load audio`: install `soundfile`.
- `Could not load the checkpoint given the provided name`: a misspelt `--model`, or no network on first download (same message).

## Official docs
- [Source and README, v1.1.0](https://github.com/CPJKU/beat_this/tree/v1.1.0)
- [PyPI 1.1.0](https://pypi.org/project/beat-this/1.1.0/)
