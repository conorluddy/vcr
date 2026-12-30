# react-spring: a real spring baked offline and seeked from t

Status: pass, 2026-12-30, after a defect in this fixture's own bake was corrected (see the observation). Twelve of twelve checks hold and three captures reproduce `expected/summary.json`. This is the second react-spring fixture. The first, [`react-spring-capture`](../react-spring-capture/README.md), passes its checks but sets every value in closed form with `SpringValue.set`, so the spring solver never runs; the record is `partial` for that reason.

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

Executed 2026-12-30 on `MAC-218F58.station` (Apple M3 MacBook Pro, macOS arm64, Darwin 25.6.0; the machine earlier entries call `Conors-MacBook-Pro-2.local`). `@react-spring/web` 10.1.2; Playwright 1.64.1 with Chromium 156.0.8078.4; esbuild 0.25.12; ImageMagick 7.1.2-36; Python 3.12.2; Node v22.19.0. The plan above was committed (`ef6e5dfc`) before the scene was run. One edit preceded the first run and is not a correction to the plan: `scene.ts` imports `./bake.js` instead of `./bake`, which strict `pnpm typecheck` requires.

### First run: 11 of 12

Everything about the spring held, and matched the source reading: maximum error against the closed-form spring 0.00565 (predicted 0.0057); peak 1.20666 at 261 ms against 1.20788 at 261.8 ms; idle at 933 ms; box at x = 530, 923, 775 and 800 at frames 3, 8, 15 and 89, each within 0.61 px of the table; shuffled capture equal to sequential.

`second_bake_identical` was false. Three bakes in Node (a temporary script, not kept) showed why: the second table equals the first shifted by exactly 16 ms (maximum difference 0 at a 16 ms shift, 0.0077 at 15 or 17). In rafz 10.1.2 the timestamp resets only in `stop()`, and `stop()` runs one update *after* the last spring goes idle. `bake.ts` stopped releasing frames the moment the spring was idle, so the loop stayed warm, and the next spring's first update advanced by the clock (1 ms) instead of the fixed 16.667 ms. The plan's rule "the first update is always 16.667 ms" was too broad: it is true only when the loop has stopped.

### Correction

`bake.ts` now releases the leftover frames after each bake (`drainFrameLoop`), so the loop stops and every bake starts cold. This fixes the bake, not a threshold: the check that failed is unchanged, and no other check or number moved. The first run's summary and the corrected run's are identical apart from that one boolean.

### Run that counts

`./run.sh --record`, then `./run.sh` twice: each printed `react-spring-baked-spring: OK` at about 20 frames per second, with no `KNOWN FAIL`. All twelve checks hold, with the numbers above.

Inspection: `output/contact.png`, frames 0, 3, 8, 15, 30 and 89 on mid-grey. The box starts at the left, is past its resting place at frame 8, short of it at frame 15, and at rest by frame 30. Its size and colour do not change; nothing is clipped.

Result: **pass**, with the correction above stated.

What this establishes: with `@react-spring/web` 10.1.2 in Chromium 156 on macOS arm64, a `SpringValue` can be run to rest before capture by releasing one update per millisecond; its positions follow the closed-form damped spring within 0.006 of the travel; a repeat bake is identical once the frame loop is drained; and a scene that looks the table up from `t` is independent of seek order.

What it does not establish: springs running during capture; the React hooks; interruption or velocity carry-over; other configs; the predicted 0.023 drift of a 60 Hz bake (computed from the solver's recurrence, never run); other versions, whose frame loop may differ.

Reviewer, follow-up and revisit triggers: re-run on any react-spring upgrade, because both rules the bake depends on are read from source, not documentation.
