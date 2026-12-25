---
name: babylon-js
description: Build browser 3D scenes with Babylon.js and capture them through VCR. Load for meshes, materials, camera work, asset loading or the broader Babylon engine surface; the tested VCR route is a small seek-driven WebGL scene. For a lighter 3D scene with more fixtures use three-js; for React components use react-three-fiber.
---

# Babylon.js

Babylon.js is a browser 3D engine with scene, camera, mesh, material, lighting, animation, asset-loading, physics, shader and post-effect systems. Use its native APIs directly; VCR's capture harness can capture a browser scene but does not supply a Babylon adapter or shared timeline.

Evidence: `babylonjs` 9.35.0 (UMD build, global `BABYLON`) on macOS arm64 with Playwright 1.64.1 and Chromium 156.0.8078.4, fixture `examples/babylonjs-capture` (2026-11-11). Other platforms, browsers, GPUs and versions are untested; everything below beyond that fixture is marked untested.

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Use Babylon when its engine ecosystem, scene graph or WebGPU/WebGL backends suit the project.
- Proven: a seek-driven scene, with state assigned from `t` and one explicit render per seek. The ordinary interactive render loop is not part of this fixture.
- The fixture validates the UMD `babylonjs` build only; the catalogue's `@babylonjs/core` package route is untested.
- Lighter 3D with more fixtures and recipes (post effects, loaders): `three-js`. React component trees: `react-three-fiber`.

## Capability map

Documented surface, not VCR validation. Consult the docs for version-specific APIs and backend requirements.

- **Engine and canvas** (tested: alpha, no antialiasing, preserved drawing buffer): `Engine` creates the rendering context. `runRenderLoop` is the usual interactive driver and is untested here. [Engine API](https://doc.babylonjs.com/typedoc/classes/BABYLON.Engine)
- **Scene graph and cameras** (tested: `Scene`, `ArcRotateCamera`): `Scene` owns active camera, lights, meshes, materials and render settings. `FreeCamera` is untested. [Scene API](https://doc.babylonjs.com/typedoc/classes/BABYLON.Scene) · [ArcRotateCamera](https://doc.babylonjs.com/typedoc/classes/BABYLON.ArcRotateCamera)
- **Geometry and materials** (tested: `MeshBuilder` box, sphere, torus; `StandardMaterial`): PBR materials are untested. [MeshBuilder API](https://doc.babylonjs.com/typedoc/classes/BABYLON.MeshBuilder) · [Materials overview](https://doc.babylonjs.com/features/featuresDeepDive/materials/)
- **Lighting and image effects** (tested: hemispheric and directional lights; untested: post-processing, image-processing configuration). [Lighting](https://doc.babylonjs.com/features/featuresDeepDive/lights/) · [Post-processes](https://doc.babylonjs.com/features/featuresDeepDive/postProcesses/)
- **Assets and animation** (untested): scene loaders, animation groups and observables. [Importing models](https://doc.babylonjs.com/features/featuresDeepDive/importers/) · [Animation](https://doc.babylonjs.com/features/featuresDeepDive/animation/)
- **Other subsystems** (untested): physics engines and plugins, node materials, inspector, WebGPU and WebGL backends. [Physics](https://doc.babylonjs.com/features/featuresDeepDive/physics/) · [Node Material](https://doc.babylonjs.com/features/featuresDeepDive/materials/nodeEditor/) · [WebGPU](https://doc.babylonjs.com/setup/support/webGPU/)

## Install and doctor
```text
pnpm add babylonjs@9.35.0
vcr doctor
```
The fixture uses the UMD browser build (`node_modules/babylonjs/babylon.js`, global `BABYLON`). The catalogue install recipe names `@babylonjs/core`, which supports modular imports and tree shaking; that route was not tested, see [npm support](https://doc.babylonjs.com/setup/frameworkPackages/npmSupport/). `vcr doctor` reports machine availability; it does not verify a package import or rendering feature.

## Smoke test
```text
examples/babylonjs-capture/run.sh
# expect: babylonjs-capture: OK   # 90 frames at 1280x720, shuffled capture equals sequential, frame 45 alpha 0 to 1
```
From an installed plugin, `vcr example create babylonjs-capture`, change to its printed destination and run `./run.sh`. Inspect `output/contact.png` and `output/frames/frame-0045.png`. Use `./run.sh --record` only when intentionally updating the expected summary.

## Scene contract
```js
const engine = new BABYLON.Engine(canvas, false, { preserveDrawingBuffer: true, premultipliedAlpha: true, antialias: false, stencil: false, alpha: true }, false);
const scene = new BABYLON.Scene(engine);
scene.clearColor = new BABYLON.Color4(0, 0, 0, 0);
scene.executeWhenReady(() => {
  window.__scene = { duration: 3, seek: (t) => requestAnimationFrame(() => { applyStateAt(t); scene.render(); }) };
});
```
- Assign every pixel-affecting value (mesh transforms, camera angles) from absolute `t`, never step it, then call `scene.render()` once. No `runRenderLoop`, frame accumulation, clocks or unseeded randomness.
- Expose `__scene` inside `executeWhenReady` so the first captured frame is not blank.
- A transparent background needs `alpha: true` and a `(0, 0, 0, 0)` clear colour; with opaque meshes the default premultiplied alpha is correct.

## Pillar rules the fixture meets
- `MAT-DETERMINISTIC-SHADER`: the shuffled-versus-sequential check passed for all 90 frames. The scene avoids particle systems, node materials, random textures and SSAO or grain effects, whose code paths reach unseeded randomness; that exclusion is by choice, not a proof about the library.
- `MAT-PHYSICAL-SCOPE`: the fixture's `StandardMaterial` meshes are stylised, not `pbr`; tag them so in your own scene notes.
- `LIGHT-MOTIVATED`: a hemispheric fill (intensity 0.6) and one directional key (0.9, raised and off-axis). The fixture states no motivation or measured ratio; do so in your rig notes. `LIGHT-TONEMAP-EXPLICIT` is stated for three.js and Blender; Babylon's tone-mapping setup is untested here. Read the rules with `vcr rules info <ID>`; they are advisory.

## Not validated
`@babylonjs/core`, render loop, Babylon animation or observable systems, post-effects, PBR, particles, glTF loading, physics, interaction, WebGPU, other browsers or GPUs, and cross-machine byte identity.

## Troubleshooting
- If a shuffled capture differs, remove clock-based state and assign all changing transforms and camera values from `t` before the single render.
- If alpha is opaque, verify the engine canvas `alpha` option and the scene clear colour; the fixture's alpha result is scoped to its tested scene.
- A blank first frame: the scene was exposed before its materials compiled. Wrap `window.__scene` in `executeWhenReady`.
- A contact sheet built with `-flatten` collapses the frames into one overlay; build it without `-flatten`.

## Official docs
- [Babylon.js documentation](https://doc.babylonjs.com/)
- [npm support and package forms](https://doc.babylonjs.com/setup/frameworkPackages/npmSupport/)
- [Scene API](https://doc.babylonjs.com/typedoc/classes/BABYLON.Scene)
- [Engine API](https://doc.babylonjs.com/typedoc/classes/BABYLON.Engine)
