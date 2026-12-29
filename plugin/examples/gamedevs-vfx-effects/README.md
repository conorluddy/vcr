# 00GameDevs VFX effects drawn for a requested frame time

## Intent and scope

- Tool: 00GameDevs VFX Library, `package.json` 1.0.0 at commit `c3aaa68745cd712c7aee22b79733e6100cc2407a`. It is not on npm. `run.sh` downloads that commit's tarball into ignored `output/`, checks its sha256 and bundles from there. three 0.187.0 (npm) is the version the library's docs name.
- Claim: a chosen effect drawn in a VCR scene is a pure function of frame time. The project states accurate seeking and repeatable frames.
- Exclusions: a real GPU, `impact-frame` (needs an EffectComposer), `hit()`, `stop()`, `setOptions()`, weapon trails with a moving weapon, the CLI, React Three Fiber.

## Plan, before running

Written before the first run of the library.

1. Five or six effects, with and without `seek()`, including `billowing-airburst` and `electric-magic-arrow-strike` (random start): sequential, shuffled and fresh-page renders of the same times are pixel-identical. Fails if state survives, or anything reads an unseeded random value or the clock.
2. `seek(t)` gives the same pixels as stepping `update(dt)` from zero.
3. The same time reached with different step sizes gives the same pixels.
4. All 107: constructs, no NaN in state, no console or WebGL error, draws something, repeats exactly on a new instance and after `reset()`, frees geometries and textures on `dispose()`.
5. Transparent capture laid over a colour equals the effect drawn over that colour.
6. Stated duration against the time the picture is actually empty; empty at t=0.
7. Wrong input: leave the random seed alone, and the main check must fail.

Expected failures: effects with a clamped step or per-frame smoothing depend on step size; glow effects return an opaque frame.

## Observation

2026-12-29, Linux x86_64, Chromium 159.0.8154.112 with software WebGL, three 0.187.0. Result: **partial**.

```sh
./run.sh            # six-effect scene plus five sampled effects, about a minute
./run.sh --sweep    # the same, then all 106 effects against expected/sweep.json, about five minutes
```

The source has no network call, timer or clock. `Math.random` is read in two places, the start seeds of the two effects above.

| Check | Observed |
| --- | --- |
| 1. Scene: shuffled, fresh browser | identical; 12 distinct frames; 3 of 3 fresh browsers match |
| 7. Wrong input: no seed; one instance reset and replayed | both break the match, as they must |
| 4. New instance, all 106, at 0.304, 1.104 and 2.004 s | 0 differ. No NaN, WebGL error or console error |
| 4. Kept instance, drawn along the way (KNOWN FAIL) | 9 differ, from 1 pixel to 1263 of 14400 |
| 4. `dispose()` | `black-hole`, `dimensional-rend` and `spatial-smear` each keep one texture per instance |
| 2. `seek(t)` against stepping (KNOWN FAIL) | 33 of 34 equal; `plasma-dart` differs in 2 pixels by 3 levels |
| 3. One update against 1/60 steps | 3 differ: `interactive-ground-fog` (it cuts long steps to 0.067 s), `anime-flame-shield`, `plasma-dart` |
| 3. Exactly 2 s, 120 steps against one update | 5 more differ, from rounding |
| 5. Laid over grey (KNOWN FAIL) | 10 always opaque; 34 more wrong by over 3 levels in over 1% of the frame |
| 6. Ends | 41 never finish alone; none of the rest strays from a stated duration; `impact-frame-2` is still visible after `finished`; 80 are empty at t=0 |

Why a kept instance drifts: three.js works out an instanced mesh's bounding sphere at its first draw, keeps it and sorts transparent objects by it. Clearing the stored spheres before each draw cured five of the six effects then known to drift. `colorful-big-explosion` instead sorts its smoke during the draw, so its first draw shows older data than its second.

Seen on the contact sheet (0.4, 1.2 and 2.0 s, then 2.0 s from the reused instance): a red and black airburst that turns to dark smoke and is gone by 2 s, a gold arrow, a rain of blue and orange arrows, a blue tornado, a small grey smoke puff, and a fireball whose tile is solid black where the others show the page colour. In the last row the arrows overlap in a different order.

Changed after the first run:
- Probe times moved off exact 1/60 multiples. At exactly 2 s, rounding picks a neighbouring drawing in some effects; that became its own check.
- The scene went from 960x360 at 10 fps to 720x270 at 5 fps, and two slow effects were swapped out, to keep the run near a minute.
- Added: a second live instance, which changes `dark-gravity-sphere` (its instances share state); replay by `variationSeed`, which works for both random effects; `size: 6`, which draws exactly as `size: 2`.

Limits: `stellar-explosion` draws nothing in this camera's view in its first 2 s, so its results say nothing. Only the main check was shown to fail on wrong input; the NaN and WebGL-error counts were not. Pixel counts come from software WebGL, and a GPU may differ. Other tone mapping was not run. Licence: MIT, read from `LICENSE`; website, brand and images are excluded by `NOTICE.md`.
