# Constant-speed marker along SVG paths with svgpathtools

## Intent and scope

- **Claim:** from an SVG path or file, svgpathtools gives the path's length and the point and tangent at any distance, so a marker moves along the path at constant speed.
- **Not covered:** cusps, smoothing, area, curvature, `SaxDocument`, writing SVG back, self-intersection, overlapping curves, a rendered movie, macOS.
- **Sources and licences** (read from the installed wheels, 2026-12-28): [svgpathtools](https://github.com/mathandy/svgpathtools) 1.8.0, MIT; svgwrite 1.4.3, MIT; NumPy 2.6.0, BSD-3-Clause; SciPy 1.18.1, BSD-3-Clause. The SciPy and NumPy Linux wheels also bundle compiled libraries: SciPy's licence file lists the GCC runtime (GPL-3.0 with the runtime exception) and libquadmath (LGPL-2.1-or-later).
- **Environment:** Linux x86_64 cloud VM, Python 3.12 venv in `output/venv`, Chromium through Playwright.
- **Input:** `cases.json` and `artwork.svg`, both written for this fixture. `cases.json` holds each `d` string and, worked out by hand, the absolute segments it stands for.
- **Side effects:** writes only the ignored `output/` in this directory.

## Plan, before running

Short probes of the library came before this plan, to find which inputs raise errors and which are silently wrong. Tolerances were fixed before anything was compared with Chromium.

Two judges. `reference.py` integrates the hand-written absolute segments with Gauss-Legendre quadrature and shares no code with svgpathtools or SciPy. Chromium answers `getTotalLength` and `getPointAtLength` for the original `d` string with its coordinates multiplied by 100, because it flattens curves; its answer at the original size is measured and not judged.

1. **Length** of 11 paths: within 1e-6 units of the reference, within 0.01% of Chromium, and within 1e-6 of a formula for four of them.
2. **Point at a distance**, 61 even distances per path: within 1e-6 units of the reference and 0.05 units of Chromium.
3. **Tangent** at the same distances, except within 1 unit of a joint or end: within 0.001 degrees of the reference and 2 degrees of a difference between two Chromium points.
4. **Controls:** `path.point(i/60)`, the obvious call, must fail check 2 on the lopsided curves; so must a cubic with one handle moved by 2 units. The speed ratio (longest step over shortest) is measured for both.
5. **Traps in a path:** tangent where a handle has zero length, in eight directions; a zero-length segment; an arc that ends where it starts; a segment changed after the length was read; cropping a path that repeats a segment; the jump between subpaths; coordinates 1000 times larger.
6. **Tolerance and SciPy:** length and `ilength` with SciPy present and hidden, at several `error` values, against the reference.
7. **File reading:** every element of `artwork.svg` through `Document(...).paths()`, against Chromium's own points mapped by `getCTM` with the root `viewBox` scale removed. Both outlines must lie within 0.1 units of each other, and start point and direction must agree. Which elements are missing or extra is recorded, for `svg2paths` too.
8. **Intersections and crops:** a line through a circle and two crossing lines against exact answers within 1e-6; the pieces of a crop must add up to the whole length.
9. **Speed:** milliseconds for each `ilength` call, measured only.

Run `./run.sh --record`, open `output/contact.png`, then `./run.sh`, which must print OK.

## Observation, after running

**Partial**, 2026-12-28, on `vm`: svgpathtools 1.8.0 with SciPy 1.18.1, Python 3.12, Chromium 159.0.8154.112, Linux x86_64. Measurements are in `output/measured.json`.

What held:

- **Length, point and tangent at a distance** agree with the reference on all 11 paths: errors stay under 1e-9 units and 1e-9 degrees. The four formulas agree too.
- **Constant speed:** on the lopsided cubic the longest step is 1.0002 times the shortest. `path.point(i/60)` gives 8.34 times, and its marker is up to 110 units from where Chromium puts it.
- **Controls:** even T fails the point check on every path that has a curve other than a circle. The cubic with a handle moved by 2 units fails it by 0.81 units.
- Moves between subpaths add no length; the marker jumps in one step. Nested groups, rotation, skew and mirroring match `getCTM` for Béziers and for arcs whose axes line up with the scaling.
- Crossings are exact to 1e-6 and crop pieces add up.
- 804 `ilength` calls on four paths of about HD size raised nothing.

What failed (`KNOWN FAIL`; the run exits 0 only while exactly these fail):

- **Chromium's length of arcs** is outside 0.01% on three paths (largest difference 0.014%), and one of those has points 0.054 units away instead of 0.05. The half circle's formula and the reference both side with svgpathtools, so this is Chromium's arc approximation, and enlarging the path did not remove it. The tolerance was left as planned.
- **Tangent at a zero-length handle** points backwards, 180 degrees wrong, in four of eight directions: those with a leftward part, and straight up. There is no error. A direction taken from two points 0.01 units apart is right in all eight.
- **Arcs inside transforms:** a tilted arc in a stretched group is 66 units off, and an arc in a group that swaps x and y bends the other way. No error.
- **Basic shapes:** a circle or ellipse starts at the left and runs anticlockwise, where Chromium starts at the right and runs clockwise. A `rx` over half the width is not clamped and gives a wrong outline.
- **File reading:** a `style` transform and `transform-origin` are ignored; elements in `<a>` and nested `<svg>` are missing. No error.
- **Cropping** a path that repeats a segment returned 0.175 of the length instead of 0.3.

Also recorded:

- `length * i / n` can round to just past the length, and `ilength` then raises an error, on the last frame for example. Use `min(length, ...)`.
- `ilength` raises `Maximum iterations reached` at coordinates in the hundred thousands, since its default tolerance of 1e-12 units is finer than a float there. In a probe before the plan, 36 of 1000 random paths 10,000 units wide failed too, none at 3840. `s_tol=1e-6` cured the three recorded cases.
- With SciPy, `error` made no difference (1e-2 and 1e-9 gave the same length). Without SciPy it matters: 1e-2 was wrong by 0.0096 units, 1e-6 by 0.00004, 1e-9 by 0.0000006. SciPy is a declared dependency, so it is absent only if removed on purpose.
- Changing `path[0].end` after reading a length leaves the old length. Replacing `path[0]` updates it.
- A zero-length segment makes the tangent there raise a bare `AssertionError`; so does parsing an arc that ends where it starts, which SVG says to skip.
- `Document.paths()` is not in file order, and neither reader applies the `viewBox`. `svg2paths` applies no transforms (seen in source) and includes paths in `<defs>`.
- Speed on this machine: up to about 3 ms for each `ilength` call on Béziers, 29 ms on an ellipse arc.

Changed after the first run, with reasons:

- Distances are clamped to the length, because the first run stopped on the last sample. The rounding is now recorded as a trap.
- The turned and mirrored arc passed, so an arc under `matrix(0 1 1 0 ...)` was added: the source chooses the arc's side from two matrix entries, not the determinant.
- Direction round a shape is now read from its signed area. Comparing first steps said a circle ran the same way, though it starts on the other side.
- The nearby-points direction first used a step in T; it now uses the 0.01 units of distance that the guide recommends.
- The crop with a repeated loop was moved to span the repeat, as the first range could not show the fault.
- The Chromium and reference results are now reported separately. No tolerance changed.

Inspected `output/contact.png`: in the top row the arrows are evenly spaced and follow the curve; in the bottom row they bunch at the slow end of the cubic and at the tight ends of the ellipse. In the last panel the first arrow points away from the path, which is the reversed tangent. The two subpaths look the same in both rows, since even T is even distance on lines.

This does not show a finished movie, cusps, self-intersections or other systems.
