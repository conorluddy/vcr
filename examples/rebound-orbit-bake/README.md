# Orbits and gravitating systems baked with REBOUND

REBOUND integrates bodies pulling on each other. This fixture asks whether the positions it gives are right enough to draw, land on the frame times asked for, and repeat.

## Plan (written before the first run)

**Claim.** With REBOUND 5.2.5 and its default IAS15 integrator, positions baked per frame for two-body orbits, a planetary system, periodic and chaotic three-body motion and a massless ring stay within a quarter of a pixel of independent solutions at a stated 1920x1080 scale, for a 10-second clip, at exactly the requested times, with the same bytes from a second process.

**The limit.** 0.25 px, about the smallest shift that antialiasing shows. Conservation limits follow from it: a relative energy error `d` moves a planet along its orbit by about `1.5 * d * radians travelled * radius in px`, so for 75 radians at 462 px, 0.25 px needs `d` below 4.8e-6. The limit used is 1e-6. Drawn centres are measured from PNG pixels, so they get 0.5 px.

**References.** `reference.py` never imports REBOUND: a Kepler solver, a numpy force law with SciPy 1.18.1's DOP853 at relative tolerance 1e-13, numpy energy and angular momentum, and published starting values.

| Check | Pass when |
| --- | --- |
| `kepler` | star and planet, e = 0, 0.3, 0.6, 0.9 and 0.97, inclined, mass ratio up to 0.5, 10 orbits in 240 frames, 400 px per semi-major axis: 0.25 px in x, y and z |
| `units` | with `('yr','AU','Msun')`, G within 1e-6 of the value from the IAU solar mass parameter, and 10 years of Earth within 0.25 px of Kepler |
| `planets` | star and four heavy planets, 12 years, 110 px per AU: 0.25 px of DOP853 |
| `conserve` | the same run: energy and angular momentum within 1e-6 relative, total momentum moves the picture under 0.25 px |
| `figure-eight` | published starting values: every body back at its start after the published period, and each body on the path of the next a third of a period later, 400 px per unit, 0.25 px |
| `pythagorean` | the 3-4-5 problem to t = 70, with near-collisions, 60 px per unit: 0.25 px of DOP853, and the lightest body is the one thrown out |
| `ring` | 300 massless particles and a moon, 0.25 px of DOP853 |
| `frame-times` | `sim.t` equals the requested time, bit for bit; bakes at 24, 25, 30 and 60 fps agree within 0.25 px at shared times; so do times asked for in shuffled order |
| `drawn` | body centres measured from the PNGs within 0.5 px of the references |
| `repeat` | same positions and same frames, byte for byte, from a second process drawing in reverse |
| `offline` | no socket call or name lookup in any of it |

**Wrong inputs that must be rejected** by the same comparisons: degrees given as radians, G left at 1 with times in years, `exact_finish_time=0`, WHFast with a step that is too long, planet mass left out.

**Traps to record**: 24 against 60 fps bakes, default G and `dt`, WHFast step size, close encounters under WHFast, centre-of-mass drift, massless particles, collisions off by default, zero radii, particle order after a merge, unseeded random elements, misspelt settings, names that go to the network.

**Not covered**: real ephemerides, shearing boxes, tree gravity, granular rings, general relativity, REBOUNDx, long-term stability, archives, the built-in viewer, macOS, a finished movie.

**Stop**: if the references disagree with each other or with published values, stop.

Run `./run.sh`; look at `output/contact.png`.

## Observation (2026-12-29)

Result: **partial**. One planned check fails: the last part of the 3-4-5 problem. Python 3.13.18, Linux x86_64, no browser.

| Check | Observed |
| --- | --- |
| `kepler` | every eccentricity within 2e-10 px |
| `units` | G 39.4769264, 2e-10 relative from the IAU value; Earth within 3e-6 px after 10 years |
| `planets` | 8e-7 px; the DOP853 reference agrees with a looser run of itself to 4e-8 px |
| `conserve` | energy 1.6e-11, angular momentum 3e-16, centre of mass still |
| `figure-eight` | back at the start within 1.5e-5 px, one shared path within 8e-6 px |
| `pythagorean` | **KNOWN FAIL**: 4.02 px from DOP853 at t = 70; the lightest body is thrown out, as published |
| `pythagorean-to-55` | added after the first run: within 0.006 px of a 34-digit series at 24, 25, 30 and 60 fps |
| `ring` | 300 particles within 0.001 px; the moon moves some of them by hundreds of px |
| `frame-times` | every stop bit for bit; other rates, shuffled order and one jump within 4e-11 px |
| `drawn` | 240 planet, 144 figure-eight and 3909 ring centres within 0.05 px |
| `repeat` | 124 of 124 files identical: 120 frames, 3 position files and a network record |
| `offline` | no socket call or lookup; the whole run also passed once in a network namespace with no interfaces |

