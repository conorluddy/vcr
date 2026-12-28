---
name: recast-navigation-js
description: Build a navmesh and walk a crowd of agents round obstacles with recast-navigation in Node, baked to per-frame positions for a scene. Load once it is chosen for goal-seeking crowds.
---

# recast-navigation

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Agents that find their own way round static obstacles, baked once and looked up by frame. There is no seek.
- Evidence is partial: 12 agents, 5 boxes, 0.44.0, Node 22, Linux x86_64. macOS is untested.
- It does not guarantee arrival: the same crowd got everyone home in 5 of 10 agent orders. Check every bake.
- Forces and collisions: `rapier`. Facing and walk cycles are yours to add.

## Capability map
| Area ([README](https://github.com/isaac-mason/recast-navigation-js)) | VCR |
| --- | --- |
| `generateSoloNavMesh`, `Crowd`, `computePath` | tested |
| Tiled navmesh, tile cache and moving obstacles, off-mesh links | untested |
| `@recast-navigation/three` helpers, browser use | untested |

## Install and doctor
```sh
pnpm add recast-navigation@0.44.0
```
Project-local; `vcr doctor` does not probe it. Under TypeScript `NodeNext` its exports do not resolve; copy the example's `recast-navigation.d.ts`.

## Smoke test
```sh
cd examples/recast-crowd-bake && ./run.sh
# expect: KNOWN FAIL route-solo
# expect: KNOWN FAIL arrive-any-order
# expect: OK: recast-crowd-bake
```

## Recipe: bake a crowd
```js
import { init, Crowd } from 'recast-navigation';
import { generateSoloNavMesh } from 'recast-navigation/generators';
await init();
const { success, navMesh, error } = generateSoloNavMesh(positions, indices, {
  cs: 0.1, ch: 0.1,                       // metres
  walkableRadius: Math.ceil(radius / 0.1), // cells, not metres
  walkableHeight: 18, walkableClimb: 2,    // cells
});
if (!success) throw new Error(error);
const crowd = new Crowd(navMesh, { maxAgents: 12, maxAgentRadius: radius });
// per agent: a = crowd.addAgent(start, params); // params: crowd.ts
//            a.requestMoveTarget(goal)
for (let f = 0; f < frames; f++) {
  bake.push(agents.map((a) => a.position())); // read first: frame 0 is the start
  crowd.update(1 / 60); crowd.update(1 / 60); // 30 fps
}
```
- Fix the step, steps per frame and agent order (GEN-FIXED-STEP, GEN-PURE-TIME). Changing any of them moved agents by metres.
- Same inputs gave bit-identical positions across processes on one machine.
- Heights came out 0.1 m (one `ch`) above the floor; use your own ground height.
- Box tops become walkable navmesh too.

## Check the bake
- **Arrival:** compare each last position with its goal. If agents jam, try another agent order and check again.
- **Goals:** `requestMoveTarget` returns `true` and `computePath` reports success for a goal behind a sealed wall. Compare the route's last point with the goal.
- **Gaps:** a 0.6 m wide agent got through a 0.8 m gap at 0.1 m cells, but needed 1.2 m at 0.2 m cells. Halve `cs` if a doorway is ignored.
- **Clearance:** centres came to 0.292 m from boxes for a 0.3 m radius; add a margin for wide characters.
- **Routes:** a lone agent walked up to 1.097 times the shortest route, sometimes round the other side of a box.

## Troubleshooting
- Agents cut through corners: `walkableRadius` was left at its default 0.5, which becomes 0 cells.
- Agents never move: `interpolatedPosition` stays at the start when elapsed time is a whole number of steps. Bake `position()`.
- Agents stop beside their goals: `separationWeight: 1` left 9 of 12 not home after 24 s; the default 0 got all home.

## Official docs
- [README](https://github.com/isaac-mason/recast-navigation-js) and [npm](https://www.npmjs.com/package/recast-navigation)
- [Recast Navigation](https://github.com/recastnavigation/recastnavigation) (C++)
