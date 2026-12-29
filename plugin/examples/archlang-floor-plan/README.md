# A two-room flat from ArchLang text, with one number edited

These are drawings for a screen. They are not permit documents, and nothing here checks a building code.

## Intent and scope

- **Claim:** a short text plan of rooms, walls, doors, windows, furniture and dimensions becomes a dimensioned SVG, PNG and DXF with the right geometry, unattended and offline, and editing one number changes only what depends on it, so a video can show the plan changing.
- **Not covered:** PDF, Plan JSON, storeys, roofs, stairs, curved walls, `theme` presets, import, `repair`/`fix`, the MCP server, the GLB preview, opening the DXF in a CAD program, macOS.
- **Tool:** `@chanmeng666/archlang` 1.75.0, MIT, published 2026-12-22. The unscoped npm package `archlang` is a different project.
- **Read before the first run:** the package has no install script. The CLI has no network call, telemetry or version check; its one child process is the package manager, started only with `--install`, which this fixture never passes. PNG needs `@resvg/resvg-js` (MPL-2.0), pinned here.
- **Environment:** Linux x86_64 cloud VM, Node 22, Playwright's Chromium for the video frames. Inter from `@fontsource/inter`, OFL-1.1.
- **Side effects:** writes `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

Syntax and output were explored in a scratch directory before this plan was written. That is where the pinned label positions in `plan.arch` and the list of mistakes come from, so those are recorded facts below, not checks.

`plan.arch` is a 9 x 6 m flat with `SPLIT` = 5400 mm, the partition position. State B is the same file with `SPLIT` = 4600. `hand.ts` holds both states worked out by hand from the text: solid rectangles, openings, clear room sizes and 26 dimension lines each. `reader.ts` knows nothing about ArchLang: it reads SVG and DXF text and compares areas cell by cell.

1. **Walls.** The filled wall area of the SVG differs from the hand rectangles by 0 mm², in A and B.
2. **Openings.** Each door's gap, leaf length and the room it swings into, and each window's span, equal the hand values.
3. **Areas.** Each printed area is within 0.05 m² of the hand clear area, and `--json` within 0.005.
4. **Dimensions.** The 26 drawn dimension lines have the hand start and end, and each printed number is the length of its line.
5. **Scale.** Page size over viewBox, the scale bar and the printed scale all say 1:100.
6. **Furniture.** Sofa, bed, tub and basin have the written size and touch the clear face of the named wall.
7. **DXF.** Units are millimetres, the wall hatch equals the hand rectangles (y negated), wall line length equals the hand perimeter, and all 26 dimensions match.
8. **PNG.** 1920 px wide, and wall, gap and floor are the right tone at ten hand-picked points.
9. **Edit.** Both states have the same element sequence, and no element that changed belongs to the parts that must stay: outer walls' dimensions, front door, left and right windows, bed, WC.
10. **Slide.** 48 frames at 24 fps, each recompiled, move `SPLIT` from 5400 to 4600. Every frame has exact walls, no lint warning and the same element sequence, and no label moves further than the partition did plus 1 mm. The slide uses `dims auto rooms` (three chains, readable on screen) in place of `all`. In captured 1920x1080 pixels the partition is within 1 px of its hand position in every frame, and shuffled frames equal ordered ones.
11. **Repeat and offline.** A second process writes the same SVG, DXF and PNG bytes. A hook that refuses sockets, DNS and child processes records no attempt, and does record one from a deliberate control.
12. **The judge can fail.** Ten wrong inputs (a wall, door or window moved 10 mm, a door 10 mm wider, a window missing, one dimension number, one area number, the page width, a DXF vertex, B judged as A) must each be rejected.

Recorded, not pass or fail: what `compile`, `compile --strict` and the drawing do with a list of faulty plans; whether a failed compile leaves an older SVG in place; how far labels jump when their positions are left to the tool; label size and contrast at 1920x1080 on the bare page and on a crop.

Stop if the package cannot be installed, or if the SVG has no readable wall geometry.

Run `./run.sh --record`, inspect `output/contact.png`, then `./run.sh`, which must print `archlang-floor-plan: OK`.

## Observation, after running

**Partial**, 2026-12-29, on `vm` (Linux x86_64). ArchLang 1.75.0, `@resvg/resvg-js` 2.6.2, Node 22.24.0, Chromium 159.0.8154.112. About 30 s on an idle machine.

- **KNOWN FAIL, check 4 in state B.** 25 of 26 dimension lines match. `dims auto all` writes one thickness figure, `100`, for all partitions. In A it sits on the partition that `SPLIT` moves; in B it sits on the one between bedroom and bath. The number is true, but a figure jumped to another wall because of a one-number edit, in the SVG and the DXF.
- **Checks 1 to 3 and 5 to 9 hold** in both states (4 holds in A). Wall area differs by 0 mm² in SVG and DXF hatch. The edit changes one source line and 82 of 250 elements; the front door, side windows, bed and WC keep every byte. Only the layer groups and the hatch pattern have ids, so elements can be paired by order and not by name.
- **Slide.** 48 frames (25 different plans): exact walls, no lint finding, one element sequence, no label jump. In pixels the partition is at most 0.36 px off, and shuffled frames match.
- **Repeat, offline, judge.** Same bytes in a second process for all three formats. The guard logged nothing for ArchLang and logged the control's socket and child process. All ten wrong inputs were rejected.
- **Labels left to the tool jump.** Without `label ... at`, "Bedroom" and its area move 1.7 m between two frames to dodge the bed. With `dims auto all`, the figures 100 and 200 jump 1.9 and 4.2 m.
- **Label size.** The whole A3 page in a 1920x1080 frame gives 9.1 px dimensions and areas and 12.7 px names. The crop in `scene.html` gives 30 and 42 px. Text size is fixed on paper, so a coarser `scale` makes it larger next to the building. Area labels have 4.11:1 contrast.
- **Faulty plans** (`expected/mistakes.json`). With `walls from rooms`, misplaced openings and overlapping rooms are refused with exit 2. With typed walls, six plans pass `--strict` with nothing reported: a window on a partition, a window 50 or 200 mm off its wall line, a false area in a label, a misspelt wall category, and misspelt furniture that has a label. The window 200 mm off is drawn beside an uncut wall; at 50 mm a quarter of the wall is still there. Plain `compile` also exits 0 and reports nothing for a 7 m door in a 6 m wall, a room short of its wall, a partition with a gap and a false dimension text.
- **Also:** a failed compile leaves the older file in place. `grid 50` draws 5389 as 5400 (with a warning). Arabic gives a warning for PNG, which draws boxes, and none for SVG, which leaves the glyphs to the viewer.

**Inspected** `output/contact.png` and a full frame: clean plans, joined corners, doors opening into the right rooms, readable labels in the crop. The figure 7150 is crossed by an extension line on the full page. The CLI's PNG uses its embedded Roboto, not the plan's `theme` font. The two faulty plans at the bottom are visibly wrong.

**Changed after the first run.** Two faults were in this fixture's own code: the DXF reader rejected dimension text that was present and correct, and the filter that picks out the left window also caught parts of the top one, so the parts that must stay are now chosen by region. The use of `dims auto rooms` for the slide was written into the plan before the slide first ran. After looking at the frames, the north arrow was hidden and the crop moved 500 mm, because the arrow was cut off and the bottom figures sat close to the edge. One faulty plan was added (misspelt furniture with a label). No check was loosened.

**Not established:** other plan shapes, `dims auto walls`, long labels in tiny rooms (only tried by hand: they wrapped and shrank), CAD programs, or macOS.

**Licences.** ArchLang MIT, with MIT notices for OpenPlan3D and ezdxf. Its embedded Roboto names Apache-2.0 in the font file but not in the package's notices. Optional packages that npm and pnpm install by default: `@resvg/resvg-js` MPL-2.0, `pdfkit` MIT, `@chanmeng666/archlang-font-cjk` OFL-1.1. No GPL or LGPL among them.
