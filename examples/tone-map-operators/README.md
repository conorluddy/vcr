# Tone-mapping operators from npm strings, judged against published formulae

## Intent and scope

- **Claim:** the strings shipped by `glsl-tone-map` 3.0.0, pasted into a raw WebGL2 fragment shader, apply the operators they name to linear HDR colour, and the strings in `wgsl-tone-map` 2.0.0 give the same result in WebGPU.
- **Judge:** `references.ts`, plain double-precision TypeScript written from sources outside the two packages (table below), and three.js 0.186.1's own tone-mapping shader chunk run on the same inputs. The test shaders write to RGBA32F, so values are compared as floats and not as 8-bit pixels.
- **Not covered:** 16-bit (`mediump`) precision, which this software renderer runs as 32-bit; hardware GPUs; Safari and Firefox; HDR displays; glslify's `export` lines; `agxCdl` and its looks against any outside source; whether any operator looks good on a real scene; other systems.
- **Licences:** both packages MIT (their `LICENSE.md`), no runtime dependencies. AgX and GT7 code inside them is also MIT, credited to the Godot contributors, Allen Pestaluky and Polyphony Digital. Checked 2026-12-28.
- **Environment:** Linux x86_64 cloud VM; Chromium through Playwright 1.64.1 with SwiftShader for both WebGL2 and WebGPU.
- **Side effects:** writes only the ignored `output/`.

### Where each reference comes from

"Read" means the source text was opened on 2026-12-28 and the formula rewritten from it.

| Operator | Group | Source of the reference |
| --- | --- | --- |
| `aces` | read | Google Filament `ToneMapper.cpp`, `FilmicToneMapper` (Narkowicz 2015) |
| `acesHill` | read | MJP's BakingLab `ACES.hlsl` (Stephen Hill's own code); three.js |
| `agx`, `agxHdr` | read | Godot `tonemap.glsl` and `environment_storage.cpp`, defaults from `Environment.xml` |
| `filmic` | read | BakingLab `ToneMapFilmicALU`; three.js `CineonToneMapping` for the added 2.2 power |
| `gt7`, `gt7Hdr` | read | Filament `GT7ToneMapper`, based on Polyphony's published code; Rec. 709 to Rec. 2020 matrix derived here from the primaries |
| `hejl` | read | Zackin5's ReShade port of Hejl's 2015 post. BakingLab has 1.435 where this has 1.425 |
| `neutral` | read | Khronos `pbrNeutral.glsl`; three.js |
| `reinhard` | read | three.js (Reinhard 2002) |
| `reinhard2` | read | Reinhard 2002 equation 4, as cited in Godot `tonemap.glsl` |
| `uncharted2` | read | three.js r110 `Uncharted2ToneMapping` for the constants, Zackin5's ReShade port for the doubled exposure and white of 11.2. That port's own constants are Hable's other set (0.22, 0.30, 0.01) |
| `uchimura` | derived | built from the curve's definition: linear section, power toe, exponential shoulder joining at equal slope. Slides not reachable |
| `lottes` | derived | the two constants solved from the conditions 0.18 to 0.267 and 8 to 1. Slides not reachable, so the five settings are the package's own |
| `reinhardJodie` | **none** | its page (64.github.io) was not reachable |
| `unreal` | **none** | no source found for 0.155 and 1.019 |

The last two are checked only for agreement between GLSL and WGSL. That is not verification of the operator.

## Plan, before running

`./run.sh --record` once, inspect `output/contact.png`, then `./run.sh`, which must print `tone-map-operators: OK`.

Before this plan a probe confirmed that Chromium gives a WebGL2 context with `EXT_color_buffer_float` and a SwiftShader WebGPU device. No operator had been run.

Input: 6144 linear Rec. 709 colours in a 256x24 float texture. One row of greys and six of pure hues, from 2^-10 to 2^6, and 17 rows of seeded random colours over the same range. Tolerance: largest absolute difference 0.0005 (an eighth of an 8-bit level) for everything except `gt7` and `gt7Hdr`, 0.002 (half a level), because their PQ powers amplify 32-bit rounding.

1. Each of the 14 GLSL strings compiles alone in WebGL2 and in WebGL1, and all 14 together. All 14 WGSL strings compile together. The `.glsl` and `.wgsl` files hold the same code as the strings.
2. **Main check:** each of the 12 operators with a reference matches it within tolerance.
3. **Control:** each operator is also compared with the other eleven references and must miss every one by more than 0.01. A copy of `aces` with 2.51 changed to 2.52 must fail check 2.
4. three.js's `ReinhardToneMapping`, `CineonToneMapping`, `ACESFilmicToneMapping` (at exposure 0.6, which cancels its built-in 1/0.6) and `NeutralToneMapping` match `reinhard`, `filmic`, `acesHill` and `neutral`.
5. WGSL matches GLSL within tolerance for all 14, for `agxHdr` and `gt7Hdr` at peak 4, and for the three AgX looks. As a control, WGSL `aces` against GLSL `acesHill` must fail.
6. `agxHdr` and `gt7Hdr` at peak 4 match their references.
7. The eight one-channel versions equal the red channel of the vector versions on grey.
8. A second render gives identical bytes.

Traps and silent failures, each with a prediction from reading the source:

