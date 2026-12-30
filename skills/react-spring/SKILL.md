---
name: react-spring
description: Use React Spring for spring-physics motion. Load when a captured scene needs a real spring curve (bake it offline, then seek the table) or when React UI needs interruptible springs; for timeline choreography use anime-js or web-animations-api.
---

# React Spring

## Use cases and limits

- Reach for it when React UI motion needs spring physics and interruption. For time-seekable browser choreography, use Anime.js or the Web Animations API.
- A spring cannot be seeked: it is stateful and advanced by a frame loop. For capture, run it to rest before the first frame and look its baked positions up from `t` (`examples/react-spring-baked-spring`).
- `examples/react-spring-capture` drives `animated.div` via `SpringValue.set` inside `flushSync`. It proves deterministic rendering of explicit values under React, not spring simulation.
- Untested: springs running during capture, `useTransition` and `useTrail`, interruption and velocity carry-over, critically damped and overdamped configs.
- Supported evidence is macOS arm64, React 19.3.1 and Chromium 156. This repo-only fixture does not establish capture from a standalone VCR workspace.

## Capability map

- **Animated components and hooks** — [getting started](https://www.react-spring.dev/docs/getting-started) and [animated elements](https://www.react-spring.dev/docs/concepts/animated-elements). The fixture uses `useSpring`, `animated.div` and interpolated transforms; other hooks and targets are documented but untested.
- **Spring values and controls** — [SpringValue](https://www.react-spring.dev/docs/advanced/spring-value) documents `set`, `start`, `advance`, pause and related controls. `react-spring-capture` exercises `set` only; `react-spring-baked-spring` starts a `SpringValue` and reads it with `get` and `idle`.
- **Physics configuration** — [spring configs](https://www.react-spring.dev/docs/advanced/config) documents mass, tension, friction and related behavior. One config is checked against the closed-form spring: tension 180, friction 12, mass 1.

## Install and doctor

In a React project install the web target:

```bash
pnpm add @react-spring/web
pnpm list @react-spring/web --depth 0
```

The fixture pins `@react-spring/web` 10.1.2. `vcr doctor` checks the record's package command; it does not certify frame-seeking behavior.

## Smoke test

From `examples/react-spring-capture`, run `./run.sh`. It captures 90 frames at 1280×720, compares shuffled and sequential frame hashes, checks alpha and fails on page errors.

```text
# expect: react-spring-capture: OK (19.89 fps)
```

Throughput varies by machine. The stable checks are 90 frames, distinct images, matching shuffled/sequential hashes and frame-45 alpha range 0–1.

## Baking a spring

Tested in `examples/react-spring-baked-spring` (`bake.ts`), 10.1.2:

```ts
import { Globals, SpringValue } from "@react-spring/web";
let clockMs = 1000;                       // not 0: the loop reads 0 as "no previous frame"
let pendingFrame: (() => void) | undefined;
Globals.assign({ now: () => clockMs, requestAnimationFrame: (frame) => { pendingFrame = frame; return 0; } });

const spring = new SpringValue(0, { config: { tension: 180, friction: 12, mass: 1 } });
void spring.start(1);                     // the frame is scheduled asynchronously: await it (the fixture allows 20 microtasks)
// then, per sample: clockMs += 1; release pendingFrame; read spring.get(); stop when spring.idle
```

Three rules, read from the source and confirmed by the fixture:

- **Step in whole milliseconds.** The solver takes `Math.ceil(dt)` steps of 1 ms. One update per 60 Hz frame simulates 17 ms per 16.667 ms; by the solver's own recurrence that drifts up to 0.023 of the travel (computed, not run).
- **The first update is 17 ms.** After the loop has stopped, the first update advances a fixed 16.667 ms whatever the clock says. Treat the first sample as t = 17 ms.
- **Drain the loop between bakes.** The loop stops one update after the last spring goes idle. If you stop releasing frames at `idle`, the next spring's first update is 1 ms, not 17, and its table comes out 16 ms early. Release the leftover frames until none is scheduled.

Baked this way the positions stayed within 0.006 of the closed-form damped spring, a repeat bake was identical, and shuffled capture equalled sequential.

```text
# expect: react-spring-baked-spring: OK (19.98 fps)
```

## Scene contract

The fixture publishes `window.__scene = { duration, seek }`. Each seek sets closed-form pose values, flushes React synchronously and hands one frame to the harness. Keep values a pure function of requested time; do not infer from the browser clock. This arrangement bypasses the spring solver.

## Troubleshooting

- A second bake differs from the first by a 16 ms shift: the frame loop was not drained, see Baking a spring.
- The spring finishes about 2% early against wall time: updates were not whole milliseconds.
- If capture reports active springs after a seek, the scene has started solver-driven animation; this fixture requires all `SpringValue`s to be idle after its direct sets.
- A `.tsx` scene needs the example's esbuild bundle; this repo-only setup is not a standalone VCR capture recipe.
- The fixture's 19.89 fps is an example measurement, not a performance target.

## Official docs

- [React Spring documentation](https://www.react-spring.dev/docs)
- [SpringValue](https://www.react-spring.dev/docs/advanced/spring-value)
- [Spring configuration](https://www.react-spring.dev/docs/advanced/config)
