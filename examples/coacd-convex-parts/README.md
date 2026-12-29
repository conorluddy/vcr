# CoACD convex collision parts

## Intent and scope

**Claim.** CoACD (Python `coacd` 1.0.14) splits a concave mesh (a cup, a ring, a 3D letter E) into a few convex parts that a physics engine can use as the real shape: a ball drops into the cup, sits in the ring and lands between the prongs of the letter, where one convex hull holds it up on top.

- Judge: this example's own geometry (NumPy and SciPy), exact or closed-form inside tests for each shape, and `@dimforge/rapier3d-compat` 0.21.0, the version `examples/rapier-falling-body` pins. No number that CoACD prints about itself is used.
- Input: three meshes built in `shapes.py`; nothing downloaded or committed. Lengths in metres, z up.
- Excludes: animated or skinned meshes, moving bodies made of parts (mass, inertia), engines other than Rapier, `decimate`, `extrude`, `pca` and `apx_mode="box"`, scanned or artist-made meshes, macOS, Windows, and speed.

## Plan, written before the first run (2026-12-29)

`L` is the longest side of the shape's bounding box. CoACD scales the mesh so that `L` is 2 and compares its concavity with `threshold`, so by its source the default 0.05 should allow a hull to stand off the real surface by at most 0.025 `L`.

| Check | Passes when | Would fail if |
| --- | --- | --- |
| Convex and closed | every part has each edge once in each direction, positive volume, all vertices within 1e-6 `L` of the inner side of every face, and the same volume as SciPy's hull of its points | a part is dented, open, flat or inside out |
| Covers the shape | at least 99.5% of points inside the true shape are in a part, and every point on its surface is within 0.01 `L` of one | a part is missing |
| Leaves the gap empty | no point of the cavity, hole or slots that lies in a part is deeper than 0.025 `L` from the true surface, and at least 80% of that space is free | parts are merged across the gap |
| One hull does not | one hull fills at least 99% of the same space | the shapes were not concave |
| Threshold | part count never rises as the threshold goes 0.02, 0.05, 0.1, 0.2, 0.5 | the setting does something else |
| Repeats | same bytes from separate processes with 1, 2 and 4 threads | the search depends on thread order |
| Scale and position | x1000 and x0.001, far from the origin: same count, same vertices after undoing it (1e-6 `L`) | the threshold depends on units |
| Ball rests | at 1/120 s steps the ball ends within 0.025 `L` of the height worked out by hand, using the parts; with one hull it ends on top instead | the parts do not collide as the shape |

Heights worked out by hand: cup floor 0.1 + ball radius 0.15 = 0.25 (hull 1.15); ring, tube radius 0.12 at 0.5 from the centre, ball radius 0.45: sqrt(0.57^2 - 0.5^2) = 0.2737 (hull 0.57); letter, base 0.2 + ball radius 0.08 = 0.28 (hull 0.88). A 0.2 ball must also fall through the ring.

Wrong input, to show the checks can fail: one hull in place of the parts, a part removed, and a dented part.

Traps to probe, with the outcome recorded whatever it is: an open single-sided cup, inside-out and unwelded meshes, one flipped face, thin walls with `preprocess_mode="on"`, `max_convex_hull` too low, `threshold` above 1, a misspelt mode, `real_metric`, overlap between parts, tiny parts, and where the log goes.

Stop if the wheel does not load or a part cannot become a Rapier collider.

## Observation

Run 2026-12-29 on Linux x86_64 (host `vm`), Python 3.13.18, Node 22.24.0; `coacd` 1.0.14, NumPy 2.5.5, SciPy 1.18.1, Rapier 0.21.0. Command `./run.sh`, about 50 s after the first install. **Result: partial**, two of the planned checks fail and stay in as `KNOWN FAIL`. Measurements are in `output/measured.json`.

| Shape | Parts | True shape covered | Gap filled | Deepest, in `L` | One hull fills |
| --- | --- | --- | --- | --- | --- |
| cup | 28 | 99.98% | 2.7% | 0.0131 | 100% |
| ring | 11 | 100.00% | 6.9% | 0.0228 | 100% |
| letter | 5 | 99.98% | 0.1% | 0.0003 | 100% |

