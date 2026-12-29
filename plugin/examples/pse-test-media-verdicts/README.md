# PSE Test Media: do the clips contain what their names say?

> **Flashing content.** The clips this example makes flash by design and can be dangerous to people with photosensitive epilepsy. They stay in ignored `output/`. Do not play them, preview them, put them in a page or a review, or commit them. Look only at `output/sheet.png`, which shows separated stills.

## Intent and scope

- **Tool:** pse-test-media (Trace R&D Center), no tags or releases. Pinned to commit `5ab24fec9de3c320b19d46b82bebf8731f92bd2f` (2026-12-08) by tarball sha256 in `run.sh`. BSD-3-Clause (`LICENSE` in the tarball). It ran with the pins in `requirements.txt`.
- **Claim:** the scripts generate benchmark clips whose decoded frames really contain the flash count, luminance or colour change, area and red saturation that each case name states, so a flash checker can be tested with them.
- **Cases:** 19 of 346, listed in `cases.json`: single-area luminance and red, two-area synchrony, the WCAG 341x256 area pair, and whole-screen broadcast cases. Some were picked because reading the source showed that the project's own labels disagree about them.
- **Not covered:** the other 327 cases as frames, 60 fps, scene changes, combined red and luminance, viewing these on a display, whether the cases match any standard's own test material, macOS. Nothing here says that a clip is safe or that a checker conforms to a standard.

## Plan, before running

Written on 2026-12-29 after reading the scripts, CSV and JSON files and before generating any clip.

Definitions, **typed from memory** (WCAG 2.x relative luminance, general and red flash; CIE 1976 u'v'; sRGB D65 matrix) and implemented in `measure.py`:

- Relative luminance `0.2126 R + 0.7152 G + 0.0722 B` on linear sRGB. A transition is a change of 0.1 or more against the running extreme since the previous transition, in the opposite direction, with the darker state below 0.80.
- Red transition: from or to a state with linear `R/(R+G+B) >= 0.8`, with a u'v' distance of 0.2 or more between the states, opposite to the previous one.
- Hazard: 7 or more alternating transitions (more than 3 flashes) in one second, made at the same frames by 25% or more of one window: 416x416 for the `trace24` sets, 341x256 for `wcagc`, the whole screen for `broadcast`. One second is half open: 30 frames at 30 fps, so transitions exactly 1.0 s apart are not in the same second. That choice follows the pattern READMEs; WCAG's wording does not settle it.
- For the reason a case passes, the same count is repeated with loose limits (luminance 0.05; u'v' 0.15 and red ratio 0.7) to see that the alternation is there and only the named dimension falls short.

Checks:

1. **Formulas:** `measure.py` reproduces the red ratio and luminance of every row of the project's published swatch table to 0.0002.
2. **File:** each clip is 1920x1080, FFV1, at the JSON's frame rate, with 10 padding frames plus one per CSV row; the FFmpeg command line and OpenCV decode the same bytes.
3. **Pixels:** every decoded frame equals the frame rebuilt here from the area PNG and the CSV colours.
4. **Verdict:** pass or fail measured from the decoded pixels equals the one in the case name.
5. **Reason:** for each passing case, the measured dimension that falls short is the named one, and the others exceed their limits.
6. **CSV label:** the set's CSV gives the same verdict as the measurement.
7. **JSON label:** the case's `expected_result` for the set's own standard gives the same verdict as the measurement (`trace24` and `wcagc` sets). From reading the files I expect 6 and 7 to fail for some cases; they stay checks because a harness reads exactly those fields.
8. **Lossless routes:** HuffYUV from the tool, and FFV1 re-encoded with `libx264rgb -qp 0`, leave every pixel unchanged.
9. **Wrong input:** a failing case with one flash removed from its CSV, and one with its passing-area PNG, must no longer measure as fail.

Recorded, not checks:

- The same three cases through I420, MJPG and mp4v from the tool and `libx264 -crf 18` in 4:2:0: whether pixels change, and whether the measured verdict changes.
- A scan of all 346 cases for labels that disagree.
- Probes for silent failures: unknown codec, codec the container cannot hold, missing case file, area PNGs of different sizes, another working directory, `--precedence=config`, a set directory without its trailing slash, a second CSV that is too short.
- **IRIS 1.1.2** on the FFV1 clips against the named verdict. A mismatch is information about IRIS, not a failed check of this tool. IRIS measures area against the whole frame, so I expect it to pass the small-area failing cases.

Failure rule: a failed check stays, `run.sh` prints `KNOWN FAIL`, and the result is partial.

Changed after the first run on 2026-12-29:

