# Nested graph with ports laid out by elkjs

## Intent and scope

- **Claim:** elkjs returns coordinates a scene can draw directly for a nested graph with fixed ports: siblings do not overlap, children lie inside their parents, routes begin and end on the declared ports, and orthogonal routes avoid unrelated nodes.
- **Trap (card note, 2026-12-19):** layout stability between runs, and how far existing nodes jump when one node is added.
- **Not covered:** labels and text measuring, the web-worker route, algorithms other than `layered`, splines, very large graphs, stability between elkjs versions, browsers, and how the picture looks in motion.
- **Sources and licences:** [elkjs](https://github.com/kieler/elkjs) 0.12.2, EPL-2.0 per the shipped `LICENSE.md`, `EPL-2.0 OR GPL-3.0-or-later` per `package.json`. Option meanings come from the package's own `knownLayoutOptions()`. Checked 2026-12-28.
- **Environment:** Linux x86_64 cloud VM, Node 22. Pure JavaScript; no browser, no fonts.
- **Input:** one hand-written render-pipeline graph and 60 seeded random graphs, all made in `graphs.ts`.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

`layout.ts` lays the graphs out. `geometry.ts` converts the returned JSON to absolute coordinates and checks it without calling elkjs. Tolerance is 0.01 px.

Geometry, on the pipeline graph and on 60 random nested graphs:

1. `inputs_kept`: leaf sizes, and the offsets of ports declared `FIXED_POS`, come back unchanged.
2. `siblings_clear`: no two siblings overlap.
3. `children_inside`: every child lies inside its parent.
4. `ports_on_side`: every port touches its node's border on the declared side.
5. `routes_meet_ports`: each route starts on the border of its source port and ends on the border of its target port.
6. `routes_axis_aligned`: every segment is horizontal or vertical.
7. `routes_clear`: no segment enters a node's interior, except a group that holds one end of that edge.
8. `matches_root_mode`: the converted routes equal the ones elkjs gives when asked for root coordinates (`json.edgeCoords: ROOT`).

Every edge is declared on the root, even when both ends sit in one group, because that is how generated graphs usually arrive.

Proof the checks can fail: reading route points as relative to the root (where the edges are declared) must break `routes_meet_ports`; moving one node onto its sibling must break `siblings_clear`; dragging one leaf across a route must break `routes_clear`; `POLYLINE` routing must break `routes_axis_aligned`.

Stability:

9. `repeat_identical`: ten layouts in one process, and one in a second process, give the same JSON.
10. `forced_order_kept`: with `considerModelOrder.strategy: NODES_AND_EDGES` and `crossingMinimization.forceNodeModelOrder: true`, adding a node at the end of the list never swaps two existing nodes that share a layer, over 60 random flat graphs.

Measured, without a pass mark: for the default, model-order, forced-order and interactive (previous positions passed back in) settings, how many graphs have any existing pair swapped, and the median and largest jump of an existing node. Also whether listing the same nodes in another order changes the layout.

Run `./run.sh --record` once, inspect the drawing, then `./run.sh`, which must print `elkjs-ports-layout: OK`.

## Observation, after running

Partial, 2026-12-28, on `vm` (Linux x86_64, Node 22.24.0), elkjs 0.12.2. `eclipse.dev`, which hosts the ELK reference, was unreachable, so option meanings come from the package.

**Geometry (checks 1 to 8): pass.** The pipeline graph has 13 nodes, 23 ports and 12 routes; the 60 random graphs have 773 routes. No check failed on any graph. All four wrong inputs broke the check they had to break.

- Every edge was declared on the root, but elkjs returned 6 of the 12 pipeline routes, and 261 of the 773 random ones, relative to an inner group. It names that group in `edge.container`. Reading those points from the root draws detached lines: see `output/pipeline-wrong-origin.png`.

**Stability (checks 9 and 10): two known failures.** Both checks stand as written, and a narrower check beside each shows the cause.

- `repeat_identical` fails. elkjs leaves a counter called `$H` on the root and every node, and it grows with each call in a process. Added check `repeat_identical_ignoring_counter` passes: with `$H` removed, all eleven results are the same.
- `forced_order_kept` fails on 7 of 60 graphs. A later step, the greedy switch, reorders nodes after the forced order is applied. Added check `forced_order_kept_without_greedy_switch` passes: 0 of 60 with `crossingMinimization.greedySwitch.type: OFF`.

Existing nodes when one node is added, 60 graphs of ten 100 x 50 px nodes:

| Setting | Graphs with a swap in a column | Graphs with a swap between columns | Median jump | Median of each graph's largest jump | Largest jump |
| --- | --- | --- | --- | --- | --- |
| default | 36 | 19 | 71 px | 198 px | 512 px |
| model order | 36 | 19 | 62 px | 193 px | 524 px |
| forced model order | 7 | 19 | 36 px | 175 px | 536 px |
| forced, greedy switch off | 0 | 19 | 30 px | 172 px | 539 px |
| interactive | 0 | 6 | 41 px | 143 px | 306 px |
| interactive, with placement | 0 | 6 | 30 px | 160 px | 340 px |

No setting holds existing nodes still. The interactive settings were given the previous positions, with the new node half way between its two neighbours. The pixel figures are in `expected/` because the inputs have fixed sizes and use no font, GPU or browser; another machine has not confirmed that.

Three facts were added to the run after the first drawing was inspected:

- The pipeline loops back to its start, and by default elkjs put `brief`, the first step, at the far right. `cycleBreaking.strategy: MODEL_ORDER` puts it at the far left, and the geometry checks still pass.
- A misspelt option is ignored without an error.
- `layout` writes its results into the graph it is given. Listing the same nodes in reverse changed the layout of 25 of 60 graphs.

**Inspected** `output/pipeline.png`: groups `author` and `render`, with `frames` nested inside `render`; every red route starts and ends on a port square; no line crosses an unrelated box; the loop runs over the top. In `pipeline-wrong-origin.png` six routes float free of their ports.

**Does not establish:** other platforms, label placement, the worker route, readability of dense graphs, or how a transition between two layouts looks.
