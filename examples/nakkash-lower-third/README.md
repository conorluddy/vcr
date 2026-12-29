# nakkash: a JSON lower third, checked and rendered without a browser

Status: partial on Linux x86_64, 2026-12-29 (nakkash 1.0.0). Four planned checks are KNOWN FAIL; see the observation.

## Intent and scope

- Tool: `nakkash` 1.0.0 (MIT OR Apache-2.0), official Linux x86_64 archive, pinned by sha256 in `run.sh`. Record: `catalog/tools/nakkash.json`. 1.1.0 (2026-12-25) and later were under a week old on 2026-12-29.
- Claim: a JSON lower third (animated text, shapes, one image) renders unattended, with no browser and no network, to numbered PNG frames (with alpha when the scene has no background) and to MP4 and MOV; positions, colours, timing and easing match the JSON; `nakkash check` finds the faults its documentation promises before anything is rendered.
- Exclusions: sound, video footage, comps, 3D, effects, motion blur, `.aep` import, slots and batches, `--gpu`, `nakkash skill install`, `codecs fetch` (H.264 on Linux), macOS codecs, later versions, visual quality. Its flash rule is not a substitute for `iris-pse-detection`.
- Sources read before the run, at tag v1.0.0 (commit f0aa1f4ad4f679fbceef055c113b43e9dc966a6d): `docs/design/scene-format.md`, `docs/design/edits-and-checks.md`, `docs/guide/*.md` and every use of the HTTP client. "Telemetry" in the source is local logging. Only the explicit `fonts fetch` and `codecs fetch` (and `ml`, not in this build) reach the network; there is no update check.
- Input: `scenes/lower-third.json`; a four-colour logo drawn by `build.py`; Inter Bold (OFL-1.1) converted to TTF from `@fontsource/inter` 6.0.0; the Inter Variable embedded in the binary.
- Side effects: everything goes to the ignored `output/`, including HOME and nakkash's cache.

## Plan, before running

`./run.sh --record`, look at the sheet, then `./run.sh`. The scene is 960x540, 25 fps, 50 frames. The expected values are typed into `judge.py`, apart from the scene file, and the easing formulas there are my own code.

1. Main scene: `check` prints no finding and exits 0.
2. 50 PNG frames named `frame-00000.png` to `frame-00049.png`, 960x540, fully opaque.
3. Plate width follows out-cubic over frames 0-16, every frame within 0.5 px (half a pixel is what an edge can be off by without moving a pixel).
4. Marker x follows CSS cubic-bezier(.65,0,.35,1) over frames 0-40, every frame within 0.5 px.
5. Pip y follows out-back (overshoot 1.70158) over frames 5-25, every frame within 0.5 px, and overshoots by at least 1.5 px.
6. Logo: quadrant colours follow a linear fade over frames 10-20 within 2 levels; edges at rest within 0.5 px.
7. Flat colours at rest exact to 1 level; half-opaque glass equals the plain sRGB average with the background to 1 level.
8. Title at rest against Pillow (FreeType) drawing the same TTF at ten times the size: ink edges within 1 px, ink area within 3 %, mean coverage difference under 0.02; no title ink before frame 12.
9. Without `bg`: PNG alpha is straight (glass is 51,102,204 at alpha 128, 1 level), empty pixels are alpha 0, and my own composite over the background equals the opaque render to 2 levels (two roundings).
10. Frames 0, 7, 13 and 30 rendered alone equal the same frames in sequence, byte for byte.
11. A second run, on one thread, is byte-identical (all PNG).
12. MP4 and MOV: ffprobe counts 50 frames, 25/1, 960x540, tagged bt709 for primaries, transfer and matrix, limited range; decoded flat colours within 4 levels and marker within 1 px on every frame.
13. The judge rejects seven wrong inputs, each by the named check: plate 8 px off, wrong easing, wrong colour, larger title, marker two frames late, logo mirrored, premultiplied alpha.
14. `check` fault table (`faults.py`): every fault the documentation of 1.0.0 lists as built or as an error is reported with the documented exit code (1 for errors, 0 for warnings, 2 for unusable input; for a missing image, any non-zero code), and no clean control gets a finding. Faults it does not promise are recorded, not judged: a layer that starts after the end (listed as a goal, not as built), one wholly off the canvas, one hidden behind another, one always transparent, red flashes of equal luminance, a repeated JSON key, a missing image that is never shown. Flashing scenes are only checked, never rendered.

Recorded, not judged: what a video of the transparent scene does with its alpha, and whether `--codec prores` is refused here.