- **Gamma:** only `unreal` returns a display-encoded value. Test: decoding `unreal` with a 2.2 power brings its grey ramp nearer to `aces`, which its comment says it was tuned to follow. For the operators with a reference, check 2 settles it: the references return linear light. Adding an sRGB encode to `unreal` then encodes twice; the error at mid-grey is recorded.
- **Same name, different picture:** with three.js at exposure 1, `agx` and `acesHill` should each differ visibly (over 0.02) from `AgXToneMapping` and `ACESFilmicToneMapping`. `gt7` scales its input by 2.5, so it should equal Filament's `GT7ToneMapper` at 2.5 times the exposure and differ at the same exposure.
- **Above 1:** `reinhard2`, `uncharted2`, `hejl`, `lottes` and `unreal` pass 1.0 on bright input; the rest do not.
- **Negative, NaN, infinite and huge input:** results recorded per operator. Predicted: `agx` and `gt7` clamp negatives, `lottes` returns NaN, `neutral` returns other colours without complaint.
- **Exposure:** no operator takes one. Scaling after the operator must differ from scaling before it.
- **Working primaries:** Rec. 2020 numbers passed in without conversion are accepted; greys cannot reveal it, colours can.

Stop conditions: no float render target or no WebGPU device.

## Observation, after running

Partial, 2026-12-28, on `vm`: glsl-tone-map 3.0.0, wgsl-tone-map 2.0.0, three.js 0.186.1, Chromium 159.0.8154.112 (SwiftShader), Node 22.24.0. The main check passed for all 12 operators with a reference. One check failed and stays failed: `gt7Hdr` at peak 4. No tolerance or threshold was changed. Measurements go to `output/measured.json`.

| Check | Result |
| --- | --- |
| 1. Compile | all 14 alone in WebGL2 and WebGL1, all together in GLSL and in WGSL; files equal strings |
| 2. Against references | 11 operators within 0.0000009; `gt7` 0.00039 |
| 3. Controls | nearest wrong reference 0.038 away (`filmic` and `hejl`); `aces` with 2.52 is 0.0040 off and fails |
| 4. Against three.js | `reinhard`, `filmic`, `neutral` identical; `acesHill` within 0.0000004 |
| 5. WGSL against GLSL | 0.000037 at most (`gt7Hdr`), nearly all identical; control 1.0 |
| 6. HDR at peak 4 | `agxHdr` 0.0000017; **`gt7Hdr` 0.00253, limit 0.002: KNOWN FAIL** |
| 7. One-channel versions | within 0.00000002 |
| 8. Repeat | identical bytes |

- **Why `gt7Hdr` misses:** 32-bit rounding. The limit was set for a 0 to 1 range, and this output runs to 4. The worst colour is a red of 0.241 against 0.243, beside a green of 3.90. Two tests added after the first run support this: its PQ encode followed by its decode, which should cancel, is off by 0.00105 on values from 1 to 10; and rounding the PQ steps of the reference itself to 32 bits (a one-off test, not kept) moved it by 0.0015 to 0.0016. A real GPU may land on either side of the limit, and then `run.sh` reports a difference.
- **Gamma:** `unreal` is display-encoded: root-mean-square distance from `aces` on greys is 0.128 read as linear and 0.021 once decoded. With an sRGB encode on top, mid-grey goes from level 140 to 195. `filmic` is the opposite trap: Hejl's original curve is display-encoded, but the package undoes that with a 2.2 power, so it needs the encode.
- **Same name:** `agx` is up to 0.086 from three.js's AgX, because it is Godot's version. `acesHill` is up to 0.281 from three.js's ACES at exposure 1. `gt7` is up to 0.936 from Filament's at the same exposure, and within 0.00043 when the input is divided by 2.5.
- **Clash found:** `acesHill` does not compile in a shader that also holds three.js's tone-mapping chunk. Both define `RRTAndODTFit`.
- **Above 1:** as predicted, plus `reinhardJodie`, which reached 1.36 on saturated colours. That prediction was wrong. The upstream comments do not mention it.
- **Negative input:** (-0.5, -0.5, -0.5) comes out white or brighter from `aces`, `hejl` and `unreal`. A red of -0.1 gives 4.38 from `hejl`. `neutral` turned (-0.1, 0.3, 0.6) into (0.06, 0.46, 0.76), where a red of 0 gives (0, 0.30, 0.60). Two more predictions were wrong: `lottes` returned ordinary numbers here, not NaN (GLSL leaves this undefined), and `gt7` clamps only after its matrix, so it is close to the zero case but not equal.
- **Infinite input:** black from `aces` and `acesHill`, 1.0 from `agx` and `gt7`, NaN or infinity from most others. WebGL and WebGPU disagreed for `hejl`. This is driver behaviour, so it is not in `expected/`.
- **Exposure:** scaling before and after differ by at least 0.10 on greys for every operator.
- **Working primaries:** Rec. 2020 numbers left greys unchanged and moved colours by 37 to 90 levels, with no error.
- **Hejl's constant:** using BakingLab's 1.435 instead of 1.425 changes the result by 0.0017. The post itself was not reachable to settle it.
- **Added after the first run:** the PQ round trip, the worst `gt7Hdr` colour, and the list of operators that turn -0.5 white. The first attempt stopped before any result because the harness opened more than 16 WebGL contexts and Chromium dropped one.

Inspected `output/contact.png` (18 labelled strips). Without tone mapping the ramps clip at 1 and the 8x grey and skin patches turn white; every operator except `gt7` keeps some tone there. `agx`, `acesHill`, `neutral` and `gt7` take bright pure hues to white; the per-channel curves keep them as flat yellow, cyan and magenta bands. `acesHill` is clearly darker than `aces`. `unreal` encoded twice is washed out, with grey blacks.

Time: about 16 s once installed.

**Does not establish:** correctness of `reinhardJodie` or `unreal`, which have no reference here; that the `lottes` settings are the published ones; behaviour on a hardware GPU, at 16-bit precision, in other browsers or on macOS. References were read as other projects' copies of the code for most operators, not in the original papers, because the original hosts were not reachable.
