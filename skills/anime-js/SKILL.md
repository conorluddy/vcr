---
name: anime-js
description: Author seekable Anime.js v4 timelines (transform tweens, SVG line drawing, stagger) for browser-rendered VCR scenes and capture them deterministically frame by frame. Use once Anime.js has been chosen for light DOM or SVG motion; for nested timelines with labels or no dependency, use web-animations-api instead.
---

# Anime.js

A small v4 timeline driven by the harness: built with autoplay off, seeked in milliseconds, never left to run on its own clock. Evidence: 4.5.0 on macOS arm64 with Chromium 156.0.8078.4 (`examples/anime-capture`, 2026-11-05; `examples/anime-diagram-build`, 2026-11-20). Other platforms and versions are untested. Everything below beyond that fixture is marked untested.

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Proven: CSS transform tweens, SVG line drawing with `svg.createDrawable` (technique `line-draw`, fixture `anime-capture`), staggered opacity and translate, all on one timeline, captured with alpha; and a hand-placed diagram built piece by piece (see Diagram build).
- Untested here: springs, morphing (`svg.morphTo`), motion paths, `animate()` outside a timeline, text splitting. Check them with a fixture before relying on them.
- Nested timelines with labels: use `web-animations-api`. No catalogued tool splits text into word or glyph elements; split it yourself before animating.
- v4 only. v3 snippets (`anime({...})`, `anime.timeline`) do not run on v4.

## Capability map
- Core: `animate()` for standalone targets; `createTimeline()` plus timeline controls (`add`, `seek`, `refresh`) for orchestration; utilities include `stagger`, `utils`, and `easings` ([v4 docs](https://animejs.com/documentation/)).
- SVG helpers: `svg.createDrawable()` for stroke drawing and `svg.morphTo()` for shape morphing. Also documented: springs, WAAPI integration, text splitting, and observers.
- VCR evidence covers only a paused `createTimeline()` with transform tweening, `svg.createDrawable()`, and staggered CSS properties, with alpha and shuffled-order capture. Standalone `animate()`, morphing, springs, WAAPI, text splitting, and observers remain untested here.

## Install and doctor
```text
pnpm add animejs@4.5.0
pnpm list animejs --depth 0
```
Load the UMD bundle in a plain scene: `node_modules/animejs/dist/bundles/anime.umd.min.js` defines a global `anime`. ESM is in `dist/modules`.

## Smoke test
```text
vcr setup capture --yes      # once per machine
vcr capture examples/anime-capture/scene.html --width 1280 --height 720 --fps 30 --verify
# expect: 90 frames; this recorded run measured 19.5 capture fps (host and load dependent); shuffled matches sequential: true
```
In the VCR repository, `examples/anime-capture/run.sh` also asserts frame 45 alpha against `expected/summary.json` and prints `anime-capture: OK`.

```text
examples/anime-diagram-build/run.sh
# expect: anime-diagram-build: OK (<fps> fps)   # fps varies with host; 150 frames, shuffled order equals sequential, probe matches expected/
```

## Scene contract
```js
const { createTimeline, stagger, svg } = anime;
const tl = createTimeline({ autoplay: false });
tl.add("#square", { rotate: 360, scale: 0.6, duration: 3000, ease: "inOut(2)" }, 0)
  .add(svg.createDrawable("#line"), { draw: ["0 0", "0 1"], duration: 2000, ease: "linear" }, 0)
  .add(".dot", { opacity: [0, 1], translateY: [-80, 0], duration: 600, delay: stagger(150), ease: "out(3)" }, 1000);
window.__scene = { duration: tl.duration / 1000, seek: (t) => { tl.seek(t * 1000); } };
```
- Anime.js times are milliseconds and the harness speaks seconds: convert in both directions. `tl.duration` is a property, not a method.
- `seek` must return nothing to the harness; keep the braces.
- No `loop: true`, `Date.now()` or unseeded randomness; everything is a function of `t`.

## Diagram build
Technique: `diagram-build` (`vcr techniques info diagram-build`), hand-placed route; `examples/anime-diagram-build` is the fixture. One paused timeline: each connector draws with `svg.createDrawable` before its node fades in, the previous accent recedes, then an accent lights nodes in turn and holds on the last.
- Everything that starts hidden also starts hidden in CSS (`opacity: 0`, connectors at `draw "0 0"`): a tween's from-value applies only once a seek reaches it.
- One keyframed tween per element property. Four separate tweens on one accent left node 4 at 0.1389 instead of 0 after seeking back from the hold; one keyframed tween fixed it.
- The fixture's probe checks that at most one accent is above 0.5 per frame, a measured companion to the single-lead-mover idea in `MOTION-CHOR-003` (`vcr rules info MOTION-CHOR-003`); the rule's own threshold was not measured and it is advisory.
- Untested: the graphviz and d3 layout routes for this technique, easings other than linear in this fixture, other platforms.

## Opacity and compositor layers
Give every element whose opacity is animated `will-change: transform, opacity` in CSS. Without it, Chromium promoted the staggered dots to compositor layers depending on seek history, which changed a neighbour's edge anti-aliasing by 2 px in frames 62 to 89 depending on frame order. The DOM values were identical; only the pixels differed. This comes from the renderer, so it probably applies to other libraries too, but that has not been tested.

## Troubleshooting
- `--verify` reports a shuffled mismatch: see [Determinism pitfalls](../start/references/determinism.md).
- Shuffled order differs but DOM values match: compositor layering; see the section above. Bisect by removing one tween at a time and rerunning with `--verify`.
- Frames before a later tween differ by order: its from-value applies only once a seek reaches it. Put the starting state in CSS too (`opacity: 0` for an `opacity: [0, 1]` entrance).
- A value is stale after seeking backwards: the property is driven by several separate tweens. Use one keyframed tween for it across the timeline.
- `anime is not defined`: the scene loaded the ESM build with a classic script tag; use the UMD bundle.
- Scene ends early or late: a seconds value went in as milliseconds, or the other way round.

## Official docs
- Documentation (v4): https://animejs.com/documentation
- Timeline: https://animejs.com/documentation/timeline
- SVG utilities: https://animejs.com/documentation/svg
- Releases: https://github.com/juliangarnier/anime/releases
