# dolly-screen-shot

## Intent and scope

- Tool: Dolly 0.3.1 (tag v0.3.1, commit 2afd4b8 of 2026-12-08), official release archive for Linux x86_64, sha256 in `run.sh`.
- Claim: a UI screenshot and a short recording become a filmed shot of a virtual screen with a keyframed camera, as a PNG sequence and an MP4, unattended and without a display.
- Not covered: the Studio window, `dolly capture`, MCP, sound, cue checks, hevc10, `--cache`, GPUs, macOS, 4K, whether the lens look is good.
- Licences: Dolly MIT. The archive holds `THIRD_PARTY_NOTICES.md`: Kiln (MIT), Clay (zlib), stb (public domain or MIT), Plus Jakarta Sans and JetBrains Mono (OFL 1.1, baked into the Studio's atlas), bundled `libSDL3` (zlib). It links the system's libpng, zlib and Mesa, and runs the system's `ffmpeg` and `ffprobe` (LGPL or GPL by build) as separate programs.
- Input: drawn by `scene.py` (grid, text, colour patches, a recording whose frames carry their number in six black or white cells). No third-party art.
- Install: binary, and where the machine has no `libEGL` or `libGLESv2`, three Ubuntu 24.04 `.deb` files unpacked (not installed) into `output/`. Those need the machine's own `mesa-libgallium` 25.2.8-0ubuntu0.24.04.5. Needs `ffmpeg` with libx264 and prores_ks, and Python 3.12 or later.

## Plan, before running

The camera reference in `scene.py` was written from the documented model (24 mm high gate, y up, metres, image centred on the origin) and the usual published easing formulas. The documents do not say which keyframe owns an easing or which way roll turns; both were read from the source and are tested here against the opposite reading.

Checks (each is pass or fail):

1. `corners`: in all 60 frames of a move with five easings (linear, cubic_out, ease_in_out, expo_out, bezier), roll and off-axis targets, the four corners found in the picture lie within 0.5 px (640x360) of the reference.
2. `corners_can_fail`: the same check on a render whose stage has one key moved by 20 mm reports more than 0.5 px.
3. `colours`: with every effect set to zero, seven patches of the screenshot come out within 1 of 255 in PNG.
4. `recording`: a 30 fps recording that starts at 1.0 s in a 30 fps film shows its frame k in film frame 30 + k, then holds its last frame.
5. `recording_24`: a 24 fps recording in a 30 fps film shows the frame that is on screen at that time, floor(24 n / 30).
6. `recording_24_still`: with that recording, frame n rendered alone equals frame n of the sequence.
7. `recording_colours`: patches of the BT.709-tagged recording within 4 of 255.
8. `repeat`: the PNG sequence with all effects on (depth of field, subpixels, bloom, grain) is pixel-identical in a second run.
9. `single_frames`: frames 7, 19, 41 and 55 of that sequence rendered alone (`--frame`) are pixel-identical to the sequence.
10. `mp4`: 60 frames, 30/1, 640x360, h264, yuv420p, bt709 tags; patches within 3 of 255 of the source.
11. `alpha_png`: with a transparent stage, alpha is 255 on the screen and 0 off it, and the white border stays white (straight alpha) where alpha is partial.
12. `alpha_prores`: ProRes 4444 has an alpha channel within 2 of 255 of the PNG.
13. `inputs_untouched`: the project folder outside `out/` is byte-identical after all runs.

Probes (recorded as seen, no expectation): misspelt keys, missing image, second image of another shape, JPEG source, a key after the end, lens values outside the schema, transparent pixels in the screenshot, a gAMA chunk and a wide-gamut ICC profile, the default look's effect on patch colours, subpixel ripple on flat grey over distance, field of view between two keys, `--transparent` with H.264, an untagged BT.709 recording.

Stop if the binary cannot open an OpenGL context in software.

## Observation, after running

2026-12-29, host `vm`, Ubuntu 24.04 x86_64, software OpenGL (llvmpipe, LLVM 20.1.2, Mesa 25.2.8), ffmpeg 6.1.1, Python 3.13. Result: **partial**, 11 of 15 checks pass, 50 to 60 s on a machine shared with other jobs. Measurements are in `output/measured.json`.

| Check | Seen |
| --- | --- |
| corners | worst 0.30 px, mean 0.08 px over 60 frames. Read the opposite way, easing misses by 36.9 px and roll by 43.7 px |
| corners_can_fail | key target moved 20 mm: 3.56 px; key position moved 20 mm: 0.42 px |
| colours | worst patch 0.36 of 255 |
| recording, recording_colours | frames 0 to 23, then 23 held, none wrong; worst patch 2.28 |
| recording_24 | **KNOWN FAIL**: 6 of 30 film frames show the next recording frame early |
| recording_24_still | **KNOWN FAIL**: the same frame rendered alone shows another recording frame than the sequence |
| recording_24_converted | after `ffmpeg fps=30:round=up,tpad`: none wrong, and three single frames right |
| repeat | 60 of 60 identical |
| single_frames | **KNOWN FAIL**: 7, 19 and 41 identical; 55 differs, because the recording has ended there |
| mp4, mp4_colours | 60 frames, tags right; **KNOWN FAIL** on colour: 3.20 of 255 against a limit of 3 |
| alpha_png, alpha_prores | straight alpha; ProRes alpha within 1 of 255 |
| inputs_untouched | identical |

Why the recording checks fail: for a film Dolly resamples the recording with ffmpeg's `fps` filter, which rounds to the nearest frame; for a single frame it seeks with `-ss`, which returns the next frame at or after that time. After the recording ends, the film holds the last frame (23) and a single frame shows the one before it (22).

Why the MP4 colour check fails: 4:2:0 H.264 loss. The same PNG frames encoded by plain ffmpeg at the same CRF 16 were 4.4 off at worst (one manual run). The limit was set too tight, but it was set before the run, so it stands. It is close enough that another x264 build could land on the other side; that would show as a difference from `expected/`.

Changes after the first run:

- `corners_can_fail` first moved the key's position by 20 mm. That gave 0.42 px, under the limit, because the camera keeps looking at its target. It now also moves the target. So the corner check notices a wrong target far better than a small wrong position.
- `mp4` was split into structure (`mp4`) and colour (`mp4_colours`), so the colour failure does not hide what passed.
- `recording_24_converted` was added to test a way round.
- `single_frames` was explained by a new probe, `after_the_recording_ends`.
- The film look was moved closer and the ripple distances shortened: at the first distances the subpixel stripes had already faded out, so nothing was being tested.
- The gAMA probe gained the common value 45455.

Probes: misspelt keys, an unknown easing or flag, a missing image, a JPEG and a second image of another shape all stop with exit code 1 and write nothing; the message is only an error name (`UnknownField`, `PngReadHeaderFailed`) without the key or file, except for the shape and the flag. Accepted without a word: a 2 mm lens (the schema's minimum is 18), a key after the end of the film, `--transparent` with H.264 (no alpha in the file), a screenshot's transparent pixels (drawn opaque), a wide-gamut ICC profile (ignored, raw numbers used), an untagged BT.709 recording (23.1 of 255 off). A gAMA chunk of 45455 changes nothing; 100000 is applied. The default look moves patches by up to 14 of 255. The stripes show only below about 0.3 virtual pixels per output pixel, and flat grey seen straight on had no ripple above 0.3 of 255; tilted screens were not measured. Between two keys with `fov_deg`, the focal length is interpolated, not the angle.

A manual `strace` of one PNG sequence showed no network connection and writes only to the output folder and Mesa's shader cache.

Looked at `output/sheet.png`: top two rows the plain shot turning and rolling with a clean white border, readable text and the recording's number counting up; bottom two rows the default look, starting close on blurred-edge text with faint colour stripes and pulling back to the rounded screen with a soft light on the glass.

Not established: other GPUs or Mesa versions, macOS, 4K, sound, cues, the Studio, the accuracy of depth of field.
