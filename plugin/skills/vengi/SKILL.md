---
name: vengi
description: Convert a MagicaVoxel .vox model or scene to GLB for three.js, or a mesh to voxels, with the vengi-voxconvert CLI. Load before converting, because the default GLB is too dark, faces away and can lose parts beside glass. VCR evidence is small models on Linux x86_64.
---

# vengi voxconvert

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- `.vox` to GLB: shape, size, scene placement and palette were exact with the recipe below (evidence: partial).
- Voxels written in code as SVG: `heerich`. Turning pixel art: `ply2d`. Mesh in, mesh out: `gltf-transform`.

Wrong in 0.7.1 with exit code 0:
- **Default colours are too dark:** texture and vertex colours are both written, and viewers multiply them (green 40,160,70 showed as 11,129,35). Turn vertex colours off, not the texture: vertex colours alone come out too light.
- **The model faces away** (front at -Z). It is not mirrored.
- **Glass:** if a model has a transparent voxel, its opaque part is in the file but in no scene, so only the glass is drawn.
- **A cut-off `.vox` converts:** one gave 30 of 55 voxels, all white. Compare the voxel count or look.
- **A misspelt option exits 0 and writes nothing; a misspelt `-set` name is ignored.** Check that the output exists and is new.
- Hidden copies are exported.

## Capability map
[Usage](https://github.com/vengi-voxel/vengi/blob/v0.7.1/docs/voxconvert/Usage.md), [settings](https://github.com/vengi-voxel/vengi/blob/v0.7.1/docs/Configuration.md), [formats](https://github.com/vengi-voxel/vengi/blob/v0.7.1/docs/Formats.md).
- Tested: `.vox` to GLB, OBJ and GLB to `.vox`, `--rotate`, `--mirror`, `--merge`, `--scale`, mesh modes.
- Untested: other formats, `--script`, `--split`, `--crop`, palettes, animation, `--osm-*` (downloads map data).

## Install and doctor
`vcr doctor` does not check it. The 0.7.1 Linux `.deb` needs glibc 2.43 (Ubuntu 26.04); on older systems the example's `build.sh` compiles the CLI alone. macOS: the release dmg, untested.

## Smoke test
```sh
examples/vengi-voxconvert-glb/run.sh
# expect: vengi-voxconvert-glb: OK
```
The first run builds the tool (19 minutes on a busy machine). It prints 12 KNOWN FAIL lines.

## Recipe
```sh
rm -f model.glb
HOME="$PWD/output/home" vengi-voxconvert -set voxformat_withcolor false \
  --input model.vox --output model.glb --rotate y:180
test -s model.glb
```
- three.js then matched boxes drawn from the grid (0.034% of pixels differ). Check brand colours against `ART-BRD-01`.
- One voxel is one unit. A lone model is centred on the origin, height included. `voxformat_scale` does not change the GLB; scale in three.js.
- Leave hidden copies out: `-set voxformat_savevisibleonly true`. `--merge` also drops them.
- Leave `voxformat_mvapplytransform` on: off, a turned copy moved one voxel.
- Glass: add the lost nodes after loading (untested inside groups), or use `-set voxformat_meshmode 3`, which draws everything opaque.
```js
const { scene, parser } = await new GLTFLoader().loadAsync("model.glb");
const { scenes, nodes } = parser.json;
const used = new Set([...scenes, ...nodes].flatMap((n) => n.nodes ?? n.children ?? []));
for (let i = 0; i < nodes.length; i++) if (!used.has(i)) scene.add(await parser.getDependency("node", i));
```

Mesh to voxels: a 10x6x4 box gave 240 voxels, black inside. A sphere came out 18% too large. `voxformat_voxelizemode 1` gave 385 for the box. A GLB `baseColorFactor` is read too dark; use a texture. `voxformat_voxelsize 20` sets the longest side.

## Troubleshooting
- Dark dots along edges: merged faces meet mid-edge. `voxformat_mergequads false` did not help.
- Files in the home folder: settings and a log; set `HOME`. `-set` values are not kept.
- "already exists": add `--force`.

## Official docs
- [Repository](https://github.com/vengi-voxel/vengi), [0.7.1](https://github.com/vengi-voxel/vengi/releases/tag/v0.7.1)