- Every part is closed and convex. Same bytes with 1, 2 and 4 threads.
- **28 parts is not "a few".** A cup cut by hand into a floor and ten wall wedges, measured the same way, needs 11 parts and goes 0.0203 `L` deep, inside the same allowance.
- Parts at threshold 0.05, 0.1, 0.2, 0.5: cup 28, 15, 7, 5; ring 11, 8, 5, 4 (16 at 0.02); letter 5, 5, 5, 1. No part reached deeper into a gap than threshold / 2 x `L`.
- Ball heights over five starting points each: cup 0.2498 to 0.2500 (by hand 0.25), letter 0.2799 (0.28), small ball through the ring -0.8001 (-0.8). One hull holds each ball on top: 1.1499, 0.8799, 0.3199, and 0.5699 for the large ball on the ring.

**KNOWN FAIL, ring.** The large ball rests at 0.3243 to 0.3244, not 0.2737: off by 0.051, against an allowance of 0.031. The allowance was wrong for a slanted contact: a part standing 0.031 off the tube raises this ball to 0.3335. At threshold 0.02 (16 parts) the ball rests at 0.2908 to 0.2912. The check keeps its first form and still fails; the two "no higher than the threshold allows" checks were added after the first run.

**KNOWN FAIL, scale and position.** Four of five cases match. The letter at x0.001, 10 units from the origin, gives 6 parts instead of 5: rounding of about 1e-12 of its size changes the search. Without the offset it matches.

Wrong input: one hull in place of the parts fails the gap check, dropping a part fails the cover check, a dented part fails the convex check.

Traps, all in `expected/result.json`:

- Unwelded triangles, or one flipped triangle, count as not manifold. `auto` then remeshes and everything grows by 0.0055 `L` on each side: 0.55 of a voxel, 1/`preprocess_resolution` of half the length. A 0.01 plate becomes 0.021 thick.
- With one triangle missing, `auto` returns a hollow shell: 23 parts that cover 40% of the solid. `off` covers all of it.
- **It can run for ever.** A valid closed block with a centred slot 4% of its length wide was still running after 6 s (over 45 s by hand). The candidate cuts are 1/21 of the length apart, so none falls inside that slot. Moving the slot onto a candidate, or `mcts_nodes=40`, finishes in about a second. At threshold 0.1 it finishes and the slot is filled. Inside-out input with `off` does not finish either; `auto` turns it the right way.
- The letter at threshold 0.3 is one part with both slots filled, and nothing says so. `max_convex_hull=2` fills 75% of the slots, and is ignored with `merge=False`.
- `threshold=1.5` ends the Python process (SIGABRT); `try` cannot catch it.
- The log, 44 lines for the letter, goes to standard output.

Changes after the first run: cup at threshold 0.02 left out of the sweep (30 s; it gave 53 parts by hand) and the ring scaled only once, to stay under a minute; five starting points per drop instead of one; the narrow-slot cases, after a planned one hung. The same input as a Rapier triangle mesh, added for comparison, rests properly in 19 of 20 drops; in the other the ball fell through the letter.

By hand, not in the fixture: an open single-sided cup gave a shell with `auto` and open or flat parts with `off`; the bundled `coacd` command stops with "trimesh is required" until trimesh is installed.

`output/sheet.png` shows each input, its parts pulled apart, and a cut with the ball at rest: inside the cup, in the ring and in a slot with the parts; on top with one hull. The ball in the ring clears the tube in that cut because it rests on parts elsewhere round the ring.

**Licences.** CoACD is MIT and the wheel carries only that text. Symbols in `lib_coacd.so` and the build files at tag 1.0.14 show that it also contains OpenVDB 8.2.0 and CDT (MPL-2.0), oneTBB (Apache-2.0), Boost (BSL-1.0), spdlog (MIT), nanoflann (BSD), Bullet's hull code (zlib) and QuickHull (public domain). The Linux wheel bundles GCC's `libgomp` (GPL-3.0 with the GCC runtime exception). Passing the wheel on means supplying those notices; the baked parts carry no library code. Rapier is Apache-2.0.

Not covered: macOS and Windows (macOS builds use a different thread backend), moving bodies made of parts, real artist or scanned meshes, `decimate`, `extrude`, `pca`, box mode.
