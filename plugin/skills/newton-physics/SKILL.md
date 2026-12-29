---
name: newton-physics
description: Bake cloth to per-frame vertex positions on the CPU with Newton (Python, on Warp). Load once Newton is chosen; its defaults can stretch, explode or swing cloth without an error.
---

# Newton

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Cloth draped, hung or dropped, baked once and drawn elsewhere. Newton returns positions; you draw them.
- Tested: `SolverVBD`, 1.9.0, Linux x86_64, CPU. About 0.3 s a frame for 625 vertices on one core.
- Folds are plausible, not converged: 8 and 12 substeps differ by 131 mm at frame 30. Bake once and keep the file.
- Rigid bodies only: `rapier`. Liquids: `splishsplash`. Your own kernels: `nvidia-warp`.

## Capability map
| Area ([docs](https://newton-physics.github.io/newton/stable/)) | VCR |
| --- | --- |
| `SolverVBD` cloth, pinned vertices, fixed sphere | tested |
| Self-contact | failure case only |
| Cables, soft bodies, MPM, XPBD, Style3D, MuJoCo, USD import, viewers | untested |

## Install and doctor
```sh
python3 -m venv .venv && .venv/bin/pip install newton==1.9.0 warp-lang==1.20.1 numpy==2.5.5
.venv/bin/python -c "import newton; print(newton.__version__)"
```
`vcr doctor` does not check it. The `examples` extra is not needed.

## Smoke test
```sh
cd examples/newton-cloth-bake && ./run.sh
# expect: OK: newton-cloth-bake
```
The first run also compiles kernels, about a minute.

## Silent mistakes
| Input | Result |
| --- | --- |
| Default 10 iterations, stiff strip | a 20 mm swing grows to 215 mm |
| `tri_ke` raised 1000 times, too few iterations | still 3.5% too long |
| 100 substeps instead of 10 | free fall 92 mm off after 1 s |
| Scene 100 m from the origin | 589 mm off |
| Default self-contact margin (0.2 m) | 1 m sheet 3 m wide in one frame |
| Default `particle_radius` (0.1 m) near a collider | sheet thrown up |
| Default `edge_ke` | sheet stiff as a board |
| `tri_drag`, `tri_lift` | ignored by `SolverVBD` |
| No `collide()` before `step()` | falls through the sphere |

## Recipe
```python
import newton, numpy as np, warp as wp
wp.config.kernel_cache_dir = "output/warp-cache"
n, cell = 24, 1 / 24                      # metres, kilograms, Z up
b = newton.ModelBuilder()
b.add_cloth_grid(pos=wp.vec3(-.5, -.5, .32), rot=wp.quat_identity(),
    vel=wp.vec3(0, 0, 0), dim_x=n, dim_y=n, cell_x=cell, cell_y=cell,
    mass=0.2 * cell**2,                   # per vertex, not per sheet
    tri_ke=500, tri_ka=500, tri_kd=.05, edge_ke=1e-4, particle_radius=.01)
b.add_shape_sphere(-1, radius=0.3)
b.color(include_bending=True)             # before finalize
model = b.finalize(device="cpu")
model.soft_contact_kd, model.soft_contact_mu = 0.1, 0.3
solver = newton.solvers.SolverVBD(model, iterations=20)
pipe = newton.CollisionPipeline(model); contacts = pipe.contacts()
s0, s1, control = model.state(), model.state(), model.control()
frames = [s0.particle_q.numpy().copy()]
for _ in range(50):
    for _ in range(12):
        s0.clear_forces(); pipe.collide(s0, contacts)
        solver.step(s0, s1, control, contacts, 1 / 60 / 12)
        s0, s1 = s1, s0
    frames.append(s0.particle_q.numpy().copy())
np.save("output/cloth.npy", np.array(frames))
```
- Pin a vertex: `b.particle_mass[i] = 0` before `finalize`.
- Keep fps x substeps equal and shared frames are the same bytes (60 x 12, 24 x 30). Reruns also match (GEN-PURE-TIME).
- Measure edge lengths and swing width on every bake. If they grow, raise iterations before stiffness.

## Troubleshooting
- `particle_color_groups is empty`: call `color()` before `finalize()`.
- CUDA warning on a CPU machine: harmless.

## Official docs
- [VBD tuning](https://newton-physics.github.io/newton/stable/concepts/simulation_tuning_vbd.html), [1.9.0 on PyPI](https://pypi.org/project/newton/1.9.0/)
