---
name: rebound
description: Bake per-frame positions of orbits, planetary systems, three-body motion and massless rings with REBOUND (Python). Load once REBOUND is chosen; head-on collisions hang, and WHFast can be wrong without a warning.
---

# REBOUND

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Gravity between bodies, read at exact frame times and baked for any renderer (GEN-PURE-TIME). It returns positions; you draw them.
- Evidence is **partial**: 5.2.5, Linux x86_64. Orbits, four planets, the figure-eight and a 300-particle ring were within 0.001 px of independent solutions at 1920x1080. A chaotic three-body run missed 0.25 px at its end.
- One planet on a fixed ellipse needs only Kepler's equation. Contact and rigid bodies: `rapier` or `pymunk`.

## Capability map
| Area ([docs](https://rebound.hanno-rein.de/)) | VCR |
| --- | --- |
| IAS15 (default), orbital elements, units, massless particles | tested |
| WHFast, MERCURIUS, TRACE; merging | failure cases only |
| Other integrators, shearing sheet, tree gravity, archives, viewer | untested |

## Install and doctor
```sh
python3 -m venv .venv && .venv/bin/pip install rebound==5.2.5 numpy==2.5.5
.venv/bin/python -c "import rebound; print(rebound.__version__)"
```
`vcr doctor` does not check it. REBOUND is GPL-3.0; the example README quotes what its licence says about output.

## Smoke test
```sh
cd examples/rebound-orbit-bake && ./run.sh
# expect: OK: rebound-orbit-bake
```
It prints `KNOWN FAIL: pythagorean` first.

## Recipe
```python
import numpy as np, rebound
sim = rebound.Simulation()            # IAS15, G = 1
sim.units = ("yr", "AU", "Msun")      # before any particle; sets G
sim.add(m=1.0, name="star")
sim.add(m=2e-3, a=1.0, e=0.05, omega=0.3, M=0.0, name="p1")  # radians
sim.move_to_com()
frames = []
for i in range(241):
    sim.integrate(i * 1.2 / 24)       # 1.2 years per second at 24 fps
    xyz = np.zeros((sim.N, 3))
    sim.serialize_particle_data(xyz=xyz)
    frames.append(xyz)
```
- Bake once, save, and draw from the file. 24 and 60 fps bakes agreed to far below a pixel but not byte for byte.
- Ring: add planet and moon, then particles with no `m` and `primary=sim.particles["planet"]`; set `sim.N_active = 2`.
- Random angles (`M="uniform"`): set `sim.rand_seed` first (GEN-SEEDED-PRNG).

## Silent mistakes
| Input | Result |
| --- | --- |
| Head-on fall, collisions off or `r` left at 0 | `integrate` never returns |
| Two bodies at one point | NaN, no warning |
| WHFast in a close encounter | 1233 px off; 32 px with a tiny step |
| WHFast, long `dt`, jumping to a time | 78 px off, yet fine frame by frame |
| Degrees, or G left at 1 with years | over 800 px off |
| No `move_to_com()` | the system drifts out of frame |
| `exact_finish_time=0` | stops late, 20 px off |
| Ring particle without `primary` | 1.2 px off |

- Stay on IAS15 unless it is too slow.
- Collisions need `sim.collision = "direct"`, `sim.collision_resolve = "merge"` and a radius `r` on each body. Merging shifts later indices, so look bodies up by `name`.
- In chaotic systems the end depends on the frame rate: 0.13 px off at 24 fps, 1.78 at 30. Bake at one rate and reuse it.
- `sim.add("Earth")` queries NASA for today's date (GEN-NO-WALLCLOCK). Type values in.

## Troubleshooting
- `Collision` raised: no `collision_resolve` was set.
- `AttributeError` on `units`: set them before adding particles.
- `Possible convergence issue` from WHFast: check for NaN; use IAS15.

## Official docs
- [Documentation](https://rebound.hanno-rein.de/)
- [5.2.5 on PyPI](https://pypi.org/project/rebound/5.2.5/)
