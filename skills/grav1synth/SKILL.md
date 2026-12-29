---
name: grav1synth
description: Add, read back or remove signalled film grain on a finished AV1 encode with grav1synth, without re-encoding. Load before applying a grain table or an ISO strength, because timed tables, full-range video and MP4 headers go wrong with exit 0.
---

# grav1synth

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Partial evidence: 17 of 30 checks, 0.2.0 on Linux x86_64, synthetic 640x360 clips from SVT-AV1. One grain setting for a whole limited-range film works: strength followed the AV1 formula within 0.24%, and removal restored every video packet. For other codecs, render grain into the pixels.

Silent failures, all seen with exit 0:
- **Full-range video**: black 0 becomes 16, white 255 becomes 235. Use limited range (`DELIVERY-RANGE-LIMITED`).
- **Tables that change over time** work only from MKV. In MP4, 40 of 48 frames had no grain; in IVF the change never came.
- **MP4 and MKV headers** still say "no film grain", and the audio language is lost. Use the recipe.
- **Short table**: frames after its last entry have no grain.
- **Broken later entry**: it and everything after it are dropped.
- **Same input and output path**: nothing is done.
- `inspect` rounds times up to whole seconds. Do not reuse them.

A failed run with `-y` destroys the previous output. Write to a new name.

## Capability map
- `apply`, `generate`, `inspect`, `remove`: tested on MKV, MP4, IVF; 8-bit, one 10-bit clip.
- `diff` (source and denoised copy to a table): tested once, 28% too strong on the darkest step. It stops on 1080x1920 ("data length mismatch"). `--filters` untested.
- [README](https://github.com/rust-av/grav1synth/blob/v0.2.0/README.md): full command list.

## Install and doctor
`cargo install grav1synth --version 0.2.0 --locked` needs FFmpeg headers and libclang; that line is untested. The fixture's `build.sh` builds the same source without installing. `vcr doctor` runs `grav1synth --help`; there is no `--version`.

MIT, but it links your FFmpeg: with a GPL build the combination is GPL.

## Smoke test
```sh
vcr example create grav1synth-grain-table
cd examples/grav1synth-grain-table && ./run.sh   # first run builds, some minutes
# expect: 17 of 30 checks pass
# expect: grav1synth-grain-table: OK
```

## Recipe
```sh
grav1synth apply clean.mkv -o grain.mkv -g film.tbl
ffmpeg -i grain.mkv -map 0:v -c copy grain.ivf
ffmpeg -i grain.ivf -i clean.mp4 -map 0:v -map 1:a -map_metadata 1 -c copy out.mp4
```
That route kept frames, timestamps, title and language, and set the header flag.

Table for a whole film (tabs or spaces):
```text
filmgrn1
E 0 9223372036854775807 1 7391 1
 p 0 6 0 8 0 1 0 0 0 0 0 0
 sY 5  0 0 32 16 104 96 176 48 255 0
 sCb 0
 sCr 0
 cY
 cCb 0
 cCr 0
```
- `sY` is a count, then grey level and scale pairs. With this `p` line, noise sd in 8-bit levels is scale / 8. The grain is one pixel fine; compare `FX-GRAIN-SCALE`.
- `generate clean.mkv -o grain.mkv --iso 3200` depends on frame size: scale 3 at mid grey for 640x360, 8 for 1920x1080. Luma only unless `--chroma`.
- Applying again replaces the grain.
- **Change over time** (units of 1/10,000,000 s): use MKV, put a keyframe on the change and end the first entry one unit early (`9999999`, then `10000000`). Without the keyframe, one later frame fell back to the old strength.

## Check the result
```sh
ffmpeg -c:v libdav1d -filmgrain 0 -i out.mp4 -map 0:v -f md5 -   # equals the clean encode
```
The decoder draws the grain. Browsers, phones and TVs are untested. Re-encoding bakes it in.

## Troubleshooting
- Exit 101: input is not AV1, or the encode has several tile groups.
- No table written: the file has no grain.

## Official docs
[Repository](https://github.com/rust-av/grav1synth/tree/v0.2.0), [AV1 specification](https://aomediacodec.github.io/av1-spec/) 7.18.3
