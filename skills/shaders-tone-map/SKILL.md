---
name: shaders-tone-map
description: Add a tone-mapping operator (AgX, Khronos PBR Neutral, ACES fits, GT7, Reinhard and others) to a raw WebGL or WebGPU shader with the npm strings glsl-tone-map and wgsl-tone-map. Load when a custom shader outputs HDR colour outside Three.js.
---

# shaders-tone-map

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One tone-mapping curve shared by raw WebGL and WebGPU shaders. In a Three.js scene use its own `toneMapping`; for config-driven colour use `opencolorio`.
- Choose the operator on purpose (`LIGHT-TONEMAP-EXPLICIT`) and keep it the same in previews (`LIGHT-PREVIEW-FINAL-PARITY`).
- Evidence: glsl-tone-map 3.0.0 and wgsl-tone-map 2.0.0, Linux x86_64, Chromium on a software GPU. Real GPUs, `mediump`, HDR displays and macOS are untested.

## Capability map
| Area | VCR |
| --- | --- |
| `aces`, `acesHill`, `agx`, `filmic`, `gt7`, `hejl`, `neutral`, `reinhard`, `reinhard2`, `uncharted2` | match formulae from outside sources |
| `uchimura`, `lottes` | match derived formulae; `lottes` settings unconfirmed |
| `reinhardJodie`, `unreal` | no outside reference; GLSL and WGSL agree |
| `agxHdr(c, peak)` | matches at peak 4 |
| `gt7Hdr(c, peak)` | known fail at peak 4: 0.00253 off, limit 0.002, from 32-bit rounding |
| `agxGolden`, `agxPunchy`, `agxNeedle` | GLSL and WGSL agree, nothing more |
| [glslify `require`](https://github.com/dmnsgn/shaders-tone-map/tree/main/packages/glsl-tone-map) | untested |

## Install and doctor
```sh
npm install glsl-tone-map@3.0.0   # WebGL
npm install wgsl-tone-map@2.0.0   # WebGPU
```
`vcr doctor` does not check npm packages. Both ask for Node 26; the fixture ran on 22.

## Smoke test
```sh
cd examples/tone-map-operators && ./run.sh
# expect: KNOWN FAIL: gt7Hdr is 0.00253 from its reference, limit 0.002
# expect: tone-map-operators: OK
```
The 0.00253 may vary by GPU.

## Recipe
```js
import { AGX } from "glsl-tone-map"; // WGSL: same names, from "wgsl-tone-map"
const fragment = `#version 300 es
precision highp float;
uniform sampler2D scene; uniform float exposure; out vec4 result;
${AGX}
vec3 toSrgb(vec3 c) {
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec3 c = texelFetch(scene, ivec2(gl_FragCoord.xy), 0).rgb;
  c = clamp(c * exposure, 0.0, 65504.0);            // linear Rec. 709
  result = vec4(toSrgb(clamp(agx(c), 0.0, 1.0)), 1.0);
}`;
```
- **Encode once.** Every operator returns linear light except `unreal`, which is already display-encoded: skip `toSrgb` for it. Encoding twice moved mid-grey from level 140 to 195. `filmic` does need the encode here.
- **Exposure goes before the operator.** None takes one.
- **Clamp the output.** `reinhard2` (white is fixed at 4), `uncharted2`, `hejl`, `lottes`, `unreal` and `reinhardJodie` exceed 1.
- **Clamp the input.** An all -0.5 pixel came out white from `aces`, `hejl` and `unreal`. An infinite one came out black from `aces` and `acesHill`. Only `agx` and `filmic` treated a negative channel as zero.
- **Convert to Rec. 709 first.** Rec. 2020 numbers raised no error; greys were right and colours were 37 to 90 levels off.

## Matching another renderer
- Three.js `ACESFilmicToneMapping` at exposure 1: `acesHill(c / 0.6)`. `reinhard`, `filmic` and `neutral` match its Reinhard, Cineon and Neutral directly.
- `agx` is Godot's AgX, not Three.js's: up to 0.086 apart.
- Filament's GT7: `gt7(c / 2.5)`.

## Troubleshooting
- **`acesHill` will not compile beside Three.js's tone-mapping chunk:** both define `RRTAndODTFit`. The other 13 compile with it.
- **WGSL one-channel versions** end in `Scalar` (`acesScalar`); GLSL overloads the name.
- **Earlier canvases go blank:** Chromium drops old WebGL contexts past 16.

## Official docs
- [Repository](https://github.com/dmnsgn/shaders-tone-map), [glsl-tone-map](https://www.npmjs.com/package/glsl-tone-map), [wgsl-tone-map](https://www.npmjs.com/package/wgsl-tone-map)
