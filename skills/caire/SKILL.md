---
name: caire
description: Change a still's aspect ratio by seam carving with the caire CLI, keeping masked subjects intact while the background gives way. Load for square or wide versions of a still that a crop would cut; never for video frames.
---

# Caire

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

Evidence: v1.6.1, Linux x86_64, drawn 320x180 stills; partial.

## Use cases and limits
- Use when two subjects sit too far apart for a crop and the ground between them is plain.
- **Do not use on:**
  - Moving sequences. Carved frame by frame, a disc moving 8 px a frame stood still and a still wire jumped up to 8 px.
  - Straight lines crossing the ground: a wire bent 15.6 px (1.9 in the input).
  - Unmasked subjects: a round disc ended 0.43 as wide as it was high (plain scale 0.57). A drawn face was wrecked with `-faceDetect` on, exit 0. Real faces: untested.
- Set titles after the resize where you can. Check the result against `ADAPT-FOCAL-IN-FRAME` and `ADAPT-SAFE-ALL-ASPECTS`.
- Plain scale, crop or pad: `imagemagick` or `libvips`.

## Silent failures
- **Same file for `-in` and `-out`: the file is deleted.**
- `-textDetect` crashes when it finds text (exit 2, empty file). Adding `-debug` avoids it; use a mask instead.
- Without `-preview=false`, the windowless build exits 0 with an empty file.
- `-square -width 320 -height 320` on 320x180 gives 569x320, exit 0. Give `-width` and `-height` without `-square`.
- `-perc -width 25` means 25% narrower. On a square still it scales both sides instead of carving.
- `-debug true` (space, not `=`) ends the flags: a later `-mask` is ignored.
- Mask levels above 0 all count as white. A mask with black at 16 protects nothing.

## Capability map
[README and flags](https://github.com/esimov/caire/blob/v1.6.1/README.md), [Go API](https://pkg.go.dev/github.com/esimov/caire@v1.6.1).
- Tested: `-width`, `-height`, `-perc`, `-square`, `-mask`, `-rmask`, `-blur`, `-sobel`, `-textDetect`, PNG and JPEG.
- Untested: real faces, preview window, folders, URLs, stdin, BMP, Go API.

## Install and doctor
```sh
GOBIN=$PWD/output/bin go install -tags nowayland,novulkan,nox11,noopengl github.com/esimov/caire/cmd/caire@v1.6.1
```
The tags drop the preview window and its system headers; gcc is still needed. Homebrew (`brew install caire`) is untested. Run `vcr doctor`, then `caire -help`.

## Smoke test
```sh
examples/caire-aspect-change/run.sh
# expect: caire-aspect-change: OK
```
Two KNOWN FAIL lines come first: text detection and object removal.

## Resize with a mask
```sh
caire -preview=false -in still.png -mask keep.png -width 180 -out square.png
```
- Mask: same size as the still (else exit 1), pure black, white over each subject with a few pixels to spare.
- When only narrowing, masked areas stayed pixel-identical. They were damaged when the target was too narrow for them (150), and sometimes when enlarging. Compare before use.
- Both sides smaller: caire scales first, then carves, so subjects shrink but keep their shape.
- Beyond twice the width, the new area is streaks.
- `-rmask` thins an object; it left a sliver of 16 px. Inspect.

## Files
- Reruns are byte-identical.
- PNG alpha survives, but colour hidden under transparency steers the seams.
- 16-bit becomes 8-bit. ICC and EXIF orientation are dropped: rotate first. JPEG is written at quality 100.
- `-out` takes lower-case `.png`, `.jpg`; `.webp` and `.gif` fail. Stdout is always JPEG.

## Troubleshooting
- `Package xkbcommon was not found`: build with the tags above.
- `invalid memory address`: `-textDetect` without `-debug`.

## Official docs
- [v1.6.1](https://github.com/esimov/caire/tree/v1.6.1)
