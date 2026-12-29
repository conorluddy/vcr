# seizurecheck: does each named guideline get the right verdict?

> **Flashing content.** The clips this example makes flash by design and can be dangerous to people with photosensitive epilepsy. They stay in ignored `output/`. Do not play them, preview them, put them in a page or a review, or commit them. Look only at `output/sheet.png`, which shows separated stills. The tool's own HTML reports hold stills of flashes; this example writes none.

**A pass is no medical guarantee.** It means that the file stays inside a guideline's limits as this tool reads them. It does not make a video safe for everyone, and it is no broadcaster's certificate.

## Intent and scope

- **Tool:** seizurecheck 0.4.0, Linux x86_64 static binary from the project's GitHub release, archive sha256 in `run.sh`. Apache-2.0; the binary holds FFmpeg 9.0.3 (LGPL-2.1-or-later), dav1d, zlib and musl.
- **Why not 0.7.1:** VCR takes releases at least 7 days old. By the commit each tag points to, 0.4.0 is of 2026-12-21, 0.5.0 of 2026-12-24 and 0.7.1 of 2026-12-26; today is 2026-12-29.
- **Claim:** a finished video gets a pass or fail per named guideline, with the time and measured value of the failure, and the exit code works as a delivery gate.
- **Guidelines judged:** WCAG 2.3.1 first; ITU-R BT.1702-3, Ofcom Annex 1, ISO 9241-391 and the Trace 2024 proposal as far as their published numbers decide a clip. NHK/JBA is recorded, not judged: its relaxed tier needs more than these clips test.
- **Not covered:** interlaced video, HLG, real footage, 4K, the fine-pattern exception, curved or moving patterns, extended-flashing warnings, macOS, and whether any broadcaster accepts the result.

## Plan, before running

Written on 2026-12-29 after reading the project's documentation for 0.4.0 and before checking any clip. The planned verdict of every clip is in `clips.py` (`fails=`) and is not changed afterwards.

Definitions, **typed from memory** and implemented in `meter.py`: WCAG relative luminance on linear sRGB; a transition is a change of 0.1 or more between a low and a high, the darker below 0.80; red is linear `R/(R+G+B) >= 0.8` on one side only with a CIE 1976 u'v' distance above 0.2; a pixel is over the limit with 7 or more alternating transitions in one second (half open: exactly 1.000 s apart is outside); WCAG fails when such pixels fill more than 25% of a 341x256 window on a 1920x1080 screen. For the others: more than 25% of the frame (BT.1702, Ofcom, ISO), 25% or more of 416x416 (Trace); 20 cd/m2 with peak white 200 is the same 0.1. Stationary stripes over more than 40% of the frame fail with more than 5 pairs (BT.1702, Ofcom) or more than 8 (ISO). BT.1886 (power 2.4) for SDR video, the PQ curve for HDR, Michelson contrast above 1/17 when the darker state is at 160 cd/m2 or more. Ofcom's SDR table gives 0.1 cd/m2 at 0 mV and 20.1 at 234 mV; the curve between comes from the project's documentation.

Checks:

