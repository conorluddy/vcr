# Path-traced stills from a Three.js scene with MuTracer

## Intent and scope

- Tool: `@meimu/mutracer` 0.4.0 (npm, published 2026-11-18, MIT) with `three` 0.187.0.
- Claim: an existing Three.js scene becomes a path-traced still, seekable per frame, in headless Chromium, and its light, shadow, colour, framing and alpha match known answers.
- Backend: WebGPU on SwiftShader, Chromium's software adapter. **Software rendering says nothing about speed on a GPU**, and rounding there may differ.
- Not covered: speed, real GPUs, macOS, OIDN and JNLM denoising, MaterialX, caustics, dispersion, depth of field, displacement, skinning, instancing, glTF files, heavy scenes.
- Input: every scene, texture and light is built in `page.ts`. No fonts, media or downloads.
- Network: npm at install only. The package was read for telemetry before the first run: its only `fetch` calls load its own WASM, HDR files and denoiser weights. The page answers from loopback.
- Cleanup: remove `output/`.

## Plan

Written before the fixture first ran. A probe in a scratch page came first, to see whether a backend renders at all.

Judges: formulas for radiance, geometry for the shadow, the source bytes for the texture, and Three.js's own `WebGLRenderer` for framing. "Lambert" below is `MeshPhysicalMaterial` with `specularIntensity: 0`, so that radiance is `albedo / pi * irradiance`. Light formulas use Three.js's documented units.

| Check | Limit |
| --- | --- |
| `backend: 'webgpu'` gives WebGPU; `'auto'` without WebGPU names the fallback in `engine.info` | exact |
| Furnace: Lambert sphere, albedo 0.5, environment radiance 1 | 0.5 within 1% |
| Furnace: default white standard material, same environment | 1 within 2% |
| Closed furnace: camera inside a sphere, albedo 0.5, emission 0.5, 8 bounces | 0.998 within 1% |
| Lambert plane under directional, point, spot, rect area and ambient light, each alone | formula within 2% |
| Emissive surface seen directly | `emissive * emissiveIntensity` within 1% |
| Shadow edge of a thin occluder under a slanted directional light | 0.5 pixel |
| Four-colour sRGB texture on an unlit card, PNG with linear tone mapping | every corner within 2 of 255, in the right corner |
| Object mask against `WebGLRenderer`, asymmetric scene, 160 x 90 | overlap at least 0.97 |
| Transparent PNG | background alpha 0, object 255, edge pixels keep the object's colour |
| Two pages, same offset and samples | same bytes |
| Frames out of order against in order | same bytes |
| Noise from 4 to 64 samples, `random` pattern | slope between -0.6 and -0.4 |
| Scene edited through `THREESync` against a fresh engine | same bytes |
| `converge()` resolves only when all samples are in | sample count right, pixels unchanged 500 ms later |
| Every object or light that is not converted is named on the console | one message each |

Wrong inputs that must fail their check: albedo 0.6 in the furnace, the light moved, the texture marked `NoColorSpace`, the default tone mapping, another sample offset.

Stop if neither backend renders, or if the installed version is not 0.4.0.

## Observation

2026-12-29, Linux x86_64, Chromium 159.0.8154.112 headless, WebGPU on SwiftShader, four cores shared with other work. **Partial**: four planned checks fail and stay as KNOWN FAIL. Numbers are from `output/measured.json`.

**Backend.** WebGPU works with `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan`. WebGL 2 on SwiftShader also works, but one 32 x 32 image of 4 samples took 118 s in the probe, against 5.6 s; the centre pixel was the same. The fixture therefore uses WebGPU. Without WebGPU, `'auto'` moves to WebGL; `engine.info.webgpuFallbackReason` says so. `backend: 'webgpu'` refuses.

| Light, Lambert wall, albedo 0.5 | Traced | Formula | Ratio | `WebGLRenderer` |
| --- | --- | --- | --- | --- |
| Directional, intensity 3 | 0.3376 | 0.3376 | 1.000 | 0.3376 |
| Spot, 10 cd | 0.2036 | 0.2036 | 1.000 | 0.2036 |
| Rect area, 5 nits | 0.1129 | 0.1128 | 1.001 | not drawn |
| **Point, 10 cd** | 0.0400 | 0.2036 | **0.196** | 0.2036 |
| **Ambient, 1** | 0.4982 | 0.1592 | **3.13** | 0.1592 |

