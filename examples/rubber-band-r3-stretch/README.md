# Rubber Band R3 engine: time-stretch and pitch-shift of generated tones and clicks

Status: planned 2026-12-30; not run. This repeats [`rubber-band-stretch`](../rubber-band-stretch/README.md) with one change, the engine. That fixture failed as predeclared with the R2 engine on 2026-11-24 and is kept as a recorded failure.

## Intent and scope

- Tool: `rubberband` 4.0.0 (Homebrew, `/opt/homebrew/bin/rubberband`, already installed). Engine R3, selected explicitly with `-3` (`--fine`). `rubberband --help` says R3 "almost always produces better results than the R2 engine, but with significantly higher CPU load".
- Licence: GPL-2.0-or-later, as recorded for the first fixture on 2026-11-24 (`brew info`, project page); not re-read today. VCR runs the CLI locally and ships nothing.
- VCR job and claim: with the R3 engine, `rubberband` time-stretches a generated 2.000 s signal by 1.5 to 3.000 s within tolerance and keeps the tone's pitch within 5 cents by FFT peak; click onsets land within 10 ms of 1.5 times their input times; and a +12 semitone shift moves a 440 Hz tone to 880 Hz within 5 cents while keeping its duration. Rerun byte identity is recorded either way and is not a gate.
- What changed from the first fixture, and why: `-3` replaces `-2` in the two `rubberband` commands. Inputs, ratio, shift, analyser (`analyse.ts`, copied unchanged) and every tolerance are the same, so the two results can be compared directly. The first fixture's own follow-up note named R3 as the next thing to try.
- What changed in the harness, not the claim: the first `run.sh` exited 1 on any failed check and kept output hashes and 6-decimal measurements in the summary it would have diffed. This one records every check as a boolean, prints a false one as `KNOWN FAIL`, and keeps in `expected/checks.json` only the checks, sample counts and input hashes. Measured frequencies, onsets, output hashes and rerun identity stay in `output/summary.json` and are reported below, because the first fixture found that output bytes differ between invocations.
- Exclusions: no listening or perceptual quality claim; no formant option (`-F`); no R2 claim; no realtime, timemap or pitchmap options; no other sample rates, channel counts, durations, ratios or shifts; no recorded speech or music, only a steady sine and a gated click train; no other platforms or Rubber Band versions; no FFmpeg `rubberband` filter.
- Environment: macOS arm64 (Darwin 25.6.0), Homebrew rubberband 4.0.0, ffmpeg and ffprobe from PATH, Node with the repository's `tsx`, `jq`. CPU only. No network use.
- Input: none committed. `run.sh` generates both inputs with `ffmpeg` `aevalsrc` (a 440 Hz sine; 4 ms 1 kHz bursts every 0.25 s, first at 0.20 s, eight bursts), 48 kHz mono 32-bit float, 2.000 s.
- Dependencies and installation: nothing is installed. `ffmpeg-ffprobe` generates the inputs and cross-checks sample counts.
- Workspace and cleanup: writes only `output/` (git-ignored).

## Plan, before running

- Routes, each run twice (`-a` and `-b`):
  - Stretch: `rubberband -3 -q -t 1.5 <in> <out>` on the tone and on the click track. Expected 144000 samples; click onsets at 0.30 + 0.375k s.
  - Pitch shift: `rubberband -3 -q -p 12 tone-440.wav <out>`. Expected 96000 samples at 880 Hz.
- Predeclared checks (the same thresholds as the first fixture; each is a named boolean in `checks.json`):
  1. `input_tone`: 48000 Hz, 1 channel, 96000 samples, FFT peak within 1 cent of 440 Hz.
  2. `input_clicks`: exactly 8 onsets, each within 2 ms of 0.20 + 0.25k s.
  3. `stretch_tone_duration_and_pitch`: 144000 samples within 480; FFT peak within 5 cents of 440 Hz; both runs.
  4. `stretch_click_duration_and_onsets`: 144000 samples within 480; exactly 8 onsets, each within 10 ms of 0.30 + 0.375k s; both runs.
  5. `pitch_tone_duration_and_octave`: 96000 samples within 480; FFT peak within 5 cents of 880 Hz; both runs.
  6. `ffprobe_sample_count_agrees`: `duration_ts` equals the analyser's sample count.
  7. `distinct_hashes`: the three `-a` outputs differ from each other and from the inputs.
- Recorded, not gating: whether `-a` and `-b` are byte-identical for each route, and whether separate invocations of `run.sh` give the same output hashes. The plan is to run `run.sh` three times and report both.
- Stop conditions: a missing command is blocked. A false check is kept as `KNOWN FAIL` and the result is partial or fail, with the check named. Tolerances, inputs and the analyser are not changed after a run.
- Reproduce: `./run.sh --record`, then `./run.sh` (expect `rubber-band-r3-stretch: OK`). Inspect `output/contact.png` (stacked waveforms) and `output/summary.json`.

## Observation, after running

Not run yet.
