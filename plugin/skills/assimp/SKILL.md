---
name: assimp
description: Convert OBJ, DAE, FBX, 3DS or PLY models to GLB with the assimp CLI for a three.js scene, without Blender. Load before converting, because it exits 0 on wrong colours, FBX scale and missing textures.
---

# Assimp

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One command from an older format to GLB. On small hand-written models, shape, winding, normals, UVs, names, Z-up correction, animation timing and two-bone skins were right (Linux x86_64, 6.0.6, ASCII FBX).
- Untested: binary FBX, files from real applications, morph targets, PBR materials, macOS.
- Already glTF: [gltf-transform](../gltf-transform/SKILL.md). Rigs that must survive exactly: check in [Blender](../blender-background/SKILL.md).

## Silent failures (all exit 0)
- **Colours come out too light, in every format.** Source sRGB 0.8 0.4 0.2 is stored as linear; it should be 0.604 0.133 0.033. Fix it below. Textures are fine.
- **FBX stays in file units**: a 0.34 m prop came out 34 m tall. Pass `-gs`.
- **Textures are not embedded.** The GLB keeps the relative path, so ship the texture folder beside it.
- **A node at exactly (1,1,1) moves to the origin** if the file has an animation (seen in a DAE). Moving it slightly in the source should avoid this (untested).
- **More than four bone influences** leave weights that do not add up to 1. Pass `-lbw`.
- **A truncated OBJ** gave 12 of 36 triangles. A missing MTL gives grey 0.6 parts.
- **`-fglb` writes glTF 1.0**, which GLTFLoader refuses. Leave it out or use `-fglb2`.

## Capability map
- `export`: tested for the five formats to GLB.
- `info`, `extract`, `dump`, `listext`, `listexport`, and the other importers and exporters: documented, untested. [Formats](https://github.com/assimp/assimp/blob/v6.0.6/doc/Fileformats.md), [CLI source](https://github.com/assimp/assimp/tree/v6.0.6/tools/assimp_cmd).

## Install and doctor
```text
brew install assimp   # macOS, untested
assimp version        # prints only "Version 6.0", without the patch number
vcr doctor
```
On Linux the fixture's `build.sh` compiles 6.0.6 from the pinned source.

## Smoke test
```text
vcr example create assimp-convert-check
cd examples/assimp-convert-check && pnpm install && ./run.sh
# expect: assimp-convert-check: OK
```
It prints KNOWN FAIL lines for the problems above.

## Recipes
```bash
assimp export prop.obj prop.glb          # DAE, 3DS and PLY alike
assimp export prop.fbx prop.glb -gs      # FBX: metres
assimp export hero.dae hero.glb -lbw     # at most four influences
```
After loading in three.js, restore solid colours once per material:
```js
const [r, g, b] = material.color.toArray();
material.color.setRGB(r, g, b, THREE.SRGBColorSpace);
```
PLY vertex colours have the same error; correcting them is untested.

Then check the result: compare bounds with a known size, count triangles, look for `uri` in the GLB's images, and render it once.

## Troubleshooting
- Exit 10: the input is missing or unreadable (empty, garbage, truncated DAE or FBX). Exit 11: the output folder does not exist.
- An empty render from an FBX: the camera is inside a model 100 times too big; use `-gs`.
- Building with few formats fails to link: keep the ASSBIN and ASSXML exporters on.

## Official docs
- [Assimp 6.0.6](https://github.com/assimp/assimp/tree/v6.0.6), [documentation](https://the-asset-importer-lib-documentation.readthedocs.io/)
