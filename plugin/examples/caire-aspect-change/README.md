# caire aspect-change fixture

## Intent and scope

- **Tool/version:** caire v1.6.1 (Go module, MIT), built from source by `run.sh`. Its GUI dependency Gio needs Wayland, X11, Vulkan and EGL headers; Gio's own build tags `nowayland,novulkan,nox11,noopengl` leave them out, which gives a binary without a preview window.
- **Claim:** `caire -preview=false` changes a still's aspect ratio to exactly the requested size, and areas protected by a mask, by text detection or by face detection survive while the background gives way.
- **Exclusions:** faces (no face image is used: the drawn face is only there to show what happens when nothing is protected; `-faceDetect` on a real face is untested), the preview window, WebP/GIF/BMP input, URLs, stdin, speed at delivery sizes, taste.
- **Input:** drawn by `scene.py` with Pillow and a seeded NumPy noise: a red disc on the left, a title on the right, a diagonal wire between them, 320x180. No photographs, no external files.
- **Environment:** Linux x86_64, Go 1.27.x with cgo (gcc), Python 3.12+ venv in `output/venv`.

## Plan, before running

Written from the 1.6.1 source and README, before caire had been run once.

Claim checks (any failure is a KNOWN FAIL and makes the result partial):

1. `exact_sizes`: narrower, wider, shorter, taller, both axes smaller, both larger, one of each, and wider than twice the input all give the requested size, read by Pillow.
2. `mask_protects_disc_and_title`: 320x180 to 180x180 with a mask; the tight box of the disc and of the title each appear pixel for pixel in the output (exact search by our code). **Wrong-input proof:** the same check with the mask inverted must fail.
3. `mask_beats_scale_and_crop`: disc width/height is 1.00 after caire; plain scaling gives about 0.56, and no 180-wide crop holds both the disc and the title.
4. `first_seam_is_optimal`: on 20 random 8x7 images with `-blur 0`, the pixels caire removed form a connected seam whose energy equals the minimum found by listing every possible seam. Energy is the documented one: Sobel magnitude of the grey image, clipped at 255, zero at or below `-sobel`.
5. `matches_own_seam_carving`: on a 40x30 image with `-blur 0`, 12 seams of width and 8 of height equal our own Python carver bit for bit.
6. `text_detection_protects_title`: `-textDetect` and no mask, title box intact.
7. `rmask_removes_object`: a removal mask over the disc, narrowed by more than the disc's width, leaves no disc pixels.
8. `alpha_survives`: an unprotected RGBA still keeps only alpha values the input had, and the PNG stays RGBA.
9. `reruns_identical`: three runs, and three with every core busy, give the same bytes.

Recorded behaviour (facts to diff, not part of the claim): `-perc` direction and square inputs; `-square` when a side already matches; mask size mismatch; the grey level at which a mask counts; a protected area wider than the target; removal mask with too little narrowing; colour hidden under transparency; 16-bit input; stdout format; JPEG quality; EXIF orientation; input and output the same file; flags that change nothing; a space instead of `=` after a bool flag; per-frame use on a moving sequence; bend of the unprotected wire; what happens to an unmasked title, disc and drawn face.

- **Stop conditions:** caire does not build, or a run hangs (every run has a timeout).
- **Inspect:** `output/sheet.png`.

## Observation, after running

- **Date and environment:** 2026-12-29, host `vm`, Linux x86_64, Go 1.27.5, caire v1.6.1, Python 3.12, NumPy 2.6.0, Pillow 13.0.0. About 42 s once built, 70 to 80 s while other jobs filled the machine; the first run also builds caire (85 s in all).
- **Result: partial.** 8 of 10 checks pass, 2 KNOWN FAIL. The mask route holds; the text-detection route crashes and the removal mask leaves remains. Numbers are in `expected/facts.json`.
- **Wrong-input proof:** with the mask inverted, neither the disc nor the title is found in the output, and the picture shows no disc and a crushed title.
- **KNOWN FAIL `text_detection_protects_title`:** as soon as `-textDetect` finds text, caire 1.6.1 stops with a nil pointer (exit 2) and leaves an empty output file, because it draws on a debug mask that only exists with `-debug` or a mask. With `-debug` it runs and keeps all 420 white title pixels (417 without any protection), but one background pixel in the title box changed, so the strict check would still fail.
- **KNOWN FAIL `rmask_removes_object`:** 16 disc pixels stay as a red sliver after narrowing by 70 for a disc 56 wide. One wider mask (16 px margin, narrowed by 90) left none; that is one case, not a rule.
- **Seen in `output/sheet.png`:** row 1, input, mask, masked result with a round disc and clean title but a sharply bent wire, inverted mask, no mask (disc carved to a sliver-waisted lozenge). Row 2, plain scale, text detection, removal with sliver, both axes, target too narrow, removal too small. Row 3, a drawn face and disc wrecked although `-faceDetect` was on, then the 427-wide version. Row 4, beyond twice the width: the right third is horizontal streaks; taller has streaks at the foot. Row 5, moving sequence.
- **Moving sequence:** the disc moves 8 px a frame in the input and stands still in the output, while the wire that never moves shifts by up to 8 px between frames and wobbles back and forth.

**Changed after the first run**
- Inputs moved to their own folder: an input and an output shared a name and caire deleted the input.
- The sequence first tracked the title, which sat to the right of every seam and could not move, so that test could not fail. It now tracks the wire and the disc, 8 frames instead of 12.
- Added facts: white title pixels, the wide removal mask, disc and wire positions.
- To save time: 660 wide instead of 700 for "beyond double", 360x210 instead of 380x240, 260x220 instead of 240x240, three busy cores instead of four. At the first sizes the title in 380x240 and the disc at 700 were not pixel-identical, so a mask while enlarging is not a guarantee; at the recorded sizes 400x150 loses the title and 660 the disc.

**Limits:** the preview-flag fact belongs to this windowless build, where the window fails at once; a build with a GUI opens a window. The tie order between equal seams in `carve.py` was read from caire's source, so check 5 is not independent on that point; check 4 is. Blur (default 4) is not reproduced independently. Not covered: macOS, real faces, photographs, large stills, folders, URLs, stdin, WebP input.
