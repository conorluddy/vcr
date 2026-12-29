---
name: coacd
description: Use Python CoACD to split a concave mesh (cup, ring, 3D letter) into convex collision parts for Rapier or another physics engine. Load when one convex hull makes objects float or miss gaps. Tested on Linux x86_64.
---

# CoACD

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Bake a still collider once and load the parts as JSON. Never render them.
- Result is partial: a ball in the ring sat 0.051 too high at the default threshold.
- Convex shapes: use the engine's own colliders.
- Untested: macOS, Windows, moving bodies, artist meshes, Jolt.

## Check these first
`L` is the longest side of the mesh.
- **It can hang.** A valid block with a slot 4% of `L` wide was still running at the 6 s limit, where others finish in about 1 s: cuts are tried every `L`/(`mcts_nodes`+1) and all missed the slot. `mcts_nodes=40` fixed it. Run it in a subprocess with a timeout.
- **Weld first.** Unwelded triangles (STL, hard-edged GLB) or one flipped face make `auto` remesh: 0.0055 `L` bigger on every side, so a 0.01 plate became 0.021.
- **Close holes first.** With one triangle missing, `auto` returned a hollow shell covering 40% of the solid. `preprocess_mode="off"` covered it, but hangs on inside-out input.
- **Gaps fill silently.** Parts reach up to `threshold`/2 x `L` into a gap. At 0.3 the letter became one part, slots filled.
- `max_convex_hull` overrides the threshold: 2 filled 75% of the letter's slots. `merge=False` ignores it.
- `threshold` above 1 aborts Python; `try` cannot catch it.
- A misspelt `preprocess_mode` acts as `auto`.

## Capability map
[README](https://github.com/SarahWeiii/CoACD/blob/1.0.14/README.md). Tested: `Mesh`, `run_coacd`, `set_log_level`, `threshold`, `preprocess_mode`, `max_convex_hull`, `mcts_nodes`, `seed`. Untested: `decimate`, `extrude`, `pca`, `apx_mode="box"`, Unity.

## Install and doctor
```sh
python3 -m venv output/venv
output/venv/bin/pip install coacd==1.0.14 numpy==2.5.5
pnpm add @dimforge/rapier3d-compat@0.21.0
vcr doctor
```
The `coacd` command also needs trimesh.

## Smoke test
```sh
vcr example create coacd-convex-parts
cd examples/coacd-convex-parts && ./run.sh
# expect: coacd-convex-parts: OK
```

## Recipe
```python
import json, coacd
coacd.set_log_level("off")  # the log goes to standard output
parts = coacd.run_coacd(coacd.Mesh(vertices, faces), threshold=0.05, seed=0)
json.dump([v.tolist() for v, _ in parts], open("parts.json", "w"))
```
```js
for (const part of parts)
  world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(part.flat())));
```
- Parts at 0.05, 0.1, 0.2, 0.5: cup 28, 15, 7, 5; ring 11, 8, 5, 4. A cup cut by hand needs 11, so build simple shapes yourself.
- Slanted contacts magnify the error. Ring ball, by hand 0.2737: 0.3243 at 0.05, 0.2908 at 0.02.
- Same seed: same bytes with 1, 2 and 4 threads. Another seed, or moving a tiny mesh off the origin, changed the parts. Keep the JSON as the source asset.
- `real_metric=True` takes metres: a 1 cm letter became one part.

## Troubleshooting
- Ball rests on top of the opening: the gap was filled. Lower `threshold`, remove `max_convex_hull`.
- Parts larger than the mesh: it was remeshed. Weld it.
- Redistributing: the wheel holds OpenVDB and CDT (MPL-2.0) and, on Linux, libgomp, with only the MIT text.

## Official docs
- [Repository](https://github.com/SarahWeiii/CoACD)
- [Rapier colliders](https://rapier.rs/docs/user_guides/javascript/colliders/)