- **KNOWN FAIL `light_point`, `light_ambient`.** The adapter copies the number and changes its meaning. A point light becomes a ball of radius 0.25 with that radiance, so it is `pi * r^2` = 0.196 times as bright. An ambient light becomes environment radiance, so it is pi times too bright. Nothing is logged. Dividing the two intensities by those factors (`toMutracerUnits` in `page.ts`) gives 0.2035 and 0.1586.
- **KNOWN FAIL `everything_dropped_is_named_on_the_console`.** Lambert, Phong, Toon and Shader materials are skipped with a warning. Hemisphere lights, light probes, points, lines, sprites, a cube `scene.environment` and fog vanish without a word.
- **KNOWN FAIL `noise_slope_random_pattern`.** With `samplingPattern = 'random'` the shader never finished compiling on SwiftShader: `converge()` waited throughout each run, up to 341 s. A real GPU driver may differ.
- **Furnaces.** 0.5004 for 0.5, 1.0014 for default white, 0.9938 for 0.9980 in the closed sphere. Emission was exact.
- **Shadow.** Edges within 0.002 pixel.
- **Colour.** All four corners exact with `toneMapping = 'linear'`. The default is AgX, which moved the same colours by up to 46 of 255. The texture marked `NoColorSpace` was off by up to 73.
- **Alpha.** Background 0, card 255; 125 edge pixels keep the card's colour within 1 of 255.
- **Framing.** Overlap 0.997 with the Three.js outline; 0.826 when mirrored.
- **Repeatability.** Three frames had the same bytes from a second browser in another order. Another sample offset changed them. An edited scene matched a fresh engine; an edit without `sync.update()` and `engine.update()` gave the old picture again, without an error.
- **Noise.** 0.0752 at 4 samples and 0.0196 at 64: slope -0.48 with the default pattern.
- `converge()` resolved with every sample in, and the pixels did not change 500 ms later.

**Wrong inputs.** All were rejected: albedo 0.6, the moved light, a shadow half a unit away, a mirrored outline, AgX, `NoColorSpace`, premultiplied edges, another offset.

**Changed after the first run.**

- The noise check on the default `sobol` pattern (slope -0.4 or steeper) was added because the planned one cannot run here. The planned one still runs beside the other work.
- Also added: the unit repair, the `WebGLRenderer` light comparison, the edit without a commit, and the mirrored, premultiplied and shadow wrong inputs.
- To save time the noise image went from 160 x 90 to 32 x 32 (at 48 x 32 the slope was -0.51), and the closed sphere became coarser (the finer one gave 0.9982).
- The furnace was tried at 16 samples and missed its limit by noise (0.4947). It is back at the first run's 64; eight offsets at 16 samples lay on both sides of 0.5.

**Time.** Runs took 71 s to 6 min, with load averages of 9 to 27 from other work. Nearly all of it is shader compilation, about 5 to 10 s for each kind of scene. This is a software figure and says nothing about a GPU.

**Inspection** of `output/sheet.png`: top left is Three.js, top right the 10-sample still, below are three 2-sample frames. Objects sit in the same places. The traced frames add what the raster lacks: a contact shadow under the metal ball, the coloured box mirrored in it, and the scene upside down in the glass with a bright caustic beside it. All are speckled with bright fireflies; 10 samples is far too few for delivery. The lower half of the glass is black because the transparent background has no light in it.

**Licences.** MuTracer MIT; its bundled denoiser weights Apache-2.0; `oidn-webgpu` 0.6.2 MIT; `@petamoriken/float16` MIT; `@webgpu/types` BSD-3-Clause. The package also carries MIT, Apache-2.0, BSD and CC0 notices, and the OpenUSD licence for native Hydra code that is not in the npm files. No GPL or LGPL was found.