- The first run did all 19 cases, three of them through every codec, and IRIS on all of them. It took over 8 minutes on a busy machine, mostly the tool itself (one process start and 34 full HD recolours per case). The normal run now does 11 cases, one of them through the lossless codecs, I420 and x264, and IRIS on 3. `./run.sh --all` still does everything; it is not diffed.
- Check 5 first failed on `05m70f007_05n30ff007`. The fault was in this harness: it had no name for "one area is a frame late" and filed the case under area. `measure.py` now also takes the busiest single pixel, so "out of step" (each pixel makes 7 transitions, only 6 are shared by enough area) is told apart from "too few". The verdict did not change.
- **Check 10 was added:** every luminance and red pattern file (442), as one pixel's history, measures as its name says. It fails.
- The codec test was widened to the colours of all 442 patterns, as flat blocks in one still frame, because three cases alone showed no changed verdict.
- The silent-failure probes moved to a tiny 64x36 case, for speed.

## Observation, after running

- 2026-12-29, Claude agent, host `vm`, Linux x86_64, 4 cores, Python 3.12.3, OpenCV 5.1.0 (its own FFmpeg libraries), FFmpeg 6.1.1. Result: **partial**; checks 6, 7 and 10 are KNOWN FAIL.
- **Frames are right.** All cases are 1920x1080, 30 fps, FFV1, 42 or 44 frames, equal to the rebuilt frames pixel for pixel, with both decoders. Every one measures as named, for the named reason: failing cases give 7 transitions over 25.2% to 26.6% of the window, passing cases 6 transitions, or 13.3% to 24.8% of the window, or 7 loose transitions of which at least one is too weak.
- **Labels are not (checks 6 and 7).** In 13 cases of the `trace24` and `wcagc` sets the CSV and the JSON give different verdicts. Of those run here, the JSON is wrong for `f001c006s` (6 transitions, called `fail`), and the CSV is wrong for the sync pair `05m90f033_05n10f033` and `05m70f007_05n30ff007`, whose two verdicts are swapped. `a004f021` in `wcagc_30fps_area03` has the JSON verdict `"s"`. The file name was right in every case run. By eye, the JSON of the broadcast red and scene-change sets also says `pass` for cases that the CSV calls `FAIL`; which standard is meant there is not judged here.
- **23 of 442 pattern files do not measure as named (check 10).** The 18 files `l031`-`l039` and `y031`-`y039` ramp in two steps of just under 0.1, about 0.2 in all. Added up they are 7 or more transitions; judged one frame step at a time all luminance files measure as named. So these names assume a step-by-step reading, and a checker that accumulates will report a failure. Eight cases use them (`labels.cases_using_l03x_or_y03x`). The other five are red (`d015`, `dr011`, `dr015`, `s013`, `s014`): the weakened transition is an eighth one, so seven full ones remain. No case uses those.
- **Codecs.** FFV1, HuffYUV and `libx264rgb -qp 0` are exact. I420, MJPG, mp4v and `libx264 -crf 18` 4:2:0 are not. The verdict of the three whole cases survived. Over all patterns it did not: I420 and mp4v change 85 of 442 (32 fail to pass, 53 pass to fail), MJPG 42, x264 75 (`output/measured.json`; counts belong to these builds). Block averages of flat colour only, so real clips with edges may differ.
- **Wrong input (check 9):** with one flash removed, `f001f034` measures `pass (count)`; with the passing-area PNG, `f002f038` measures `pass (area)`.
- **Silent failures.** The exit code was 0 in every probe. No file at all: unknown codec and HuffYUV in `.mp4` (nothing printed with `--silent`; without it, a hand run of the unknown codec showed an OpenCV warning and then `Video saved to ...` for a file that is not there), area PNGs of different sizes, a missing case file, another working directory (a one-line message). A wrong clip: a second CSV that is too short makes its area drop to the background colour, which is an extra transition; `--precedence=config` is ignored. `make_videos.py` without the trailing slash makes nothing.
- **IRIS 1.1.2 is not a match for these cases.** With `--all` it differs from the name on 6 of 19 cases, all of them failing cases that it passes (of 7): every luminance failure, whole-screen `f001f005` included, and the small-area red one. It takes area against the whole frame, and its source averages the luminance change over the whole frame, so a change of about 0.1 over 25% of the frame counts as about 0.03. It flags the whole-screen red case. This says nothing about C++ IRIS.
- By a one-off count, not a check here: in cases with `events`, `firstFrame` is the seventh transition counted from the first CSV row, so add the 10 padding frames to find it in the clip.
- **Time:** 3 min 10 s for `./run.sh` and 12 min for `--all`, with other jobs keeping the 4 cores at a load of 12 to 25; about 145 s of CPU time for `./run.sh`. Not measured on an idle machine. The facts were the same in every run.
- **Seen:** `output/sheet.png` shows, for each case, two still states cropped to the flashing area: crosses, bars, scattered squares, spirals and screen corners, in close greys, or red against teal or purple. Shapes are crisp, with the case name and measured values below.
- **Licences:** pse-test-media BSD-3-Clause; NumPy and SciPy BSD-3-Clause with other permissive parts; Pillow MIT-CMU; iris-pse-detection MIT. opencv-python is Apache-2.0 but its wheel bundles FFmpeg (LGPL-2.1-or-later) and Qt 5 (LGPL).
- **Does not establish:** see "Not covered". Re-check when the commit, OpenCV or FFmpeg changes.
