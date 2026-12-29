---
name: nakkash
description: Render a JSON scene (title card, lower third, social clip) to PNG frames or MP4 with the nakkash binary, no browser, and check it first with nakkash check. Load once nakkash has been chosen; tested on 1.0.0, Linux x86_64.
---

# nakkash

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One JSON file holds layers, tracks and easings. Measured easing, colours, text and timing matched the JSON; frames were byte-identical alone, in sequence and on a second run.
- Silent failures, all exit 0:
  - No `bg` renders opaque black. Write `"bg":"#00000000"` for straight-alpha PNG.
  - A transparent scene written to MP4 loses its alpha.
  - `render` does not run `check`, and `check` exits 0 on `W` lines: read the lines, not only the code.
  - `check` says nothing about a layer that starts after the end, text hidden behind a shape or always at opacity 0, a repeated JSON key, or a picture stretched by its `box` (`"fit":"contain"` is untested).
- **Not a flash screen.** It misses red flashes and a whole frame flashing as swapped stripes, yet flags a 160x90 block in 960x540. Screen the encode with `iris-pse-detection` (`A11Y-FLASH-GENERAL`, `A11Y-FLASH-RED`).
- Scenes needing DOM or three.js: `playwright`. Logic in Rust: `ranim`.

## Capability map
[Scene format](https://github.com/lefinehq/nakkash/blob/v1.0.0/docs/design/scene-format.md), [checks](https://github.com/lefinehq/nakkash/blob/v1.0.0/docs/design/edits-and-checks.md).
- Tested: `rect`, `text`, `image`; `anim`, `in`, `span`; `check`, `render`, one `edit`.
- Untested: comps, slots, `batch`, `vary`, effects, 3D, `mblur`, sound, video, `import`, `trace`, macOS codecs. `--gpu` approximates the CPU frames: leave it off. Skip `skill install`: it writes agent skills into the project.

## Install and doctor
Download `nakkash-v1.0.0-x86_64-unknown-linux-gnu.tar.gz` from the v1.0.0 GitHub release; the fixture's `run.sh` pins its sha256. Check with `nakkash --version`; `vcr doctor` does not probe it. Pin the version: the 1.1.0 changelog lists scenes that draw differently.

## Smoke test
```sh
examples/nakkash-lower-third/run.sh
# expect: nakkash-lower-third: OK (nakkash 1.0.0; 19/23 checks; faults caught 16/17, false alarms 1/8)
```
Four `KNOWN FAIL` lines come first; the example README explains them.

## Recipe
```json
{"nakkash":1,"size":"960x540","fps":25,"dur":"2s","bg":"#24303A","fonts":["inter-bold.ttf"],
"layers":[
{"id":"plate","rect":"520x110","fill":"#C8102E","anchor":[0,0],"position":[48,380],"anim":{"scale-x":"0 -> 1 @0-16f out-cubic"},"check":{"judder":"intended"}},
{"id":"title","text":"Dana Okafor","font":"Inter-Bold 44","fill":"#FFFFFF","anchor":[0,0],"position":[64,430],"span":"12f-2s","offset":"12f","in":"fade 8f linear"}]}
```
```sh
nakkash check scene.json && nakkash render scene.json --out frames   # frames/frame-00000.png
nakkash render scene.json --out film.mp4
```
- `"anchor":[0,0]` places a rect by its top-left corner and text by its baseline start.
- `check` exits 1 on an `E` line and 2 on unusable input: misspelt key, unknown easing, missing font, letter or shown image.
- On Linux video is AV1 in MP4, slow in software. MOV is refused; ProRes is macOS only. `codecs fetch` (Cisco's H.264 library) is untested, as is encoding the PNG frames with `ffmpeg`.

## Troubleshooting
- `unknown font`: names come from inside the file. The `@fontsource/inter` bold file calls itself `Inter-Regular`.
- `AV1 in a .mov file`: write `.mp4`.

## Official docs
[Repository at v1.0.0](https://github.com/lefinehq/nakkash/tree/v1.0.0), [troubleshooting](https://github.com/lefinehq/nakkash/blob/v1.0.0/docs/guide/troubleshooting.md).
