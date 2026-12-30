---
name: rubber-band
description: Audio time-stretch and pitch-shift with the rubberband CLI, R3 engine. Load when a WAV must change length without changing pitch, or pitch without changing length; use ffmpeg for encoding and muxing and sox for trims, fades and gain.
---

# Rubber Band

`vcr` below means `node <plugin-root>/cli/vcr.mjs`; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits

- Changes duration at constant pitch, or pitch at constant duration, on WAV files. A small shift can also vary a repeated sound effect (`SOUND-SFX-REPEAT`).
- **Use the R3 engine, `-3`.** Evidence covers rubberband 4.0.0 on macOS arm64 with `-3`, a generated 440 Hz sine and a click train, 48 kHz mono float, ratio 1.5 and +12 semitones: `examples/rubber-band-r3-stretch`.
- The R2 engine (`-2`, the default when invoked as `rubberband`) failed the same checks on the same inputs: pitch read +10.7 and -13.9 cents by FFT peak, and clicks landed 12 to 14 ms early (`examples/rubber-band-stretch`, recorded fail).
- Untested: speech, music, formant preservation (`-F`), other ratios and shifts, realtime mode, time and pitch maps. No listening test was done; this is measurement, not a quality claim.
- Does not encode, mux or set loudness (`ffmpeg`, `ffmpeg-normalize`). Not for MIDI (`pretty-midi`).

## Capability map

From the [project page](https://breakfastquay.com/rubberband/) and `rubberband --help`.

| Area | Flags | In the fixture |
| --- | --- | --- |
| Time | `-t ratio`, `-T tempo`, `-D seconds` | `-t 1.5` |
| Pitch | `-p semitones`, `-f ratio` | `-p 12` |
| Engine | `-3` / `--fine`, `-2` / `--fast` | `-3` passes; `-2` fails |
| Formants | `-F` | untested |
| Maps | `--timemap`, `--pitchmap` | untested |
| Realtime, threading | `-R`, `--no-threads` | untested |
| R2-only tuning | crispness `-c`, transient and phase options | untested |

## Install and doctor

```sh
brew install rubberband
vcr doctor              # reports rubber-band as found or missing; it does not read the version
rubberband --version    # 4.0.0 is the version that ran
```

## Smoke test

```sh
vcr example create rubber-band-r3-stretch
cd examples/rubber-band-r3-stretch && ./run.sh
# expect: rubber-band-r3-stretch: OK
```

Recorded on 2026-12-30: 1.5x stretch gives exactly 144000 samples with the tone 0.00 cents from 440 Hz; +12 semitones gives exactly 96000 samples, 0.00 cents from 880 Hz; eight click onsets 2 to 4 ms early against a 10 ms limit.

## Recipes

```sh
rubberband -3 -q -t 1.5 in.wav out.wav    # 1.5 times as long, same pitch
rubberband -3 -q -p 12 in.wav out.wav     # one octave up, same length
```

- Check duration by sample count: `ffprobe -show_entries stream=duration_ts` matched the prediction exactly.
- Onsets move a few milliseconds early. If stretched audio must stay on picture, measure it (`SOUND-SYNC-LAG`, `SOUND-SYNC-LEAD`; `vcr rules info <ID>` gives the limits).
- Say how pitch was measured. The fixture uses an FFT peak; on the R2 output zero crossings read near 440 Hz while the FFT peak sat on a sideband.

## Reproducible output

With `-3` the audio samples were identical across eight direct runs. The files were not: the WAV `PEAK` chunk carries a timestamp, so a file hash changes every second. Compare decoded samples or measured properties, never the file hash. R2 was not re-tested; its fixture saw one run differ in the samples themselves.

## Troubleshooting

- Pitch looks wrong on a steady tone, or the waveform shows regular dips: the R2 engine is in use. Add `-3`.
- A hash-based regression check flaps: the `PEAK` timestamp, see above.
- `ffmpeg -af rubberband` is unavailable: FFmpeg 9.0.2 from Homebrew had no `rubberband` filter. Use the CLI.

## Official docs

- https://breakfastquay.com/rubberband/ (v4.0.0, 2024-10-25)
- Licence: GPL-2.0-or-later (Homebrew metadata and the project page); a commercial licence is offered for proprietary distribution. VCR runs the CLI locally and ships nothing.
