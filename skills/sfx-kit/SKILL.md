---
name: sfx-kit
description: Choose a ready CC0 sound effect (whoosh, impact, riser, click, sting) from SFX Kit's metadata and place it on a picture beat by its sync point with FFmpeg. Load when a film needs finished effects; use plinkfx for sounds rendered from code.
---

# SFX Kit

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- 320 WAVs (48 kHz, 24-bit) with uses, length, sync point and level in `sounds.json`. CC0.
- Partial evidence: 1.0.0, Linux x86_64. Nobody listened; have a person do so. macOS is untested.
- For editable or varied takes use `plinkfx`; for designed layers `csound`.

## Capability map
Reference: [GUIDE.md](https://github.com/wyzowl/sfx-kit/blob/v1.0.0/GUIDE.md).
- Tested: `sync.at`, `sync.meets`, `variant`, `use_for`, `fits_seconds`, `duration`, `level`, playback rate 1.1, trimmed starts.
- Untested: `under_voiceover_db`, `span_seconds`, `tuning`, `pairs_with`, loops, `adapt.notes`.

## Install and doctor
`git clone --depth 1 --branch v1.0.0 https://github.com/wyzowl/sfx-kit`; expect commit `71815349a59f…`. `vcr doctor` does not probe it.

## Smoke test
```text
cd examples/sfx-kit-sync-placement && ./run.sh   # 55 MB download, python3, ffmpeg
# expect: ok: sync-whoosh
# expect: KNOWN FAIL: sync-impact
# expect: KNOWN FAIL: placement
# expect: sfx-kit-sync-placement: OK
```

## Silent failures
- **`sync.at` can be later than the attack.** Placed by it, `cinematic-slam-massive` hits 79.7 ms early, `impact-deep-soft` 40.8, `cinematic-drum-massive` 30.4, `cinematic-metal-big` 26.1. All 20 `impacts` and `cinematic-hits` attack within 7.9 ms of the file start, so for these four put the file start on the beat.
- 30 `instant` sounds are at half level over half a 30 fps frame before `sync.at`: writing ticks, `click-toggle-on-*`, `boom-drop-*`, some stings. `expected/facts.json` lists them; measure the one you use (SOUND-SFX-PEAK-ALIGN).
- `sting-warm-short` is loudest 24.0 ms after `sync.at`.
- **`amix` changes levels by default.** It lowered a seven-sound mix by 16.9 dB at the first beat and 2.5 at the last. Use `normalize=0`.
- 15 stereo sounds are over 1 dB louder on one side, `sting-tech-short` by 3.47, though the pack says "never panned". No mono fold lost more than 1.12 dB.
- The schema accepts misspelt optional fields, so check any field your code reads.

## Choose and place
Filter `sounds.json` on `category`, `sync.meets`, `variant` and `fits_seconds` (the length of the move). Whoosh, 0.45 s slide, `intensity: soft` gives only `whoosh-medium-soft`.

Start = beat - `sync.at` / rate, in samples at 48,000 Hz. Below zero, cut that much off the start. Here a riser peaks at 1 s and a whoosh at 3 s:
```bash
ffmpeg -i sounds/risers-and-fallers/riser-2s-soft.wav -i sounds/whooshes/whoosh-medium-soft.wav -filter_complex \
 "[0:a]aformat=channel_layouts=stereo,atrim=start_sample=47712,asetpts=PTS-STARTPTS[a];\
[1:a]aformat=channel_layouts=stereo,adelay=133008S:all=1[b];[a][b]amix=inputs=2:normalize=0" -c:a pcm_s24le mix.wav
```
For rate 1.1 put `asetrate=52800,aresample=48000` first. The six sounds that landed were within 16.3 ms.

By file start, 91 of 320 miss by over half a frame.

## Level
Peaks are at most -3.2 dBTP as supplied. Three strong hits on one beat reached -4.7. Measure the final mix (SOUND-TRUE-PEAK).

## Troubleshooting
- Checksum stop: GitHub rebuilt the archive. Clone the tag instead; it gave the same files.

## Official docs
- https://github.com/wyzowl/sfx-kit/tree/v1.0.0
