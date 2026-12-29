# DepthFlow: a still and a supplied depth map to a looping parallax shot

## Intent and scope

- Tool: DepthFlow 1.0.1 (PyPI, 2026-08-25) on ShaderFlow 0.13.0 (2026-10-31); both declare AGPL-3.0 in their metadata.
- Claim: one still plus a **supplied** depth map becomes a short parallax video with a loopable camera move, unattended, and every depth plane moves by the amount the settings ask for, near parts more than far parts.
- Not covered: depth estimation (`da1`, `da2`, or leaving the depth map out): the models come from huggingface.co, which is refused here, so that route is **untested**. Also untested: a GPU, macOS, photographs, dolly, focus, zoom, lens, blur, vignette and colour settings, realtime window, sizes above 640x360.
- **Install without PyTorch.** DepthFlow declares torch, torchvision and transformers, but imports them only when it estimates depth. `run.sh` installs `requirements.txt`, then `depthflow==1.0.1` with `--no-deps`. Nothing in the tool is patched. `pip check` complains about the three missing packages, and only the supplied-depth route works.
- Read before the first run: neither package has telemetry or a version check. `input` without an image downloads a wallpaper (pooch) and without a depth map downloads a model. Importing the estimators creates a disk cache below the user cache folder; shader errors go to the user log folder. `run.sh` points HOME, XDG folders and TMPDIR into `output/` and every proxy variable at a dead port.
- OpenGL: software (llvmpipe) through EGL with no display. Where libEGL is missing, `run.sh` unpacks three pinned Ubuntu packages into `output/`. The EGL and GL names are given to glcontext through its own variables, because its lookup does not see unpacked libraries.
- Input: drawn by `make.py`; no outside material.

## Plan, before running

Scene, 640x360: background and three rectangles at depth 0, 1/3, 2/3 and 1 (0, 85, 170, 255; white is near), four markers on each plane, eight colour patches on the background.
Move: the package's own `Circle` preset values (offset 0.5 in a circle, steady 0.30, isometric 0.60, height 0.20), 48 frames at 24 fps, one turn.

The expected position comes from the ray model, worked out by hand from the definitions in `camera.glsl` and `depthflow.glsl`, with no marching. Units: 1 is half the picture height, y up. A ray starts at `p + I*g` (p camera offset, I isometric, g screen point) on the plane z=0 and ends at `g + p - p/(1 - h*s)` on z=1 (h height, s steady). A plane of depth d lies at `z = 1 - h*d`. So source point x appears at

    g = (x - p * h*(d - s) / (1 - h*s)) / (1 - (1 - I)*h*d)

Checks (a false one is a KNOWN FAIL):

