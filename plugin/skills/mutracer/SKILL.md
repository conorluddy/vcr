---
name: mutracer
description: Path trace an existing Three.js scene to a still in headless Chromium with MuTracer. Load once it is chosen; point and ambient lights change brightness, some objects vanish and PNGs are AgX-graded, all without an error.
---

# MuTracer

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Real shadows, reflections and glass for a Three.js scene in standard, physical or basic materials.
- Partial evidence: 0.4.0, three 0.187.0, Linux x86_64, software WebGPU, 160x90. That says nothing about GPU speed.
- Long sequences: `blender-background`. No browser: `mitsuba-3`.

## Capability map
| Area ([docs](https://github.com/pissang/mutracer/tree/main/docs)) | VCR |
| --- | --- |
| `Engine`, `Render`, `THREESync`, `converge`, `readPixels`, `toBlob` | tested |
| Denoisers, MaterialX, depth of field, caustics, skinning, instancing | untested |

## Install and doctor
```sh
pnpm add @meimu/mutracer@0.4.0 three@0.187.0
pnpm ls @meimu/mutracer
```
`vcr doctor` does not check it.

## Smoke test
```sh
cd examples/mutracer-threejs-still && ./run.sh
# expect: KNOWN FAIL: everything_dropped_is_named_on_the_console
# expect: KNOWN FAIL: light_ambient
# expect: KNOWN FAIL: light_point
# expect: KNOWN FAIL: noise_slope_random_pattern
# expect: OK: mutracer-threejs-still
```

## Silent mistakes
| Scene has | Result | Fix |
| --- | --- | --- |
| `PointLight` | 0.196 times as bright | divide intensity by `pi * r^2`; r is `userData.mutracerRadius`, default 0.25 |
| `AmbientLight` | pi times too bright | divide intensity by pi |
| Hemisphere light, light probe, points, line, sprite, fog, cube environment | gone, no message | replace before tracing (untested) |
| Lambert, Phong, Toon, Shader material | mesh gone, console warning | use `MeshStandardMaterial` |
| Default display settings | AgX moves colours by up to 46 of 255 | `toneMapping = "linear"` |
| An edit without both updates | the old picture | call both before `converge` |

Directional, spot and rect area lights matched. Apply each division once, not per frame.

## Recipe
```ts
const engine = new Engine({ canvas, backend: "webgpu" }); // "auto" may switch to WebGL
await engine.init();
engine.display.toneMapping = "linear";
scene.userData.mutracerHiddenBackground = true; // transparent background
const sync = new THREESync(engine, { scene, camera });
const render = new Render(engine, { width: 160, height: 90, bounces: 5 });
async function still(t) {
  setSceneTime(t);
  sync.update(); engine.update();
  await render.converge({ samples: 64, sampleSequenceOffset: 0 });
  return engine.display.toBlob(render); // straight-alpha PNG
}
```
- `THREESync` comes from `@meimu/mutracer/three`.
- esbuild: `--splitting --format=esm`, plus `lib/renderer/bvh.worker.js` as the entry `bvh.worker`.
- Software WebGPU: `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan`.

## Frames
Await each frame yourself: `vcr capture` does not wait for `seek`. The same offset and sample count gave the same bytes in a second browser and in another order. Noise halves for four times the samples. A fixed offset follows LIGHT-SEED-FIXED; flicker in motion is untested.

## Troubleshooting
- Stuck in `compiling`: `samplingPattern = "random"` never compiled on SwiftShader; keep the default.
- Very slow: check `engine.info.backend`. Software WebGL is far slower than software WebGPU (times in the example README).
- `No WebGPU adapter is available`: the flags above are missing.

## Official docs
- [Three.js](https://github.com/pissang/mutracer/blob/main/docs/threejs.md), [exporting](https://github.com/pissang/mutracer/blob/main/docs/progressive-rendering.md)
