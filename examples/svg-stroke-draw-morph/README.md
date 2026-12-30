# Inline SVG stroke-draw and path morph, seeked per frame

Status: planned 2026-12-30; not run.

## Intent and scope

- Tool ID and version/build: `svg` (the platform format; no version), rendered by the Chromium that `@vcr/capture` launches through Playwright. The exact Chromium version is recorded in the observation.
- VCR job and exact claim being tested: the `svg` card says to use SVG for "stroke-draw reveals and shape morphs over a transparent background", and its guide gives the stroke-draw recipe (`stroke-dasharray` and `stroke-dashoffset` from `path.getTotalLength()`). Neither has evidence: `native-svg` is a static rasterisation and `svg-paper-collage` animates groups and a filter. The claim here: with no animation library, an inline SVG path can be revealed by `stroke-dashoffset` and a second path's `d` can be morphed by interpolating control points, both as pure functions of `t`; captured frames have alpha, the drawn length and the shape's area match geometry computed outside the browser, and frames captured in shuffled order equal frames captured in sequence.
- Explicit exclusions: Anime.js or Web Animations API timelines (see `anime-capture`, whose line draw uses Anime.js); SMIL; CSS `d: path()` transitions; morphs between paths with different command structures; round or square line caps; text; filters; other browsers; resvg (it renders no script).
- Tool documentation: [SVG 2 paths](https://www.w3.org/TR/SVG2/paths.html) and [`getTotalLength`](https://developer.mozilla.org/en-US/docs/Web/API/SVGGeometryElement/getTotalLength), not re-read for this plan. No third-party assets or licences: the scene is two paths written here.
- Environment: macOS arm64 (Darwin 25.6.0), Apple M3 MacBook Pro, the repository's `@vcr/capture` and Playwright Chromium; ImageMagick 7.1.2-36 and Python 3.12.2 for measurement only.
- Input: `scene.html`. A 1280×720 `viewBox`, so one user unit is one pixel. A `#ff5e3a` cubic from (720,560) to (1160,560), stroke width 16, butt caps, drawn linearly from 0 to 2 s. A `#2a6bff` filled path that is a 200×200 square until 0.5 s, then interpolates linearly to a radius-100 circle (four cubic arcs) by 2.5 s. Duration 3 s at 30 fps, 90 frames.
- Dependencies, installation plan, permissions, network and expected side effects: none new. The example joins the pnpm workspace like the other browser fixtures, which adds an entry to `pnpm-lock.yaml`. No network at run time. Writes stay in ignored `output/`.
- Selected workspace, generated output and cleanup paths: this directory; delete `output/`.

## Plan, before running

- Exact commands: `./run.sh --record`, then `./run.sh`. `run.sh` captures with `captureFrames` (`verifyDeterminism: true`), reads covered area as mean alpha times pixel count in two crops (line `480x440+700+140`, morph `240x240+200+240`), and compares with the cubic's length (numerical integration in Python, 20,000 steps), the square's area (40,000) and the circle's (π·100²).
- Predeclared checks (fixed before any capture of this scene; each is a named boolean in `summary.json`):
  - `frames_90_at_1280x720`
  - `shuffled_matches_sequential`
  - `frame_45_alpha_spans_0_to_1`: whole-frame alpha minimum 0 and maximum 1.
  - `line_absent_at_frame_0`: line crop coverage is exactly 0.
  - `line_coverage_strictly_increases_to_frame_60`: frames 0 < 15 < 30 < 45 < 60.
  - `line_full_coverage_within_1pct_of_length_times_width`: frame 60 coverage within 1% of length × 16.
  - `line_half_drawn_at_frame_30_within_3pct`: frame 30 coverage within 3% of half of frame 60's.
  - `line_unchanged_after_draw_ends`: frame 60 coverage equals frame 89's.
  - `morph_is_square_until_frame_15_within_half_pct`: frame 0 coverage within 0.5% of 40,000 and equal to frame 15's.
  - `morph_is_circle_from_frame_75_within_1pct`: frame 75 coverage within 1% of 31,415.9 and equal to frame 89's.
  - `morph_mid_area_between_circle_and_square`: frame 45 coverage strictly between the two.
  - `last_two_frames_identical`: frames 88 and 89 hash the same.
- Expected artifacts: `output/frames/`, `output/report.json`, `output/summary.json`, `output/contact.png` (frames 0, 15, 30, 45, 60, 89 on mid-grey); `expected/summary.json` after `--record`.
- Intended consumer and handoff settings: PNG frames with alpha for `ffmpeg` assembly; not assembled here.
- Expected failure modes and stop conditions: shuffled order differing from sequential; a dash artefact at frame 0; coverage off because of antialiasing or a different `getTotalLength()`. A false check is kept as `KNOWN FAIL` and the result is partial. The scene and thresholds are not changed after a capture; a harness or measurement error may be corrected and is then stated.
- Reproduction instructions: as above; inspect `output/contact.png`.

## Observation, after running

Not run yet.