1. Every marker, every frame of the MP4: within 0.5 px of the formula (half the pixel pitch, below what anyone sees).
2. The same with other settings (height 0.30, steady 0, offset 0.3), so the amount follows the settings.
3. Motion against the camera grows strictly with depth, and near markers move left when the camera goes right and down when it goes up.
4. The judge refuses a run with the depth map inverted, on both check 1 and check 3.
5. Depth edges: no holes (no black or green), and the smear that fills the uncovered strip beside the near plane is as wide as the formula says, within 1.5 px (the picture's own 2x2 softening plus one pixel of reading error).
6. Height 0 (no movement): patch centres of the rendered frames equal the source within 1 level.
7. Loop: frame 48 of a longer run equals frame 0 within 1 level, and the step from the last to the first frame is no larger than the largest step inside the loop plus 0.5 px.
8. ffprobe: H.264, 48 frames, 24/1, 640x360, 2 s, yuv420p, no audio.
9. The MP4 declares its colour matrix, primaries and transfer.
10. Two processes give the same frames and the same MP4 bytes.

Check 9 was written after a half-second trial of the OpenGL context showed no tags; the others were written before any measurement.

Recorded facts, with no pass mark: what the tool says and does when the depth map is inverted, 16-bit, another size, another shape, named wrongly or left out; what the plain command line gives without a Python scene; what it gives for a 4:3 still with no size named.

Stop: no OpenGL context, or free disk under 4 GB.

## Observation

Run 2026-12-29 on Linux x86_64, Python 3.13.18, Mesa 25.2.8 llvmpipe. Result: **partial**, nine of ten checks hold and check 9 is a KNOWN FAIL. Measurements go to `output/measured.json`; typical values:

| Check | Seen |
| --- | --- |
| 1, 2 position | largest error 0.21 px (circle), 0.13 px (other settings) over all markers and MP4 frames |
| 3 order | px per unit of camera offset in x, far to near: +11.4, -1.3, -14.8, -29.1 at steady 0.30; 0, -18.6, -39.1, -61.4 at steady 0, height 0.30 |
| 4 inverted map refused | error 38 px and the order reversed (-29.2, -14.9, -1.4, +11.0) |
| 5 edges | no holes; uncovered side 24.5 px wide against 24.0 by formula, covered side 1.4 px |
| 6 colour | 0 levels in the rendered frames; the MP4 is off by 1 level read as BT.601 and 10 read as BT.709 |
| 7 loop | 0 levels; last step 1.9 px, largest inner step 2.1 px |
| 9 tags | matrix, primaries and transfer all unknown: **KNOWN FAIL** |

At steady 0.30 the second plane sits almost on the pivot and hardly moves, and the background moves *with* the camera. "Near moves more" is true of motion against the camera, not of plain distance travelled.

Facts, all without a warning or an error unless named:

- **Inverted map**: renders, with the depth order turned round.
- **16-bit PNG map**: read as depth 0 everywhere on llvmpipe, so the whole picture slides as one flat card. Another driver may do something else. The same map passed from Python as float32 from 0 to 1 is right.
- **Half-size map of the same shape**: right. **Square map for a 16:9 still**: fitted by height, not stretched, so planes tear away from their pictures.
- **Plain command line** (`state`, `input`, `main`): a video in which nothing moves. Motion needs a Python scene with an `update` method.
- **4:3 still, no size named**: 1920x1080 with each side filled by one stretched pixel column, although `input` sets the size from the still: `main` defaults override it.
- **Wrong file name**: FileNotFoundError. **No map**: ModuleNotFoundError for torch here; with PyTorch installed it would try to download a model.
- `h264_metadata` names the missing tags without encoding again (smpte170m matrix, bt709 primaries and transfer).

What the contact sheet (`output/contact.png`) shows: still and map; frames 0, 12, 24, 36 with the blue near card swinging most; the near card's edge enlarged at frames 0 and 24, its uncovered left side a soft blue fade; inverted (left cards grow and smear) and 16-bit (flat); the square map (cards torn, markers cut) and the 4:3 still with its left card stretched to the frame edge.

Time: about 80 ms a frame at 640x360 on llvmpipe with four cores, a software figure that says nothing about a GPU; the checks take about 40 s. The first install takes 10 to 20 s, and `output/` ends at about 420 MB.

Changed after the first runs, no limit moved:

- Check clips went from 12 to 6 frames for speed before any result had been seen.
- Check 4 first passed only because the inverted run pushed the background markers out of the frame. The outer markers and the near card were moved inwards and the inverted run uses offset 0.3, so the reversed order is now measured.
- Check 5 first looked at an edge where hardly anything is uncovered (0.4 px) and so could not tell a smear from a sharp edge. It now reads the uncovered side at frame 24.
- The square map was first a crop of the middle, which the tool places correctly because it fits by height. It is now squeezed, as a square model output would be.

Licences: neither wheel ships the AGPL text; the licence is stated in the metadata only (ShaderFlow includes one MIT notice, for its window code). What AGPL-3.0 means for a pipeline and for rendered video is for a person to judge. certifi and tqdm carry MPL-2.0; pyfluidsynth (LGPL-2.1, listed by ShaderFlow, not used here) is installed with it.