1. **Meter against plan:** `meter.py`, on frames decoded by the system FFmpeg, gives the planned WCAG verdict for every RGB clip. Knows nothing of the tool.
2. **WCAG:** the tool's WCAG verdict is the planned one for every formula clip: 3 against 4 flashes a second (24 and 60 fps), 6 against 7 transitions, step just under and over 0.1, darker state just below and above 0.80, red share and red distance just under and over, area just under, at and over a quarter of the window, in one piece, in two pieces inside a window and in two far apart.
3. **Other guidelines:** BT.1702-3, Ofcom, ISO and Trace verdicts are the planned ones on the same clips, including those where they must differ from WCAG.
4. **Measured value:** for every WCAG failure of an RGB formula clip, the start time and the flashing pixels in the window equal the meter's, and the count is 7.
5. **Exit code:** 0 when all chosen rule sets pass, 1 when one fails, 2 for a single frame, a cut file, a text file and a missing file; a `set -e` style gate lets only passes through.
6. **JSON:** every report validates against the schema in the tag, and its verdicts agree with the exit code.
7. **Benchmark cases:** the six pse-test-media cases that IRIS 1.1.2 passed wrongly fail under their own guideline, and four passing partners pass; the WCAG verdict on all ten equals the meter's. Clips are rebuilt here from the project's PNG and CSV files.
8. **Screen size:** `--shown-at` moves the area limit as the arithmetic says: the over-area patch passes at 960x540, the under-area patch fails at 2560x1440.
9. **Colour description:** SDR video codes just under and over each curve's limit, the range tag, and PQ steps of 19, 21, 200 to 220 and 200 to 230 cd/m2 get the computed verdicts.
10. **Same picture, delivered:** an H.264 MP4 (BT.709, 4:2:0, crf 18) of sRGB frames gets the WCAG verdict of those frames, for one pair just over 0.1 and one just under. From the documentation (video is read with BT.1886, RGB with sRGB) I expect this to fail; it stays a check because the MP4 is what a gate reads.
11. **Time, not frame numbers:** two variable-rate clips with the same frames get different verdicts because of their timestamps.
12. **Short and looped:** 9 alternating frames fail; 5 pass as a video and fail as a looping GIF.
13. **Stripes:** WCAG and Trace pass a full frame of stripes, BT.1702, Ofcom and ISO fail it; 7 pairs split ISO from the others; under 40% passes.
14. **Threads:** 1 and 4 threads give the same report.
15. **Wrong input:** the failing 7-transition clip with one transition removed no longer fails, and the harness reports a mismatch when that clip is put in its place.

