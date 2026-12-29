# CeTZ figure geometry fixture

## Intent and scope

- Tool: `cetz` 0.5.3 (Typst package), compiled by typst 0.15.1. Only `cetz` is under test; the compiler has its own example, `typst-title-card`.
- Claim: a CeTZ figure lands where its coordinates say, in SVG and in PNG, and compiles to the same bytes again.
- Not covered: PDF and HTML, `perspective`, `boolean`, `clip`, `hobby`, `catmull`, `merge-path`, decorations, palettes, equations as content, gradients, `cetz-plot`, other CeTZ or Typst versions, macOS.
- Environment: Linux x86_64. `run.sh` downloads the official typst release for that platform; elsewhere set `TYPST=/path/to/typst` (untested).
- Source of the packages: `github.com/typst/packages`, the repository behind the `@preview` registry, at commit `5aa7faa0e0c5c5a9cbffc8cf61b346a414928d26`. `packages.sha256` lists all files of `cetz` 0.5.3 (less its gallery and manual) and of its one dependency, `oxifmt` 1.0.0. They go to ignored `output/packages`, passed with `--package-path`.
- Font: JetBrains Mono Bold (SIL OFL 1.1) from `examples/typst-title-card/fonts`.
- Licences, read from the shipped files: CeTZ `LICENSE` is LGPL version 3 and its `typst.toml` says `LGPL-3.0-or-later`. `oxifmt` ships MIT and Apache-2.0 texts. The compiled module `cetz_core.wasm` has no licence file of its own; its strings name the Rust crates `kurbo`, `linesweeper`, `serde_core` and `ciborium-ll`, whose licence texts are not in the package. None of the shipped texts mentions figures made with the library, so nothing is claimed about output here.

## Plan, before running

The scenes were explored by hand before this plan was written, so the traps below were known. The checks and their limits were fixed before the first run of `run.sh`.

`check.py` reads the SVG with its own path parser (`svgpaths.py`) and compares it with positions it calculates itself; CeTZ is never asked where something is. Limit: 0.01 pt unless stated.

1. Coordinates: rectangle, line, anchors, an anchor at an angle, relative and polar coordinates; y up.
2. A line and a circle meet where the quadratic says. Two circles meet where the radical line says, with `samples: 200`, and with the default.
3. Bezier ends and controls; `50%` is half the length, by numerical integration (0.05 pt). Arc centre, ends and ellipse (0.05 pt, since circles are drawn as cubics).
4. `translate, rotate, scale` and `scale, rotate, translate` give the two different matrix products, in reading order. Stroke width and text size do not follow `scale`.
5. Marks: the ink of an arrow, mitre included, stops at the line's end, in SVG and in PNG (1.5 px).
6. Tree: levels and siblings evenly spaced, parents centred.
7. `ortho`: isometric axes of equal length 120 degrees apart; three other angles against `Rx * Ry * Rz`; the sense of `y` against `rotate(y:)`.
8. Text: `H` sits on `south`, `north` and `center`; digits keep their height when a comma appears, with `mid`.
9. PNG at 144 ppi: every dot's centre is within 0.25 px of the calculated point.
10. Two compiles give the same bytes, SVG and PNG. 24 frames drawn as pages of one compile equal the frames drawn one by one with `--input t=`.
11. A still box stays put while a ball leaves the frame: with no fix, with a hidden rectangle, and with a hidden rectangle plus `floating`.
12. Offline: with a dead proxy the vendored copy compiles and the same file without it does not.

Proof that the checks can fail: `figure.typ` is compiled seven more times with one planted mistake each (`--input wrong=`), and the check for that mistake must be the one that fails.

## Observation, after running

Run on 2026-12-29, Linux x86_64, typst 0.15.1 (9dfd3a08), CeTZ 0.5.3, Python 3.13. Result: **partial**. 26 of 28 figure checks pass. All seven planted mistakes were caught by the check meant for them. The run takes about 30 s, and printed OK again with three of four cores kept busy.

Two checks fail and stay as `KNOWN FAIL`:

- `two_circles_default_samples`: with the default 10 samples the crossing of two circles is 0.15 pt off, on a circle of 50 pt radius. CeTZ replaces the first path by chords. With `samples: 200` it is 0.009 pt off. A line with a circle is 0.002 pt off by default.
- `ortho_y_turns_like_rotate_y`: `ortho(y: a)` turns the opposite way from `rotate(y: a)`. The first is `Rx(x) * Ry(-y) * Rz(z)` in right-handed terms, to 0.0000 pt; the second is right-handed. The isometric default hides this, since it looks the same either way.

What passes (worst distance): coordinates and anchors 0.0000 pt, arc 0.008 pt from the true ellipse, half-length point of the bezier 0.02 pt, arrow ink at the line's end 0.0000 pt in SVG and on the exact pixel in PNG, tree 0.0000 pt, dots in the PNG 0.18 px. SVG and PNG repeat byte for byte.

Accepted without a warning:

- The canvas is cut to its contents and placed at the top left of the page. With no fix the still box was drawn in 16 places over 24 frames, up to 268 pt from where its coordinates say. A hidden rectangle held it until the ball left the frame (5 frames off, up to 40 pt). The rectangle plus `floating` held all 24.
- Stroke width does not count towards the canvas size: a 4 pt outline lost its outer 2 pt on every side. `padding` brings it back.
- An empty canvas has no size, so an automatic page becomes 1 x 1 pt.
- An arrowhead longer than its line starts behind the line's start: 9.5 pt behind on a 4 pt line with `scale: 2`.
- Content with the default anchor moves up when a comma appears: 1.5 pt at 20 pt type. `anchor: "mid"` does not move.
- A tree's origin is its leftmost node, here 48 pt left of the root. `anchor: "0"` puts the root on the origin.
- `scale` leaves stroke width and text size alone.

Time on this shared machine: 24 frames at 1280 x 720 took 2.7 to 3.9 s as single compiles and 0.4 to 0.8 s as pages of one compile over four runs, with the same bytes. The figure itself takes about 2 s, mostly the two-circle crossing at 200 samples: the same file compiles in about 0.5 s at 10 samples.

Pictures: the figure shows eight labelled panels, all marks on their lines and nothing cut off. In the frame strips the still box jumps about with no fix, drops when the ball crosses the edge with the rectangle alone, and stands still with both.

Changed after the first run: the short arrow got its own mark style, because the planted `tip` mistake moved it too and tripped two checks; the number of box places and the `anchor: "0"` tree were added. No limit was changed. The 200-sample crossing is close to its limit (0.0092 of 0.01 pt), which is mostly the cubic circle itself. CeTZ circles are cubics, so a much larger circle would need a wider limit.

Not established: macOS, other versions, anything under "Not covered". The registry host `packages.typst.org` was not used, so whether its archive matches the repository's files was not checked. Seen by hand, not in `run.sh`: `scale((2, 1))` stops with `cannot multiply array with float`.
