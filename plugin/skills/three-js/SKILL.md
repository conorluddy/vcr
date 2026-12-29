---
name: three-js
description: Browser 3D scenes with Three.js rendered once per seek with alpha, for product shots, hero objects, camera moves and shader-driven visuals captured frame by frame. Covers scene and camera setup, loaders, materials and lights, postprocessing and TSL. Not for path-traced or compositor work (use blender-background) or 2D raster scenes (use canvas-2d).
---

# Three.js

The browser 3D renderer for VCR. A scene is a pure function of time: `seek(t)` sets every animated value from t and renders once. No render loop.


`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`. Run it from the workspace (the directory holding `vcr.json`).
## Use cases and limits
- Product reveals, floating objects, camera orbits, text in 3D, shader effects, particle systems that can be evaluated at any t.
- Over Blender when the look is real-time and the turnaround matters; over Babylon.js for the larger ecosystem and the pmndrs tooling.
- Not for path-traced quality, physics that must be simulated step by step (use fixed-step replay, PRD L4-04), or anything that needs the Blender compositor.
- Licence MIT.

## Capability map
- **Core scene/rendering** — `Scene`, cameras, geometries, `Object3D`, materials, lights, `WebGLRenderer`/`WebGPURenderer`, animation system and math. Documented in the Three.js API; fixture exercises a basic WebGL scene, mesh transform and renderer only.
- **Assets and effects** — `examples/jsm/loaders` (including `GLTFLoader`/`DRACOLoader`), textures, `PMREMGenerator`, shadows, and postprocessing via the separate `postprocessing` package. Fixture does not exercise these.
- **Shaders and output** — TSL node materials/WebGPU and lower-level shader materials; render targets and output/color management are documented, but untested here.
- **Evidence boundary** — official API breadth is discoverable, not a VCR adapter claim. Existing evidence covers seek-driven basic rendering and shuffled-frame determinism; alpha is configured/observed but not asserted.

## Install and doctor
```text
npm install three
node -e "console.log(require('./node_modules/three/package.json').version)"
```
Validated via `examples/three-capture`: three 0.186.1 on Linux x86_64 (container, Chrome for Testing 153 headless shell standing in for the pinned build), and an earlier run on macOS arm64 with Chromium 156 that did not record the three version. Nothing beyond that scope (other OS, GPU, three versions, WebGPU) is validated.

## Smoke test
```text
vcr example create three-capture                 # copies the scene into examples/three-capture
npm install --prefix examples/three-capture
vcr setup capture --yes                 # once per machine: Playwright + Chromium into ~/.vcr
examples/three-capture/run.sh
# expect: three-capture: OK (<fps> fps)   # expected/summary.json diff passed: 90 frames, 1280x720, shuffled_matches_sequential true
```
The fps figure varies by machine. `run.sh` also prints frame 30's alpha range (`alpha min=0 max=1` on the first run); alpha is observed, not asserted by `expected/`. To run the capture by hand: `vcr capture examples/three-capture/scene.html --width 1280 --height 720 --fps 30 --verify`.

## Scene and camera
```js
import * as THREE from "./node_modules/three/build/three.module.js";   // served over HTTP by the harness; file:// blocks modules
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(w, h); renderer.setClearColor(0x000000, 0);
const renderAt = (t) => { mesh.rotation.y = t * 1.3; renderer.render(scene, camera); };
window.__scene = { duration: 3, seek: (t) => requestAnimationFrame(() => renderAt(t)) };
```
- `alpha: true` plus a zero-alpha clear colour gives transparent frames; `preserveDrawingBuffer` keeps them until the screenshot.
- `setPixelRatio(1)`: output pixels equal viewport pixels.
- Camera moves are functions of t too: `camera.position.setFromSphericalCoords(r, phi, theta(t)); camera.lookAt(target)`.
- Schedule the render from `seek` on `requestAnimationFrame`; a synchronous render inside the harness's evaluate blocks.

## Loaders
- `GLTFLoader` from `three/examples/jsm/loaders/GLTFLoader.js`; `DRACOLoader` needs the decoder path served too. Prepare assets with glTF Transform (catalogued) rather than at load time.
- Load everything before setting `window.__scene`; the harness waits for it, so loading time never leaks into frames.
- Textures: `texture.colorSpace = THREE.SRGBColorSpace` for colour maps; leave data maps linear. Record the choice in the render manifest.

## Materials and lights
- `MeshStandardMaterial` with one `DirectionalLight` plus `AmbientLight` is the dependable baseline; `MeshPhysicalMaterial` adds clearcoat and transmission at a cost.
- Environment lighting: `PMREMGenerator` from an equirect HDR gives product-shot reflections; generate once in setup.
- Shadows need `renderer.shadowMap.enabled`, `light.castShadow`, and `mesh.castShadow`/`receiveShadow`; they are deterministic per frame.

## Postprocessing
- The `postprocessing` package (catalogued) over Three's bundled EffectComposer: fewer passes, better bloom.
- The composer replaces `renderer.render`: call `composer.render()` inside `renderAt`. Effects with temporal accumulation (TAA, motion blur) are not seek-safe; declare them per PRD L4-05 or avoid them.

## TSL
- Three Shading Language builds node materials in JavaScript for the WebGPU renderer, with a WebGL fallback. Pin the Three version: the API moves between minors.
- Time inside a TSL material must come from a uniform you set from t, never from the built-in `time` node.

## Capture
`vcr capture <scene.html> … --verify`, screenshot mode. 1280x720 runs at roughly 12 frames per second including the determinism re-run; 4K will want a frame cache.

## Technique recipes
Technique records that name this tool (`vcr techniques info <id>`):
- **camera-pull-back** (route `three-camera`): drive `camera.position` from t with `setFromSphericalCoords` as above, easing out to a steady hold. Keep an anchor in frame (MOTION-CAM-006) and keep sustained full-frame moves short (A11Y-MOTION-FULLFRAME; `vcr rules info`). Documented only; no fixture runs this route.
- **bloom-glow** (route `three-postprocessing`): the `postprocessing` package bloom pass inside `renderAt`, on chosen elements only, never on text or UI (LIGHT-BLOOM-RESTRAINT, FX-INTENSITY-RESTRAINT). Exercised by `examples/postprocessing-capture`; its own evidence scope applies.
- **toon-shading** (routes `three-toon-material`, `three-post-outline`): documented in the Three.js manual (`MeshToonMaterial` with a gradient map) and governed by MAT-TOON-RAMP-STEPS; untested in VCR.

## Troubleshooting
- CORS error on the module import: the page was opened with file://; use `sceneFile` so the harness serves it.
- Black frames: clear colour alpha is 1, or the material needs a light.
- Frames differ between orders: an animation mixer or clock is advancing; drive `mixer.setTime(t)` from t.

## Official docs
https://threejs.org/docs/ · https://threejs.org/manual/ · https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language