Recorded, not checks: 7 transitions in exactly 1.000 s (WCAG's wording does not settle it); dark red against black; a flashing patch that moves; scrolling credits; blinking caption; flashing alpha; PQ video with its tags removed; NHK/JBA; time and memory for 1080p.

Failure rule: a failed check stays, `run.sh` prints `KNOWN FAIL`, and the result is partial.

Changed after the first runs on 2026-12-29:

- `--memory-mb 4000` was added to every run. The very first run gave exit 2 for a 480x270 clip: see "Memory check" below.
- Check 4 compares pixels and failed for clips below 1920 wide: the 10 degree window is 85.25 pixels wide at 480, and the tool takes 86x64 where the meter takes 85x64. It stays as planned, as a KNOWN FAIL. **Check 16 was added:** same start, same count, same share of the window.
- Bursts lost some still padding (10 and 10 frames became 4 and 3) and the clips run three at a time, for speed. No verdict changed.
- The first moving patch wrapped round the frame, so its pixels saw it twice, and both the tool and the meter failed it. It now crosses once.
- The alpha probe got a black twin, and the 1080p timing moved to `./run.sh --time`.

## Observation, after running

- 2026-12-29, Claude agent, host `vm`, Linux x86_64, 4 cores, Python 3.12, FFmpeg 6.1.1. Result: **partial**, 13 of 16 checks pass.
- **WCAG 2.3.1 is right on all 28 formula clips and all 10 benchmark cases,** on both sides of every limit, and so is every start time and share of the window. All six cases that IRIS 1.1.2 passed wrongly fail here under their own guideline. IRIS was not run again; its verdicts are in `examples/pse-test-media-verdicts`.
- **Check 3, KNOWN FAIL, and the plan was wrong, not the tool.** `darker state 0.807` fails under the Trace proposal. That proposal, unlike WCAG, also counts bright flashes from a Michelson contrast of 1/17, and this pair has 0.066. I had planned a pass. Every other verdict for ISO, BT.1702-3, Ofcom and Trace is as planned.
- **Check 10, KNOWN FAIL: the delivery file can get another verdict than its frames.** Grey 0 and 90 (step 0.1022) fails as RGB frames and **passes** as an ordinary BT.709 H.264. Grey 177 and 194 (step 0.0998) passes as RGB and fails as H.264. Video is read with a power of 2.4 and RGB with sRGB. Tagging the transfer as sRGB (`iec61966-2-1`) gives the first pair its fail back; the second still fails, because rounding to 8-bit narrow range codes 168 and 183 makes the step 0.103.
- **Check 4, KNOWN FAIL:** a rounding difference of one window column, above. At 1920x1080 all pixel counts are equal.
- **The count is capped.** Every failure says 7 transitions with `lower_bound: true`, 30 flashes a second included. It is not a measure of how bad a flash is.
- **Colour tags decide.** The same luma codes 16 and 99 pass WCAG tagged narrow range and fail tagged full range. A PQ step of 21 cd/m2 fails WCAG, and passes it when the tags are gone, without a warning. (It still fails ISO and Ofcom.)
- **Transparency** is put on white. White that switches on and off passes everything; on a dark page it would flash. The JSON names the backdrop, the summary on screen does not.
- **Default rule sets:** six whole-frame changes in a second pass WCAG and fail NHK/JBA (a rule for scene changes), so a run without `--standard` exits 1.
- **Loops:** the same 5 frames pass as a video and fail as a GIF, which is judged as a loop. A video that a page loops is not.
- **Screen:** the patch that fails by default passes with `--shown-at 960x540px` and with `--screen 14in --distance 50cm`; one that passes fails at `--shown-at 2560x1440px`.
- **Motion:** scrolling white credits (2 px a frame) fail WCAG, and the report notes `motion-counts-as-flashing`. The meter fails them too. A patch over 31% of the frame that flashes 5 times a second while it crosses passes everything; the summary says that this is not checked. A blinking caption passes.
- 7 transitions in exactly 1.000 s pass. Dark red against black fails as red.
- **Memory check (first run).** Without `--memory-mb` the tool refused with exit 2: "needs about 0.3 GB of memory ... and 0.2 GB are available". The machine had 13 GB available; its memory control group (cgroup v1) held 10.5 GB of file cache, and the tool takes limit minus usage, cache included. Minutes later the same clip got a verdict. It depends on the machine, so it is not a recorded fact (`exit_without_memory_option` in `output/measured.json`). The source of 0.7.1 reads the same number.
- **Exit codes:** 2 for a single frame, a cut file, a text file, a missing file, too little memory allowed and, by hand, an unknown option. The exit code is lost in a pipe without `pipefail`. The changelog says that from 0.6.0 a run that could not finish exits 3, `--standard` is `--rule-set`, `--memory-mb 4000` is `--memory 4GB`, and four rule-set ids differ; none of that was run.
- **Cost:** 4 s of 1080p30 (`testsrc2`, H.264) took 30.7 s of CPU time and 1,753 MB for all six rule sets, 6.5 s and 470 MB for WCAG alone, on 4 cores shared with other jobs (32 s and 6 s of waiting).
- **Wrong input:** the clip with 6 transitions under the label of the one with 7 is noticed. The pairs just under each limit do the same for the tool.
- **HTML report:** written into the working directory by default; by hand, 122 KB, stills of the failing frames, no animation. This fixture always passes `--no-html`.
- **Time:** 1 min 40 s with other jobs at a load of 11 to 15 (about 150 s of CPU time); not measured on an idle machine. The recorded facts were the same in every run after the last change.
- **Seen:** `output/sheet.png` shows 12 clips as pairs of small stills with a gap: greys, red against teal, small patches, and three stripe cards, each with the rule sets that fail.
- **Licences:** seizurecheck Apache-2.0; `THIRD-PARTY.txt` lists Rust crates under Apache-2.0 (82), MIT (10), WTFPL (2) and Unicode-3.0 (1); FFmpeg LGPL-2.1-or-later linked statically, with patches and build notes in the archive; dav1d BSD-2-Clause; zlib; musl MIT. pse-test-media BSD-3-Clause. NumPy BSD-3-Clause, Pillow MIT-CMU, jsonschema MIT. No network code was found in the source, and FFmpeg is built with `--disable-network`.
- **Does not establish:** see "Not covered". Run again before moving to 0.6.0 or later.
