# recast-navigation: crowd baked to per-frame positions

## Intent and scope

- Tool/version: `recast-navigation` 0.44.0 (Recast and Detour in WebAssembly), solo navmesh and `Crowd`, in Node.
- Claim: twelve agents walk round five boxes to their goals, and the run bakes to per-frame positions a scene can look up by frame. Every agent arrives; no centre enters a box or leaves the floor, and bodies stay clear of the boxes to one cell; agents keep apart to 90% of their diameter; routes are close to the shortest possible.
- Independent reference: `geometry.ts` holds the rectangles, a point-to-rectangle distance, a segment test and a visibility-graph shortest path. It imports nothing from the package.
- Exclusions: tiled navmesh, tile cache, off-mesh links, slopes, moving obstacles, the Three.js helper, browser playback, facing and walk cycles, large crowds, any platform but the one named below.
- Docs: https://github.com/isaac-mason/recast-navigation-js (README and shipped type definitions), checked 2026-12-28.
- Environment: Linux x86_64, Node 22.24.0. Output goes to ignored `output/`.

## Plan, before running

World: floor 20 by 12 m, boxes 2 m high, agent radius 0.3 m, 1.4 m/s. Navmesh cell 0.1 m, `walkableRadius = ceil(radius / cell)` cells. Crowd stepped at 1/60 s, two steps per frame, 30 fps, 20 s (601 frames).

Checks (`check.ts`), with what would fail each:

1. `navmesh-area`: floor-level navmesh area lies between the free area computed on a fine grid for an inset of radius minus one cell and radius plus two cells. Fails if obstacles or the radius are ignored.
2. `arrive`: every agent ends within 0.15 m of its goal, moving slower than 0.05 m/s. Fails on a blocked route or a jam.
3. `outside-boxes`: no centre, and no straight line between consecutive frames, enters a box.
4. `body-clearance`: every centre stays at least radius minus one cell (0.2 m) from every box and floor edge.
5. `on-floor`: height within two cells of the floor's 0.
6. `keep-apart`: smallest centre distance between any two agents, in any frame, at least 1.8 radii (0.54 m).
7. `route-solo`: each agent alone travels at most 1.05 times the shortest route round boxes grown by the radius, and no less than the shortest route round the bare boxes, measured to where it stopped.
8. `route-crowd`: the same in the crowd, at most 1.15 times.
9. `repeat`: bit-identical positions from two processes, and from a third that has already run other crowds.
10. `gap-safe`: with the rounded-up radius, no gap narrower than the agent is open at any tried cell size.

Wrong inputs that must fail: a navmesh built without the boxes (3 and 4); the package's default `walkableRadius` (4); the solo runs overlaid as if they were a crowd (6).

Traps recorded as facts: whether timestep, interpolated mode with uneven calls, and agent order change the result; which gaps are open for each cell size; what an unreachable goal returns.

Stop if the package cannot run in Node. A failed check stays as `KNOWN FAIL`.

## Changes after the first run

- **Length and separation.** The first run used `separationWeight: 1` and 20 s. `arrive` failed: most agents were still walking, and in a 40 s diagnostic run four ended 0.19 to 0.26 m from their goals, probably pushed by neighbours. The weight went back to the package default, 0, and the bake to 24 s (721 frames). The arrival tolerance did not change. Weight 1 stays in the fixture as an input that must fail `arrive`.
- **Added check, `arrive-any-order`.** With the new settings `arrive` passed, but reversing the order in which agents are added left some stranded, so one passing order was not enough. The added check runs the same twelve agents in ten orders and needs all of them home in every one. It fails, and is kept.
- No tolerance was changed.

## Observation, after running

Run 2026-12-28 on `vm`, Linux x86_64 (Intel Xeon 2.60 GHz), Node 22.24.0, `recast-navigation` 0.44.0. Result: **partial**; nine checks pass, two are `KNOWN FAIL`.

| Check | Observed |
| --- | --- |
| `navmesh-area` | 174.28 m², inside 149.37 to 188.73; an exact 0.3 m inset is 175.85 |
| `arrive` | 12 of 12, worst 0.010 m from goal, first inside 0.15 m at 15.5 to 20.2 s |
| `outside-boxes` | 0 entries |
| `body-clearance` | smallest 0.292 m (0.2 required; slightly under the 0.3 m radius) |
| `on-floor` | every height 0.1 m: one cell above the real floor |
| `keep-apart` | 0.600 m, equal to the diameter |
| `route-solo` | **KNOWN FAIL**: worst 1.097 times the shortest, mean 1.031, limit 1.05 |
| `route-crowd` | worst 1.098, mean 1.047, limit 1.15 |
| `arrive-any-order` | **KNOWN FAIL**: everyone home in 5 of 10 orders; up to 5 of 12 agents short in the others |
| `repeat` | same SHA-256 from two processes and from two later runs in a third |
| `gap-safe` | no gap under 0.6 m open |

`route-solo` fails partly before any steering: the route Detour plans is itself up to 1.071 times the shortest, over 5% for 3 of 12. In the plot those agents take the other side of a box.

Wrong inputs, all caught: without boxes in the navmesh, 937 frame entries into boxes; with the default `walkableRadius` (0.5, truncated to 0 cells), 8 entries and centres 0.04 m inside a box; solo runs overlaid come within 0.015 m; `separationWeight: 1` leaves 9 of 12 not home.

Traps:
- One 1/30 s step per frame moves an agent up to 4.7 m from the two-step bake; uneven steps with the same total, 3.9 m; reversed order, 11.6 m.
- `update(dt, elapsed)` with `elapsed` an exact multiple of `dt` never moves `interpolatedPosition`: it stayed at the start for the whole run. The source interpolates from the previous interpolated value by the leftover fraction, which is 0.
- An agent 0.6 m wide, radius rounded up: a 0.7 m gap opens only at 0.05 m cells; at 0.1 m the narrowest open gap tried is 0.8 m; at 0.2 m it is 1.2 m. With the default radius even a 0.4 m gap is open. Nothing warns in either case.
- Behind a sealed wall, `requestMoveTarget` returns `true`, `computePath` reports success with a route ending 3.8 m short, and the agent stops at the wall. For a goal off the floor, `requestMoveTarget` returns `false` and the agent stays put.
- The tops of the boxes are in the navmesh too (8 m²).
- Under this repo's `NodeNext` TypeScript settings the package's types resolve to nothing (its type files re-export without extensions); `recast-navigation.d.ts` declares the parts used.

Contact sheet (`output/contact.png`), opened: top left, blue and orange paths go round all five grey boxes, near the dashed shortest routes, with a few taking the other side of a box and small kinks where groups meet. Top right, without boxes, paths run straight through them. The four frames show both columns at the start, mid-crossing without overlaps at 5 s and 8 s, and both columns at the far side at 24 s.

Licences: package and its three `@recast-navigation/*` dependencies ship MIT files. The Recast and Detour notice (zlib, Mikko Mononen, 2009) is in the header comment of the shipped `recast-navigation.wasm*.js`. The build file on the upstream main branch also compiles FastLZ, which is MIT there; the package has no FastLZ notice.

Not established: other platforms, larger crowds, tuning that removes jams, and everything under Exclusions. Revisit on a package upgrade: a different build may give different paths.
