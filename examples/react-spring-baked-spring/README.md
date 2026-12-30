# react-spring: a real spring baked offline and seeked from t

Status: planned 2026-12-30; not run. This is the second react-spring fixture. The first, [`react-spring-capture`](../react-spring-capture/README.md), passes its checks but sets every value in closed form with `SpringValue.set`, so the spring solver never runs; the record is `partial` for that reason.

## Intent and scope

- Tool ID and version/build: `react-spring` (`@react-spring/web` 10.1.2, exact pin), rendered by the Chromium that `@vcr/capture` launches (Playwright 1.64.1).
- VCR job and exact claim being tested: the card lists "sampling spring curves offline to bake into keyframes" and says frame-exact seeking "needs the frameLoop override or offline sampling, which is unproven here". The claim: a real `SpringValue` can be started and stepped to rest by hand before capture, with react-spring's clock and frame scheduler replaced; its positions, baked per millisecond, follow the closed-form damped-spring solution; a second bake is identical; and a scene that looks the table up from `t` captures the same frames in shuffled order as in sequence.
- How the bake must step, read from the 10.1.2 source before any run (`@react-spring/rafz` `update`, `@react-spring/core` `SpringValue.advance`):
  - The first update after a spring starts advances by a fixed 16.667 ms, whatever the clock says.
  - The solver integrates in 1 ms steps and takes `Math.ceil(dt)` of them. So the first update is 17 ms of physics, and an update released 1 ms later is exactly 1 ms.
  - A bake that releases one update per 60 Hz frame therefore simulates 17 ms per 16.667 ms. Iterating the solver's own recurrence by hand predicts that would drift up to 0.023 of the travel from the true curve, against 0.0057 for 1 ms updates. This fixture uses 1 ms updates; the 60 Hz drift is a prediction, not tested here.
- Explicit exclusions: springs started during capture; `useSpring`, `useTransition` and `useTrail` hooks and React rendering (the first fixture covers `animated.div` under React); interruption and velocity carry-over; `frameLoop: "demand"` with `raf.advance()`; other configs, including critically damped and overdamped; other versions; other browsers.
- Licence: MIT (`@react-spring/web` `package.json`), as on the record. No assets.
- Environment: macOS arm64 (Darwin 25.6.0), Apple M3 MacBook Pro; ImageMagick 7.1.2-36 and Python 3.12.2 for measurement.
- Input: `bake.ts`, `scene.ts`, `scene.html`. One 120×120 `#ff5e3a` box at left 200 px, top 300 px, translated by 600 px × the spring's position. Spring from 0 to 1, tension 180, friction 12, mass 1 (damping ratio 0.447, so it overshoots). 3 s at 30 fps, 90 frames, 1280×720, transparent background.
- Dependencies, installation plan, permissions, network and expected side effects: the same pins as the first fixture, already in the workspace; one importer entry in `pnpm-lock.yaml`. No network at run time. Writes stay in ignored `output/`.

## Plan, before running

- Commands: `./run.sh --record`, then `./run.sh`. `capture.ts` bundles with esbuild, captures with `verifyDeterminism: true`, then reopens the page and writes the baked table to `output/bake.json`. `run.sh` compares the table with the closed-form solution `x(t) = 1 − e^(−ζωt)(cos ω_d t + (ζω/ω_d) sin ω_d t)` in Python and reads the box's left edge from the frames' alpha.
- Predeclared checks (fixed before any run; each a named boolean in `summary.json`):
  - `frames_90_at_1280x720`, `shuffled_matches_sequential`, `no_page_errors`.
  - `bake_has_3001_samples_starting_at_0`.
  - `second_bake_identical`: a second, fresh `SpringValue` baked the same way gives the same 3,001 numbers.
  - `bake_within_0_01_of_analytic_spring`: every sample from 17 ms to 3,000 ms is within 0.01 of the closed-form value. (Milliseconds 1 to 16 are interpolated, not simulated.)
  - `overshoot_peak_within_0_01_and_10ms_of_analytic`: the largest sample is within 0.01 of 1.2079 and within 10 ms of 261.8 ms.
  - `spring_idle_before_3s_and_rests_at_1`: react-spring reports the spring idle before 3,000 ms and the last sample is exactly 1.
  - `box_starts_at_200px`: frame 0 has the box at x = 200, 120 px wide.
  - `box_follows_table_within_6px_at_frames_3_8_15`: the box's left edge is within 6 px (1% of travel) of 200 + 600 × the table value at t = 0.1, 0.2667 and 0.5 s.
  - `box_overshoots_past_800px_at_frame_8`.
  - `box_rests_at_800px`: frame 89 has the box at exactly x = 800.
- Expected artifacts: `output/frames/`, `output/report.json`, `output/bake.json`, `output/summary.json`, `output/contact.png` (frames 0, 3, 8, 15, 30, 89 on mid-grey); `expected/summary.json` after `--record`.
- Expected failure modes and stop conditions: the spring starting asynchronously so that no frame is scheduled (the bake throws); the first-update rule differing from the source reading (the table would be offset and the analytic check would fail); the spring not reaching rest in 3 s. A false check is kept as `KNOWN FAIL` and the result is partial. The scene and thresholds are not changed after a run; a harness or measurement error may be corrected and is then stated.
- Reproduction instructions: as above; inspect `output/contact.png`.

## Observation, after running

Not run yet.