**Why the 3-4-5 check fails.** The system is chaotic, and near-collisions multiply rounding errors. `taylor.py` solves it again with Taylor series in 34-digit decimals (run at 40 digits it moved by 2e-5 px). Against that, DOP853 is the worse of the two, 4.15 px off at t = 70. REBOUND is not within the limit either, except by luck: 0.13 px at 24 fps, 0.66 at 25, 1.78 at 30 and 1.28 at 60. Stopping at different frame times changes the last digits, and the chaos magnifies them. Up to t = 55, before the last close pass, every rate is fine.

**Changes after the first run.** `taylor.py` and `pythagorean-to-55` were added for the failure above; no limit changed. `drawn` first failed because ring particles thrown past the edge of the frame were being measured; bodies cut by the edge are now skipped, along with those within 6 px of another. The ring is baked once per frame, not ten times, to save time.

**Wrong inputs**, px from DOP853 (limit 0.25): degrees as radians 813; G left at 1 with years 856; planet masses left out 105; no `move_to_com()` 13.4; `exact_finish_time=0` 20.1; WHFast with a 0.5-year step in one jump 78. Drawing each frame a tenth of a frame early made `run.sh` exit 1, with centres 2.3 to 5.3 px off.

Traps:

- **Head-on collisions never return.** Collisions are off by default. Two bodies falling straight at each other stopped the clock: `integrate` had not returned after 3 s. The same happens with `collision="direct"` if the radii are left at 0.
- With collisions on and no resolver, the first contact raises `Collision`. With `"merge"` the merged body is gone and later indices move down one: `A, B, C` became `A, C`.
- Two bodies at the same point give NaN, with no error or warning.
- WHFast in a close encounter (0.029 apart) was 1233 px off with a step of 0.05 and still 32 px off with 0.001, with no warning. IAS15 was right, MERCURIUS 0.13 px, TRACE 0.60 px.
- WHFast on the figure-eight gives NaN positions and only a warning.
- WHFast's error depends on how the time is reached. Stopping at each frame shortens its steps, so a 0.5-year `dt` was 0.012 px off frame by frame and 78 px off when jumping straight to the last frame.
- `dt` stays at 0.001 whatever units are set.
- Without `move_to_com()`, a star with a half-mass companion drifted 4224 px in 10 orbits.
- Elements are about the centre of mass of what is already there. A ring particle added after the moon without `primary=` sits 1.2 px off.
- `M="uniform"` differs between processes unless `sim.rand_seed` is set first.
- Bakes at 24 and 60 fps agree to 4e-11 px in the planetary system but are not the same bytes.
- `sim.add("Earth")` contacts NASA's Horizons service, and its source uses today's date if none is given. Refused, it raised `RuntimeError`.
- These raise errors: a misspelt integrator, a misspelt setting, and units set after a particle.

**Licences**, from the installed files. REBOUND's wheel ships the GPL version 3 text. Its metadata says GPL-3.0-only; its source headers say "either version 3 of the License, or (at your option) any later version". On output, the licence text says: "The output from running a covered work is covered by this License only if the output, given its content, constitutes a covered work." Take advice if you plan to ship REBOUND or code that imports it. The project's README asks for a citation in scientific publications (`sim.cite()`) and does not accept AI-generated issues, pull requests or code, while saying AI assistants may be used for your own work. REBOUND has no Python dependencies. The checks also use NumPy and SciPy (BSD-3-Clause, bundling GCC runtime libraries under GPL-3.0 with the runtime exception; SciPy also bundles libquadmath, LGPL-2.1) and Pillow (MIT-CMU).

Contact sheet (`output/contact.png`), opened: four coloured planets with fading trails round a yellow star; three bodies chasing each other on one figure-eight; and a speckled ring round a pale planet, with clumps and strays where the moon has disturbed it.

The run takes about 40 s on a busy four-core machine, after the packages are installed. Not established: anything under "Not covered", and other systems. The figure-eight starting values and the 3-4-5 outcome were typed from memory of the published papers, not read from them; the figure-eight closing on itself is the check on its digits.
