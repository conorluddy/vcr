---
name: libopenmpt
description: Render a tracker module (MOD, XM) to a WAV offline with openmpt123 from libopenmpt. Load before rendering one for a music bed, because a broken module exits 0 with an empty or silent WAV and the defaults add a tail and random dither.
---

# openmpt123 (libopenmpt)

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Turn a supplied MOD or XM into a WAV of known length. For MIDI use `fluidsynth`.
- Evidence is partial: 0.8.10, Linux x86_64, two modules we wrote. Untested: IT, S3M, real modules, macOS. Nobody listened.
- **A module's licence is separate from the player's** (SOUND-LICENSE-RECORD).

## Capability map
[Site and manual](https://lib.openmpt.org/libopenmpt/) (not reached from here).
- Tested: `--render`, `--batch --output`, `--info`, and the flags below.
- Untested: `--gain`, `--tempo`, `--pitch`, `--seek`, live playback, the C, C++ and JavaScript libraries.

## Install and doctor
No package was tested. The example's `build.sh` builds the tag `libopenmpt-0.8.10` from GitHub into `output/` (10.5 minutes of CPU time). Check with `openmpt123 --version` and `vcr doctor`. WAV output on Linux needs libsndfile (LGPL) at build time; without it: `file format handler 'wav' not found`.

## Smoke test
```text
vcr example create libopenmpt-module-render && (cd examples/libopenmpt-module-render && ./run.sh)
# expect: OK libopenmpt-module-render (31/42 checks passed)
```
`KNOWN FAIL` lines come first; they are the recorded result.

## Recipe
```text
openmpt123 --render --samplerate 48000 --channels 2 --float --gain 0 --stereo 100 --filter 8 \
  --ramping -1 --repeat 0 --subsong 0 --ctl play.at_end=stop song.mod
```
Writes `song.mod.wav` beside the module. The song was exactly 1720320 frames (35.84 s). Rendered with the default ending, all 80 notes were within 5 ms and 0.02 cents.

Then check the WAV yourself: it has samples, it is not silent, and it is as long as `--info` says.

## Silent failures
- **Broken or missing module: exit 0**, error on stdout only, an empty WAV. `--quiet` hides the error. `--force` replaced a good WAV with the empty one.
- **Truncated module: exit 0, no warning, full-length silence.**
- **100 ms tail** without `play.at_end=stop`. With it, a note still sounding is cut dead: see SOUND-TAIL-INTACT.
- **`--no-float` alone differs every run** (random dither). Add `--dither 0`.
- **Float WAVs differ in bytes, not samples**: the header holds the time. Compare samples, or `ffmpeg -i a.wav -map_metadata -1 -c:a copy -fflags +bitexact b.wav` (SOUND-SYNTH-DETERMINISM).
- **Clipping is not reported**: 16 loud channels peaked at 1.16 in float and clipped in 16-bit. Render float, measure, then lower the level.
- **Default subsong is all**: unreachable patterns are added after the end. Keep `--subsong 0`.
- **`--repeat -1` with `--render` never ends** and fills the disk. `--end-time 20` stopped it at 20.03 s.

## Sound settings
- A MOD at `--stereo 100` is 9.54 dB from side to side; 50 gives 4.44 dB, 200 is hard left and right.
- `--filter 1` leaves an unwanted high tone at -30 dB, 2 at -60, 8 at -100 (one sine sample, XM). Pitch does not change.
- XM pan law depends on which tracker the player thinks wrote the file; padding bytes alone moved a centred note by 3 dB against a hard-panned one. `--info` prints its guess under `Tracker`.

## Troubleshooting
- `file already exists`, exit 1: delete the WAV or add `--force`.
- `--render` with `--output` exits 1. To name the file: `--batch --output x.wav song.mod`.

## Official docs
- https://github.com/OpenMPT/openmpt/tree/libopenmpt-0.8.10
