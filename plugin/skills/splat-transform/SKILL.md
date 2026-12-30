---
name: splat-transform
description: PlayCanvas splat-transform CLI for translating, scaling, filtering and converting Gaussian splat files (PLY, compressed PLY, SOG). Load when a splat asset must be cleaned or converted before a renderer loads it; use gltf-transform or trimesh for meshes and spark-splats to render.
---

# splat-transform

`vcr` below means `node <plugin-root>/cli/vcr.mjs`; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits

- Scripted clean-up and conversion of Gaussian splats, where mesh tools would drop the splat data: move, scale, drop low-opacity splats, write a smaller format.
- Evidence covers splat-transform 3.12.0 on macOS arm64 and one generated 100-splat PLY: translate, uniform scale and an opacity filter, written as PLY, compressed PLY and SOG and read back by count and bounds (`examples/splat-transform-frame-convert`).
- Untested: rotation, box and sphere filters, decimation, LOD, real captures, the other formats in `--help`, the library API, and how an output looks in a renderer.
- It does not render (`spark-splats`) and is not a mesh tool (`gltf-transform`, `trimesh`).

## Capability map

From `splat-transform --help` (3.12.0) and the [README](https://github.com/playcanvas/splat-transform).

| Area | Flags | In the fixture |
| --- | --- | --- |
| Move and scale | `-t x,y,z`, `-s factor`, `-r x,y,z` | `-t`, `-s`; `-r` untested |
| Filters | `-V name,cmp,value`, `-B`, `-S`, `-N`, `-H`, `-F`, `-C` | `-V opacity,gt,0.5` |
| Outputs | `.ply`, `.compressed.ply`, `.sog`, `.spz`, `.glb`, `.csv`, `.html`, `null` | the first three |
| Read-back | `--stats json`, `--info json` | `--stats json` |
| Simplify | `-d`, `--decimate-adaptive`, `-l` | untested |
| GPU | `-g n|cpu`, `--list-gpus` | `--gpu cpu` for SOG |

## Install and doctor

Project-local, exact pin; no global install:

```sh
pnpm add @playcanvas/splat-transform@3.12.0
node_modules/.bin/splat-transform --version
```

`vcr doctor` does not check per-project packages; `vcr tools info splat-transform` reads the project's own.

## Smoke test

```sh
vcr example create splat-transform-frame-convert
cd examples/splat-transform-frame-convert && ./run.sh
# expect: splat-transform-frame-convert: OK (splat-transform 3.12.0, node v22.19.0, sog rerun byte-identical: true, not gated)
```

The Node version in that line is whichever ran.

## The PLY frame

**`-t x,y,z` moves a PLY by (−x, −y, +z) in the file's own coordinates.** The tool works in its own frame and treats PLY space as that frame turned 180° about Z (`Transform.PLY = fromEulers(0, 0, 180)` in the shipped source). Uniform scale is unaffected.

- The first fixture predicted bounds in file axes and missed by 40 units (`examples/splat-transform-convert`, recorded fail).
- The rule is read from source, not from documentation. Check it after an upgrade with one single-axis run:

```sh
splat-transform in.ply -t 1,0,0 out.ply
splat-transform out.ply --stats json null   # x min and max should each drop by 1
```

## Recipe

```sh
splat-transform in.ply -t 10,-2,0.5 -s 2 -V opacity,gt,0.5 out.ply
splat-transform in.ply -t 10,-2,0.5 -s 2 -V opacity,gt,0.5 out.compressed.ply
splat-transform --gpu cpu in.ply -t 10,-2,0.5 -s 2 -V opacity,gt,0.5 out.sog
splat-transform out.sog --stats json null   # numGaussians, then per-column min and max
```

- Actions run in order: here the translation happens before the scale, so file x becomes (x − 10) × 2.
- `-V opacity` compares linear opacity, per the README; `opacity_raw` compares the stored logit. The fixture cannot tell the two apart (0.9 and 0.2 fall on the same sides of 0.5 either way).
- Always read the result back. Count and bounds matched the prediction exactly in all three formats.

## Reproducible bytes

PLY and compressed PLY were byte-identical across runs. SOG was too, in every run of the fixture, but the fixture does not gate on it: the SOG writer's k-means code calls `Math.random`, and 60 splats may never reach it. Do not rely on SOG hashes for a large scene without a rerun check (`FX-DETERMINISM`).

## Troubleshooting

- Bounds off by a sign in x and y: the PLY frame, above.
- SOG needs a GPU device: `--gpu cpu` worked with no native WebGPU module installed.
- Output exists: add `-w`.

## Official docs

- [splat-transform](https://github.com/playcanvas/splat-transform) and its [releases](https://github.com/playcanvas/splat-transform/releases); 3.12.0 ran.
- Licence: MIT (the package's `LICENSE` and `package.json`).
