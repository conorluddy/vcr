---
name: cetz
description: Draw exact figures (shapes, arrows, trees, isometric axes, labels) in a Typst file with CeTZ and compile them to SVG, PNG or a short frame sequence. Use when a diagram must share fonts and layout with a Typst still, or needs positions you can calculate.
---

# CeTZ

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

Evidence (partial): CeTZ 0.5.3, typst 0.15.1, Linux x86_64. macOS is untested.

## Use cases and limits
- Positions matched separate geometry in SVG and PNG, and repeat compiles gave the same bytes. y points up; one unit is 1 cm unless `length` is set.
- **The canvas is cut to its contents.** If anything moves, everything shifts: a still box took 16 places in 24 frames. Hold it as under Recipes.
- **Stroke width is not counted.** A 4 pt outline at the edge lost its outer 2 pt; add `padding`.
- **`ortho(y: a)` turns the opposite way from `rotate(y: a)`.** The isometric default hides it.
- **Two circles cross 0.15 pt off** (50 pt radius) at the default samples; `samples: 200` gave 0.009 pt but slower compiles. A line and a circle are fine.
- **An arrowhead longer than its line starts behind it**, so a growing arrow begins wrong. Leave the mark off until the line is longer (untested).
- SVG text is outlines. For box-and-arrow layout use `d2` or `graphviz`.

## Capability map
- Tested: `rect`, `line`, `circle`, `arc`, `bezier`, `content`, `group`, `intersections`, anchors, marks, `translate`/`rotate`/`scale`, `tree`, `ortho`, `hide`, `floating`.
- Documented, untested: `perspective`, `boolean`, `clip`, `hobby`, `catmull`, `merge-path`, decorations, palettes ([manual](https://cetz-package.github.io/docs)).

## Install and doctor
```sh
brew install typst   # untested here; the run used the 0.15.1 Linux release
typst --version
vcr doctor
```
`#import "@preview/cetz:0.5.3"` downloads on first compile. To work offline, copy `packages.sha256` and the download step from the example's `run.sh`, then pass `--package-path`. CeTZ is LGPL-3.0-or-later.

## Smoke test
```sh
examples/cetz-figure-geometry/run.sh
# expect: cetz-figure-geometry: OK
```
OK includes two recorded `KNOWN FAIL` lines.

## Recipes
Hold the frame, whatever moves or leaves it:
```typ
#import "@preview/cetz:0.5.3"
#set page(width: 640pt, height: 360pt, margin: 0pt, fill: white)
#let frame(t) = cetz.canvas(length: 20pt, {
  import cetz.draw: *
  hide(rect((0, 0), (32, 18)), bounds: true)
  floating({
    rect((12, 6), (20, 12))
    circle((4 + 24 * t, 9), radius: 1)
  })
})
#range(24).map(i => frame(i / 24)).join(pagebreak())
```
```sh
typst compile --ppi 144 --font-path fonts --ignore-system-fonts scene.typ 'frame-{0p}.png'
```
This gives 1280 x 720 frames. The rectangle alone fails once something crosses the edge. Pages of one compile had the same bytes as single compiles with `--input t=0.5` (read by `sys.inputs`), and were faster: under 1 s against about 3 to 4 s for 24.

- Transforms read in order: `translate`, `rotate`, `scale` scales the shape first, then turns, then moves it. `scale` changes neither stroke width nor text size.
- Counters: use `content(p, [1,0], anchor: "mid")`. The default anchor lifted digits 1.5 pt when a comma appeared.
- `arc(p, ..)` starts at `p`; its centre is `arc.origin`. `bezier` takes both ends first, then the controls. `"name.50%"` is by length.
- A tree's origin is its leftmost node; `anchor: "0"` puts the root there.
- Arrow tips end on the line's end, mitre included.
- Ship the font with its licence (`TYPO-FONT-SHIP`).

## Troubleshooting
- `failed to download package`: no network; use `--package-path`.
- A 1 x 1 pt page: the canvas is empty and the page is `auto`. Fix the page size.
- `cannot multiply array with float`: `scale((2, 1))` is not accepted; write `scale(x: 2, y: 1)`.

## Official docs
- [Manual](https://cetz-package.github.io/docs), [source](https://github.com/cetz-package/cetz)
