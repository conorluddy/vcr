# MaterialX graph check

## Intent and scope

- Tool: `materialx`, PyPI package `materialx` 1.39.6 (published 2026-12-03 by the MaterialX project, Academy Software Foundation), Linux x86_64 wheel, Python 3.12 or newer.
- Job: author, read and check `.mtlx` material documents in Python, and get shader code out of them for a renderer.
- **Claim:** a document authored in Python survives a write and a read; `validate()` rejects broken documents; and the ESSL that MaterialX generates from a node graph computes what the MaterialX specification says, when it runs in a browser.
- Not covered: how `standard_surface` or `open_pbr_surface` look when lit (their shaders are compiled and linked only), running the OSL, MSL, MDL, WGSL, Slang or Vulkan output, texture baking, the viewer (not in the wheel), noise nodes, XInclude, a real published texture set, other applications, macOS and Windows.
- Independent side: closed formulas in numpy written from the specification text (`documents/Specification/` in the 1.39.6 source archive), the IEC 61966-2-1 sRGB curve (constants typed from memory), Python's own XML parser, and Chromium's WebGL2 compiler. No generated shader text is read to write a formula.
- Licence: Apache-2.0 (`LICENSE` in the wheel).

## Plan, before running

Written after exploring the package in a scratch directory and before this fixture first ran. Exploring had already shown that `validate()` misses some mistakes and that `rotate2d` turns the other way from its description, so C3 and C5 were expected to fail; they are stated as the specification and a user would want them, not as the tool behaves.

`./run.sh` builds `output/venv`, runs `graph_check.py author` (documents, validation, shader generation), `render.mjs` (runs the ESSL in headless Chromium, 64 x 64 float pixels, no network), then `graph_check.py judge`.

| Check | What passes | What would fail it |
| --- | --- | --- |
| C1 round trip | Reopened document equals the authored one; writing it again gives the same bytes; Python's XML parser finds the 10 authored nodes with their types, values and connections | A lost, renamed or reordered element or value |
| C2 graph values | Every pixel of the stripe graph (texcoord, multiply, modulo, extract, subtract, absval, smoothstep, mix) is within 1e-4 of the formula | A wrong node, a wrong default or an unset uniform |
| C3 rotation | `rotate2d` by +30 degrees is within 1e-4 of a counter-clockwise turn, as the specification says | The opposite direction |
| C4 colour and unit | A 2 x 2 texture and a constant tagged sRGB come out linear within 1e-4 (IEC curve); 50 centimetres comes out as 0.5 metres | No conversion, or a different curve |
| C5 validation | `validate()` accepts the good document and rejects all 10 broken ones | Any broken document accepted |
| C6 material shaders | `standard_surface` and `open_pbr_surface` ESSL compile and link in WebGL2; all 8 generators in the wheel return code | A compile error or missing generator |
| C7 older document | A version 1.38 document read by 1.39.6 becomes 1.39 and still computes the value it had | A changed value |

Wrong inputs, each of which must be caught: the stripe document with one value changed (C2); the stripe shader with its uniforms left unset (C2); a document written with one value changed (C1).

Also recorded, as facts and not as passes: what happens with no data library, no colour management system, no unit system or no root `colorspace`; which file name a nested `fileprefix` gives; whether a written `<UDIM>` name is legal XML; and what `mxvalidate` exits with.

Stop if the wheel does not import or Chromium has no WebGL2 float render target. A failed check stays in `expected/` as KNOWN FAIL and the result is partial.

## Observation, after running

2026-12-29, host `vm`, Linux x86_64, Python 3.13.18, materialx 1.39.6, numpy 2.5.5, Chromium 159.0.8154.112 (SwiftShader). `./run.sh --record`, then `./run.sh` printed OK from an empty `output/`, and again with three cores kept busy. About 3 s with the venv in place, 7 s without.

| Check | Observed |
| --- | --- |
| C1 | Pass. Reopened equal, second write same bytes, all 10 nodes found by Python's XML parser. The document with `high` changed from 0.7 to 0.8 was told apart. |
| C2 | Pass. Largest error 1.2e-8. With `high` at 0.8 the error is 0.14; with uniforms unset the picture is black and the error is 0.8. |
| C3 | **Known fail.** Error 0.99 against a counter-clockwise turn, 1.3e-7 against a clockwise one. The specification for 1.39.6 says "Positive values rotate counter-clockwise" about the incoming vector; the generated code sends (1, 0) towards negative y. |
| C4 | Pass. Texture error 2.5e-7, constant 1.2e-7, length 0. |
| C5 | **Known fail.** 8 of 10 rejected. A misspelt node name and an unknown colour space are accepted with the library loaded. Shader generation raises `LookupError` for both. |
| C6 | Pass. Both material shaders link; essl, glsl, vulkan, wgsl, msl, osl, mdl and slang all return code. |
| C7 | Pass. `swizzle` became `extract`, value 0.6 kept; the comment in the file was dropped. |

Result: **partial**. The recorded facts (`silent`, `validation.facts`, `files`) are in `expected/result.json`.

Contact sheet (`output/run/sheet.png`), read by eye. Row 1: orange and blue vertical stripes from the shader, the same from the formula, their difference times 100000 (almost black), slightly different stripes for the changed value, solid black for unset uniforms. Row 2: the rotated coordinates as colour; the shader's tile differs plainly from the counter-clockwise tile and looks like the clockwise one. Row 3: the 2 x 2 texture converted and its formula agree; the two unconverted ones are visibly paler; last, the converted purple constant. The first texel row uploaded appears at the bottom.

Changes after the first complete run: the `preflight` helper compared colour space names with a list built from the library. That list would have refused the current name `srgb_rec709_scene`, so the helper now tries to generate the shader instead, and a case with that name was added. The case with `acescg` as working space was added at the same time. No check or tolerance changed. Before the first complete run three faults in the fixture's own code were fixed: string ports and ports without a value were sent as numbers, and the MDL generator refuses `shader` as a shader name.

Seen while exploring, not part of the fixture: `baketextures` without a display exits 1 with "Can't open display"; under an Xvfb already on the machine it wrote a 64 x 64 PNG and a document that points to it by absolute path. The picture was not checked. The wheel has no viewer.

The network refused ambientcg.com, so no published texture set was read; the texture cases use documents written here.

Licences: the wheel's `LICENSE` is Apache-2.0. The Linux wheel also carries a copy of libXt 1.1.5 (named in its software list, without a licence file of its own). numpy and Pillow serve the fixture only.

Clean up: remove `output/`.
