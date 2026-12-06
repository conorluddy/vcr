# Generative systems reference

This is the generative and procedural systems knowledge base (`GEN-*`), researched on 2026-11-29. It covers rule-based image and motion making in code:
- seeded randomness and determinism under `seek(t)`;
- distributions, noise, fBM, domain warping and curl noise;
- flow fields, reaction-diffusion, particles, agents and simulation;
- pattern, tiling and packing;
- directing a system: parameter arcs, seed curation and focal hierarchy;
- loops, delivery survival and render cost.

It is reference material, not an implemented check. There is no `rules.json`, skill or reviewer agent yet. It is about 11k tokens, so read one section (`vcr refs section generative-systems <§>`) or one rule (`vcr rules info GEN-…`). Its IDs are already named.

| Task | Read |
| --- | --- |
| System against output, order and disorder, parameter spaces | §1 |
| PRNG choice, pure functions of `(seed, t)`, distributions, quasi-random sampling | §2 |
| Noise: value, gradient, simplex, fBM, domain warping, curl, looping noise | §3 |
| Flow fields, streamlines, SDFs, reaction-diffusion, cellular automata, Voronoi | §4 |
| Particles, agents, density and trails | §5 |
| Making simulation seekable: fixed timestep, checkpoints, bakes | §6 |
| Pattern, tiling, packing and photosensitive patterns | §7 |
| Directing a system: brief to parameters, seed curation, arcs, audio sync | §8 |
| Perfect loops and boil | §9 |
| Delivery survival: chroma, bitrate, banding, shimmer, flashing | §10 |
| Render cost and preview parity | §11 |
| The generic generative look and countermeasures | §12 |
| Measure | §13, §15 |
| Critique vocabulary mapped to parameters | §14 |
| VCR rendering notes; medium-specific guidance | §16–17 |
| Critique or create | §18–19, §21 |
| Check a claim | §22 (caveats), §23 (verification ledger) |

## Open decisions before building `rules.json`, checks or a skill

1. **Settled: rule owners** ([shared conventions](../README.md)).
   - Flashing and stripes: `GEN-FLASH-RATE`, `GEN-FLASH-AREA`, `GEN-RED-FLASH` and `GEN-PATTERN-STRIPES` are dropped in favour of `A11Y-FLASH-*` and `A11Y-PATTERN-STRIPES`. §7, §8 and §10 stay as the generative causes (beat-synced flashes, hatching, truchet grids).
   - Determinism: `GEN-DETERMINISM-HASH` is dropped in favour of the shared determinism check (`vcr capture --verify`). `GEN-NO-WALLCLOCK`, `GEN-SEEDED-PRNG`, `GEN-PURE-TIME`, `GEN-FIXED-STEP` and `GEN-FLOAT-ENV` stay as authoring rules. `GEN-NO-WALLCLOCK` and `FX-NO-WALLCLOCK` say the same thing and should merge when either pillar gets `rules.json`.
   - Loop seams: `GEN-LOOP-SEAM` is dropped in favour of `MOTION-RHY-004`, with `DELIVERY-LOOP-SEAM` for the encoded loop point and `A11Y-FLASH-LOOP-SEAM` for flashing across the wrap.
   - Banding and chroma: `GEN-BANDING-DITHER` and `GEN-CHROMA-DETAIL` are dropped in favour of `DELIVERY-BANDING` and `DELIVERY-RED-CHROMA`. Dither and luma-carried detail stay here as the levers.
   - Shimmer: `GEN-THIN-LINE-WIDTH` is dropped in favour of `MOTION-FPS-003`.
2. **Open: boil against grain.** `GEN-TEMPORAL-BOIL` measures per-frame flicker from any source; grain and texture boil belong to `FX-*`. Decide whether the boil index is one shared measure with per-pillar waivers, or two rules.
3. **Open: sameness.** `GEN-CLICHE-CHECK` and `GEN-SEED-VARIETY` sit beside `MOTION-SIG-*`, art §11 and `BRIEF-SERIES-DISTINCT`. Each pillar owns sameness for its own medium, so these stay, but the pHash measure should be shared with the brief's near-duplicate check rather than computed twice.
4. **Needs scene data.** Particle density, line width, octave caps and preview parity are measured from parameters. §13 proposes `window.__scene.debug`; that belongs in [the scene contract](../../skills/start/references/scene-contract.md), not here, and is not yet in VCR.
5. **Uncalibrated heuristics.** These stay advisory until calibrated: particle density and size, boil index, coverage, focal ratio, SSIM and pHash limits, and the text-calm amplitude. No audience studies on generative aesthetics were found; craft claims are expert taste.
6. **No reviewer yet.** Generative output is reviewed today by `motion-director`, `compositor` and `art-director` for their own concerns.