Stop conditions: the binary does not run (then build from source); any check failing stays as KNOWN FAIL.

## Observation, after running

- 2026-12-29, vm, Linux x86_64, official 1.0.0 binary in a network namespace with no interfaces. `./run.sh` from an empty `output/` took 32 s on a loaded 4-core machine, download and venv included. Nothing was built from source. 50 PNG frames take about 0.4 s; the AV1 encode of the same 50 frames took 25 s under load.
- Result: partial, 19 of 23 checks. `expected/` holds the verdicts; the measurements below are in the ignored `output/measured.json`.

| Check | Observed |
| --- | --- |
| Main scene in `check` | `OK 26`, exit 0 |
| Plate, marker, pip against formulas | worst error 0.003, 0.009 and 0.004 px; overshoot 1.99 px |
| Logo fade, flat colours | within 0.5 level, edges exact |
| Title against Pillow | same ink edges on all four sides, area -0.3 %, mean coverage difference 0.003 |
| Frame alone, second run on one thread | byte-identical |
| MP4 | AV1, 50 frames, 25/1, bt709 tags, limited range; colours within 3.2 levels, marker within 0.23 px |
| Transparent scene with `"bg":"#00000000"` | straight alpha: glass 52,102,203,128 |
| Judge on wrong inputs | seven of seven rejected by the named check |
| Fault table | 17 of 17 faults reported, 16 with the planned exit code; 1 false alarm in 8 controls |

KNOWN FAIL:

- **No `bg` is not transparent.** The plan assumed that leaving `bg` out gives a clear frame; it gives opaque black, with exit 0. A clear frame needs `"bg":"#00000000"`.
- **MOV.** `AV1 in a .mov file; expected a .mp4 file for AV1`, exit 2. Without `nakkash codecs fetch` (Cisco's OpenH264, not fetched here) Linux writes AV1 in MP4 only.
- **Exit code of the overlap fault.** Planned 0 (a warning), observed 1, because `contrast` also fired on the same white-on-white text. The overlap was reported; the plan was wrong, not the tool.
- **False alarm: flashing on a fifth of the frame.** The documentation says a quarter or more. The rule reads the mean of 16 cells (4 x 4 over the whole frame) and counts a cell when its mean moves by 0.1, so a block touching four cells counts as a quarter. (That control also drew `unsafe` warnings, since I put its block in the frame corner.)

Recorded, no finding and exit 0 from `check`: a layer that starts after the end, text hidden behind a later shape, text always at opacity 0, a repeated JSON key, a missing image on a layer never shown, a 2:1 picture stretched into a square box, red flashes of equal luminance, and the whole frame flashing as swapped stripes. A layer wholly off the canvas is reported. Also: `render` exits 0 on a scene that `check` fails; a transparent scene written to MP4 loses its alpha without a word (`yuv420p`, exit 0); `--codec prores` is refused; the printed `fix:` line of the off-canvas fault cleared it when applied.

Changed after the first run: the transparent scene with an explicit clear `bg` was added beside the failing one; the two flash probes (stripes, 3 % block), the render of a failing scene and the `fix:` line were added; the font's internal name is corrected in `build.py`, because the npm file holds bold outlines but calls itself Inter-Regular; the MOV and transparent-video steps no longer stop the run; the judge keeps frames as 8-bit to save memory. No tolerance changed.

- Inspection: the sheet shows the plate wiping open, the title fading in on it with the role line under it, the logo fading in, and the markers moving. Text is clean and nothing is cut off. The scene without `bg` is black; the one with a clear `bg` lets the sheet's checkerboard through.
- Licences: the archive ships MIT and Apache-2.0 texts, Inter's OFL-1.1 and `THIRD_PARTY_LICENSES.txt`; its index names permissive licences and the AOM patent licence for rav1e, and no GPL or LGPL. OpenH264 has Cisco's own binary licence and applies only after `codecs fetch`.
- The archive matches its published sha256 sidecar, but its entries carry macOS attributes and dates of 2026-12-20 and 21, so it was repacked on a Mac after the release workflow.
- Later versions, from the changelog only: 1.1.0 changes mask feather, faux italic lean, letters of CFF fonts (0.7 % larger), pictures drawn smaller than their size, `light-burst`, `stereo-3d` and several other effects; 1.2.0 changes sideways, HLG and PQ clips and `simple-choker`. This scene uses none of these. The flash rule's grid is the same in the 1.2.0 source.
- Does not establish: macOS, H.264, HEVC or ProRes output, sound, video footage, effects, 3D, imports, `--gpu`, or how `check` behaves on large scenes.
