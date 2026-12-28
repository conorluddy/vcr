---
name: elkjs
description: Compute node positions and orthogonal edge routes for nested graphs with ports in Node with elkjs, for a scene that draws the diagram itself. Load for animated architecture or pipeline diagrams; use graphviz, d2 or mermaid-cli when a finished image is enough.
---

# elkjs

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- JSON graph in, the same graph with coordinates out. It draws nothing and measures no text: give every leaf a width and height.
- Lay out before capture and save the coordinates; the scene reads them and stays a pure function of `t`.
- VCR evidence is partial and covers 0.12.2, `layered` with orthogonal routes, Node 22, Linux x86_64.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `layered`, ports, nested groups | [README](https://github.com/kieler/elkjs#readme) | tested |
| Layout options | `await elk.knownLayoutOptions()` lists them with descriptions | those below tested |
| `stress`, `mrtree`, `radial`, `force`, `disco` | [README, API](https://github.com/kieler/elkjs#api) | untested |
| Labels, splines | [ELK reference](https://www.eclipse.org/elk/reference.html) | untested |
| Web worker, browser bundle | [README, Usage](https://github.com/kieler/elkjs#usage) | untested |

## Install and doctor
```sh
pnpm add elkjs@0.12.2
node -e "require.resolve('elkjs')"
```
A project-local library. Pin it: stability between versions is untested.

## Smoke test
```sh
cd examples/elkjs-ports-layout && ./run.sh
# expect: KNOWN FAIL repeat_identical
# expect: KNOWN FAIL forced_order_kept
# expect: elkjs-ports-layout: OK
```

## Recipe: nested graph with ports
```ts
import ElkModule from 'elkjs';
const elk = new ElkModule.default();
const socket = (id: string, side: string) =>
  ({ id, width: 8, height: 8, layoutOptions: { 'elk.port.side': side } });
const box = (id: string, side: string) => ({
  id, width: 120, height: 56, ports: [socket(`${id}.p`, side)],
  layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE' },
});
const placed = await elk.layout({
  id: 'root',
  layoutOptions: {
    'elk.algorithm': 'layered',
    'elk.direction': 'RIGHT',
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.hierarchyHandling': 'INCLUDE_CHILDREN', // edges may cross group borders
    'elk.json.edgeCoords': 'ROOT',               // route points in root coordinates
  },
  children: [{ id: 'group', children: [box('a', 'EAST')] }, box('b', 'WEST')],
  edges: [{ id: 'e', sources: ['a.p'], targets: ['b.p'] }],
});
```
- Nodes are relative to their parent and ports to their node, so add the offsets up.
- Without `edgeCoords: ROOT`, route points are relative to `edge.container`, the innermost group holding both ends, even if the edge was declared on the root.
- A route is `sections[0]`: `startPoint`, `bendPoints`, `endPoint`.
- For exact sockets, use `FIXED_POS` and give each port `x` and `y`.
- If the graph loops, add `'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER'` to keep the first listed node at the start. By default the fixture's first step landed at the far right.

## Recipe: add a node between two layouts
Set `x` and `y` on the existing nodes from the last layout, put the new node between its neighbours, and set these three to `INTERACTIVE`: `elk.layered.cycleBreaking.strategy`, `elk.layered.layering.strategy`, `elk.layered.crossingMinimization.strategy`. In 60 flat graphs no nodes swapped within a column, and 6 graphs had a swap between columns; the default gave 36 and 19. Nodes still move (median 41 px on 100 px boxes). Nested graphs are untested here.

If you have no previous layout, set `considerModelOrder.strategy: NODES_AND_EDGES`, `crossingMinimization.forceNodeModelOrder: true` and `crossingMinimization.greedySwitch.type: OFF` (all under `elk.layered.`), and add new nodes at the end of the list.

Match nodes by id when you animate between layouts (`DATA-OBJECT-CONSTANCY`, `MOTION-CHOR-005`). Laying out the final graph once and hiding later nodes avoids the jump. Neither has been tested in motion.

## Troubleshooting
- Lines float away from their boxes: the route points were read from the wrong origin. See `edgeCoords` above.
- Hashes of repeat layouts differ: strip the `$H` keys first. The coordinates were identical over 11 runs.
- An option has no effect: misspelt options are ignored without an error. Check the id in `knownLayoutOptions()`.
- The input graph changed: `layout` writes into it. Build a new graph for each call.

## Official docs
- [elkjs repository and README](https://github.com/kieler/elkjs)
- [ELK option reference](https://www.eclipse.org/elk/reference.html) (not reachable from the test machine)
