# Newton cloth bake

## Intent and scope

- Tool: `newton` 1.9.0 (PyPI, 2026-12-10, Newton Developers) on `warp-lang` 1.20.1 (NVIDIA, 2026-12-12), CPU only. NumPy and Pillow are pinned in `requirements.txt`.
- Claim: `SolverVBD` bakes a small cloth on the CPU at exact frame times. It is repeatable, matches formulas where there are formulas, and drapes over a sphere without stretching like rubber or cutting into it.
- Not covered: cables, soft bodies, MPM, other solvers, moving colliders, self-contact with sensible settings, wind, GPU, macOS, speed on real-size garments, and how good the folds look.
- Licences: Newton is Apache-2.0 (`newton-1.9.0.dist-info/licenses/LICENSE.md`), its docs CC-BY-4.0. Warp is Apache-2.0; its wheel bundles LLVM, CUDA and other libraries, with their terms in its own `licenses/` folder.
- Network: PyPI on the first run only. Newton can download assets, but only from its example, USD, URDF and texture helpers, which are not used here; `bake.py` raises if anything opens a socket. No telemetry was found in the source of either package. The kernel cache is `output/warp-cache`.
- Cleanup: remove `output/`.

## Plan

Exploratory runs in a scratch folder came first and chose the settings and limits below. They were written here before this fixture first ran. Every scene is in metres, kilograms and seconds, Z up.

| Scene | Compared with | Limit |
| --- | --- | --- |
| Free fall, 1 s, 10 substeps | `g h^2 n(n+1)/2`, the exact answer of the documented stepping rule (8 mm more than `g t^2 / 2`) | 1 mm |
| Strip swinging from its top edge | a hanging chain's first period, `4 pi / 2.4048 * sqrt(L/g)` = 1.668 s | 2%; no wider than it started, plus 10%; energy up by under 0.1% of `m g L` |
| Strip held at both ends, braked to rest | the catenary of the same length and span | 5 mm; stretch 0.2% |
| 1 m sheet, 24 x 24 cells, dropped on a 0.3 m sphere | geometry | vertices 9 to 11 mm off the sphere at the closest, triangles outside it, edges within 5%, energy up by under 1% of the energy released |
| The same sheet in a second process held to one core | the first bake | same bytes |
| The same sheet at 24 fps x 30 substeps | 60 fps x 12 substeps | same bytes on shared frames |

Energy is recomputed in `check.py` from positions, speeds and the published material law. It leaves out bending and contact energy.

The limits must fail for wrong inputs: too few iterations or substeps, a soft material, and free fall with float rounding made worse on purpose. A second group records careless settings that Newton accepts without an error.

2.4048 (the first zero of J0) is typed from memory; the swing's start shape uses the same number with a J0 series in `bake.py`.

## Observation

2026-12-29, Linux x86_64, Python 3.13, four cores shared with other work. **Pass.** Measurements are in ignored `output/measured.json`.

| Check | Observed | Wrong input | Observed |
| --- | --- | --- | --- |
| Free fall | 0.66 mm off | 100 substeps; starting 100 m up | 92 mm off; 589 mm off |
| Swing period | 1.677 s, 0.54% off | the default 10 iterations | 22% off |
| Swing width and energy | 20 mm, no wider than its start; +0.002% | the same | 215 mm wide; +1.4% |
| Catenary | 2.1 mm off, 0.08% stretch | 4 substeps with 5 iterations; `tri_ke` 10 | 15 mm, 3.0%; 27 mm, 4.0% |
| Drape | closest vertex 9.4 mm, triangles 8.5 mm, edges +1.8%, no energy climb | 2 substeps, 10 iterations | 6.7 mm inside the sphere, edges +12.7%, energy climbs |
| Second process, one core | same bytes | | |
| 24 and 60 fps | same bytes on 11 shared frames | | |

**Why free fall drifts.** The solver works out speed from the difference of two 32-bit positions. A shorter step or a larger coordinate leaves fewer digits in that difference, so more substeps made the fall worse, not better.

**Why the strip swings by itself.** Ten iterations do not finish solving a cloth this stiff. The leftover error pushes it sideways, and it gains energy. Forty iterations stop that.

**Accepted without an error** (all in `expected/result.json`): raising `tri_ke` 1000 times leaves a strip 3.5% too long; `tri_drag` and `tri_lift` change nothing; default bending holds the sheet out like a board; the default particle radius (0.1 m) overlaps the sphere at the start and throws the sheet up; the default self-contact margin (0.2 m) blows a 1 m sheet to 3 m wide in one frame; without `collide()` the sheet passes through the sphere. A missing `color()` does raise.

**Folds do not converge.** 8 and 12 substeps differ by 10 mm at frame 10 and 131 mm at frame 30. Both pass the limits. The folds are one plausible answer, not the answer.

**Speed.** 625 vertices, 12 substeps and 20 iterations took about 0.3 s a frame on one core. Warp compiled the kernels in 47 to 77 s on first use. Outside this fixture, one MPM test with 8,000 particles took 0.1 to 0.4 s a step after 23 s of compiling; nothing about its result was checked.

**Changed after the first run.** At 8 substeps the drape's energy climbed by 0.996% against a limit of 1%. That was too close, so the drape now uses 12 substeps, where it does not climb; the limit stayed. The 24 fps bake moved from 20 to 30 substeps to match, the drape went from 60 to 50 frames, and 8 substeps became the fold comparison. In the drawing, the sphere's faces are sorted 6 cm further back, because they showed through the cloth as grey specks.

**Inspection** of `output/sheet.png`: a flat red sheet lands on a grey sphere, buckles along one diagonal, then wraps it with four hanging corners and facet-sized folds. Nothing pokes through. The dark strip stays within its narrow swing while the 10-iteration strip fans out. The cloth lies on the blue catenary and the soft one sags below it.
