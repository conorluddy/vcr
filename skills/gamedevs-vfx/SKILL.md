---
name: gamedevs-vfx
description: Draw a finished 00GameDevs VFX effect (explosion, beam, smoke, tornado) in a Three.js scene as a function of frame time. Load once gamedevs-vfx has been chosen.
---

# 00GameDevs VFX Library

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Ready-made stylised effects inside a `three-js` scene. To design your own emitter use `three-quarks`.
- Evidence: three 0.187.0, Chromium 159 with software WebGL, Linux x86_64. A real GPU, `hit()`, `stop()` and moving weapon trails are untested.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| 106 effects placed with `fx.group` | [catalogue](https://github.com/00vchannel/00GameDevs-VFX-Library/blob/c3aaa68745cd712c7aee22b79733e6100cc2407a/docs/CATALOG.md) | no errors |
| `update`, `seek`, `reset`, `fx.render` | [integration](https://github.com/00vchannel/00GameDevs-VFX-Library/blob/c3aaa68745cd712c7aee22b79733e6100cc2407a/docs/INTEGRATION.md) | tested |
| `impact-frame` (EffectComposer pass), CLI, React wrapper | same | untested |

## Install and doctor
```sh
pnpm add github:00vchannel/00GameDevs-VFX-Library#c3aaa68745cd712c7aee22b79733e6100cc2407a three@0.187.0
```
Not on npm; the `v1.0.0` tag is older. `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/gamedevs-vfx-effects && ./run.sh
# expect: gamedevs-vfx-effects: OK
```
Three `KNOWN FAIL` lines come first. `--sweep` repeats all 106 effects and takes minutes.

## Scene contract
Build a new instance for every frame:

```js
Math.random = seededRandom(1);        // two effects pick a random start
const fx = createVFX(options);
Math.random = nativeRandom;
scene.add(fx.group);
if (t > 0) fx.update(t, camera);      // one update, from zero
fx.render ? fx.render(renderer, scene, camera) : renderer.render(scene, camera);
scene.remove(fx.group); fx.dispose();
```
- 105 effects repeated exactly this way at three times in their first 2 s; `stellar-explosion` drew nothing that early. A spare instance, drawn but never updated, keeps the shaders compiled.
- **Do not keep an instance and `reset()` it.** Frames then depend on what was drawn before: `celestial-arrow-rain`, `colorful-big-explosion`, `energy-sword-wave`, `ice-pillar-skill` visibly; `dark-lightning`, `energy-blade-flying-slash`, `plasma-dart`, `sustained-arc`, `verdant-restoration` slightly.
- Step at 1/60 instead for `interactive-ground-fog` (long steps lose time), `anime-flame-shield` and `plasma-dart`.
- Elsewhere prefer one update: 120 steps of 1/60 end just short of 2 s, and `dark-gravity-sphere`, `dark-lightning`, `five-thunder-lances`, `flame-magic-bolt` and `hellfire-pillar` showed another drawing.
- `seek(t)` matched stepping in 33 of 34 effects that have it; `plasma-dart` was off by 3 levels in 2 pixels.
- `billowing-airburst` and `electric-magic-arrow-strike` start at random. Seed as above, or pass a saved `fx.variationSeed` to `reset({ variationSeed })`.
- Two live `dark-gravity-sphere` instances corrupt each other.

## Timing
- 80 of 106 are empty at t=0; offset the cut.
- 41 run until `stop()`. The rest end at their stated duration, except `impact-frame-2`, still visible after `finished`.
- `size: 6` silently draws as `size: 2`, the documented maximum.

## Compositing
- Ten always return an opaque frame: `aegis-weave`, `anime-flame-shield`, `dark-annihilation-beam`, `fireball`, `fireworks-bloom`, `precision-sword-rain`, `rainbow-arrow`, `rainbow-flame`, `sustained-arc`, `verdant-restoration`.
- 34 more look wrong when a transparent render is laid over a colour (list: `expected/sweep.json`). Draw the background in the same scene.
- The docs ask for `SRGBColorSpace` and `NoToneMapping`; others are untested.

## Troubleshooting
- Shuffled frames differ: an instance was kept, or the seed was not set.

## Official docs
- [Repository at the tested commit](https://github.com/00vchannel/00GameDevs-VFX-Library/tree/c3aaa68745cd712c7aee22b79733e6100cc2407a)
