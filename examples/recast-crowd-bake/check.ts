import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { AGENTS, bake, type Bake, buildNavMesh, CELL, floorNavMeshArea, FPS, FRAMES, route, STEP } from './crowd.js';
import { BOXES, clearance, crosses, dist, freeArea, RADIUS, type Rect, shortestRoute, signedDistance, type Vec2 } from './geometry.js';

type Frames = Bake['frames'];
const flat = (p: readonly number[]): Vec2 => [p[0]!, p[2]!];
const track = (frames: Frames, i: number): Vec2[] => frames.map((f) => flat(f[i]!));
const lengthOf = (points: Vec2[]): number => points.slice(1).reduce((sum, p, i) => sum + dist(points[i]!, p), 0);
const round = (n: number, places = 4): number => Number(n.toFixed(places));
const hash = (frames: Frames): string => createHash('sha256').update(new Float64Array(frames.flat(2))).digest('hex');

function boxEntries(frames: Frames): number {
  let count = 0;
  for (let i = 0; i < frames[0]!.length; i++) {
    const points = track(frames, i);
    points.forEach((p, f) => {
      const inside = BOXES.some((r) => signedDistance(p, r) < 0);
      const cut = f > 0 && BOXES.some((r) => crosses(points[f - 1]!, p, r));
      if (inside || cut) count++;
    });
  }
  return count;
}
const minClearance = (frames: Frames): number => Math.min(...frames.flat().map((p) => clearance(flat(p))));
function minGap(frames: Frames): { distance: number; frame: number } {
  let best = { distance: Infinity, frame: -1 };
  frames.forEach((agents, frame) => {
    for (let i = 0; i < agents.length; i++) {
      for (let j = i + 1; j < agents.length; j++) {
        const d = dist(flat(agents[i]!), flat(agents[j]!));
        if (d < best.distance) best = { distance: d, frame };
      }
    }
  });
  return best;
}
function routeRatios(frames: Frames): { overGrown: number; overBare: number }[] {
  return frames[0]!.map((_, i) => {
    const points = track(frames, i);
    const [start, end] = [points[0]!, points.at(-1)!];
    const walked = lengthOf(points);
    return { overGrown: walked / shortestRoute(start, end, RADIUS).length, overBare: walked / shortestRoute(start, end, 0).length };
  });
}
const maxOf = (frames: Frames, other: Frames): number =>
  Math.max(...frames.flatMap((f, i) => f.map((p, j) => dist(flat(p), flat(other[i]![j]!)))));

const checks: Record<string, boolean> = {};
const measured: Record<string, unknown> = {};
const minClear = RADIUS - CELL;
const minApart = 1.8 * RADIUS;

const navMesh = buildNavMesh(BOXES);
const area = floorNavMeshArea(navMesh);
const areaBounds = [freeArea(RADIUS + 2 * CELL), freeArea(RADIUS - CELL)] as const;
checks['navmesh-area'] = area.floor >= areaBounds[0] && area.floor <= areaBounds[1];
measured['navmesh-area'] = { ...area, bounds: areaBounds, exactInset: freeArea(RADIUS) };

const first = JSON.parse(readFileSync('output/bake.json', 'utf8')) as { frames: Frames };
const second = JSON.parse(readFileSync('output/bake-2.json', 'utf8')) as { frames: Frames };
const frames = first.frames;

const endsOf = (set: Frames): { miss: number; speed: number }[] => AGENTS.map(({ goal }, i) => {
  const [before, last] = [flat(set.at(-2)![i]!), flat(set.at(-1)![i]!)];
  return { miss: dist(last, goal), speed: dist(before, last) * FPS };
});
const isHome = (e: { miss: number; speed: number }): boolean => e.miss <= 0.15 && e.speed < 0.05;
const ends = endsOf(frames);
const arrivedAt = AGENTS.map(({ goal }, i) => frames.findIndex((f) => dist(flat(f[i]!), goal) <= 0.15) / FPS);
checks['arrive'] = ends.every(isHome);
measured['arrive'] = { worstMiss: Math.max(...ends.map((e) => e.miss)), worstSpeed: Math.max(...ends.map((e) => e.speed)), arrivedAtSeconds: arrivedAt };

checks['outside-boxes'] = boxEntries(frames) === 0;
measured['outside-boxes'] = { entries: boxEntries(frames) };
checks['body-clearance'] = minClearance(frames) >= minClear;
measured['body-clearance'] = { smallest: minClearance(frames), required: minClear, radius: RADIUS };
const heights = frames.flat().map((p) => p[1]);
checks['on-floor'] = heights.every((y) => Math.abs(y) <= 0.2);
measured['on-floor'] = { min: Math.min(...heights), max: Math.max(...heights) };
checks['keep-apart'] = minGap(frames).distance >= minApart;
measured['keep-apart'] = { ...minGap(frames), required: minApart, diameter: 2 * RADIUS };

const solos = AGENTS.map((agent) => bake(navMesh, [agent]).frames);
const overlaid: Frames = frames.map((_, f) => solos.map((s) => s[f]![0]!));
for (const [name, set, limit] of [['route-solo', overlaid, 1.05], ['route-crowd', frames, 1.15]] as const) {
  const ratios = routeRatios(set);
  checks[name] = ratios.every((r) => r.overGrown <= limit && r.overBare >= 1 - 1e-9);
  measured[name] = {
    worstOverGrown: Math.max(...ratios.map((r) => r.overGrown)),
    meanOverGrown: ratios.reduce((s, r) => s + r.overGrown, 0) / ratios.length,
    smallestOverBare: Math.min(...ratios.map((r) => r.overBare)),
  };
}

// Is the excess length already in Detour's planned route, before any steering?
const planned = AGENTS.map(({ start, goal }) => lengthOf(route(navMesh, start, goal).points) / shortestRoute(start, goal, RADIUS).length);
measured['planned-route'] = { worstOverGrown: Math.max(...planned), overFivePercent: planned.filter((r) => r > 1.05).length };

// The same twelve agents, added to the crowd in ten different orders. Only the numbering changes.
const ids = [...AGENTS.keys()];
const orders = [ids, [...ids].reverse(), ...[1, 2, 3, 4, 5, 6, 7, 8].map((shift) => ids.map((i) => (i * 5 + shift) % ids.length))];
const notHome = orders.map((order) => {
  const run = bake(navMesh, order.map((i) => AGENTS[i]!)).frames;
  return endsOf(run.map((f) => ids.map((i) => f[order.indexOf(i)]!))).filter((e) => !isHome(e)).length;
});
checks['arrive-any-order'] = notHome.every((n) => n === 0);
measured['arrive-any-order'] = { ordersAllHome: notHome.filter((n) => n === 0).length, orders: orders.length, agentsNotHomePerOrder: notHome };

// This process has already run twelve other crowds on the same navmesh.
const third = bake(navMesh, AGENTS).frames;
const fresh = bake(buildNavMesh(BOXES), AGENTS).frames;
checks['repeat'] = new Set([frames, second.frames, third, fresh].map(hash)).size === 1;
measured['repeat'] = { sha256: hash(frames) };

// Wrong inputs: each must fail the check it is aimed at.
const noBoxes = bake(buildNavMesh([]), AGENTS).frames;
const defaultRadius = bake(buildNavMesh(BOXES, { defaultRadius: true }), AGENTS).frames;
const crowded = bake(navMesh, AGENTS, { separationWeight: 1 }).frames;
const wrongInputs = {
  'separationWeight 1 fails arrive': !endsOf(crowded).every(isHome),
  'navmesh without boxes fails outside-boxes': boxEntries(noBoxes) > 0,
  'navmesh without boxes fails body-clearance': minClearance(noBoxes) < minClear,
  'default walkableRadius fails body-clearance': minClearance(defaultRadius) < minClear,
  'overlaid solo runs fail keep-apart': minGap(overlaid).distance < minApart,
};
measured['wrong-inputs'] = {
  noBoxes: { entries: boxEntries(noBoxes), clearance: minClearance(noBoxes) },
  defaultRadius: { entries: boxEntries(defaultRadius), clearance: minClearance(defaultRadius) },
  overlaid: minGap(overlaid),
  separationWeight1: { agentsNotHome: endsOf(crowded).filter((e) => !isHome(e)).length, worstMiss: Math.max(...endsOf(crowded).map((e) => e.miss)) },
};

// Does the way the crowd is stepped change the answer?
const uneven = (f: number): number[] => (f % 3 === 0 ? [1 / 30] : [0.4 / 30, 0.6 / 30]);
const perFrame = bake(navMesh, AGENTS, { interpolated: () => [1 / FPS] }).frames;
const variants: Record<string, Frames> = {
  'one 1/30 s step per frame': bake(navMesh, AGENTS, { steps: () => [2 * STEP] }).frames,
  'uneven steps with the same total': bake(navMesh, AGENTS, { steps: uneven }).frames,
  'agents added in reverse order': bake(navMesh, [...AGENTS].reverse()).frames.map((f) => [...f].reverse()),
  'interpolated mode, one call per frame': perFrame,
  'interpolated mode, uneven calls': bake(navMesh, AGENTS, { interpolated: uneven }).frames,
};
measured['variants'] = Object.fromEntries(Object.entries(variants).map(([k, v]) => [k, { largestShift: maxOf(frames, v), lastFrameShift: maxOf([frames.at(-1)!], [v.at(-1)!]) }]));
const changes = Object.fromEntries(Object.entries(variants).map(([k, v]) => [k, maxOf(frames, v) > 0.01]));

const interpolatedFrozen = perFrame.every((f) => maxOf([f], [perFrame[0]!]) === 0);

// A wall with one gap. The agent is 0.6 m wide.
const gapFloor: Rect = { x0: -4, x1: 4, z0: -4, z1: 4 };
const wallWithGap = (gap: number): Rect[] => [
  { x0: -0.5, x1: 0.5, z0: -4, z1: -gap / 2 },
  { x0: -0.5, x1: 0.5, z0: gap / 2, z1: 4 },
];
const isOpen = (gap: number, cell: number, defaults: boolean): boolean => {
  const mesh = buildNavMesh(wallWithGap(gap), { cell, defaultRadius: defaults, floor: gapFloor });
  const { success, endToGoal } = route(mesh, [-3, 0], [3, 0]);
  mesh.destroy();
  return success && endToGoal < 0.1;
};
const gaps = [0.4, 0.5, 0.7, 0.8, 0.9, 1, 1.2];
const openGaps = Object.fromEntries([0.05, 0.1, 0.2].map((cell) => [`cell ${cell}`, gaps.filter((g) => isOpen(g, cell, false))]));
const openGapsDefault = Object.fromEntries([0.1, 0.2].map((cell) => [`cell ${cell}`, gaps.filter((g) => isOpen(g, cell, true))]));
checks['gap-safe'] = Object.values(openGaps).flat().every((g) => g >= 2 * RADIUS);

// A goal nobody can reach: behind a wall with no gap.
const sealed = buildNavMesh([{ x0: -0.5, x1: 0.5, z0: -4, z1: 4 }], { floor: gapFloor });
const stuck = bake(sealed, [{ start: [-3, 0], goal: [3, 0] }], { frames: 301 });
const asked = route(sealed, [-3, 0], [3, 0]);
const stuckEnd = flat(stuck.frames.at(-1)![0]!);
const offFloor = bake(sealed, [{ start: [-3, 0], goal: [30, 0] }], { frames: 61 });
measured['unreachable'] = { success: asked.success, endToGoal: asked.endToGoal, stoppedAt: stuckEnd, offFloorMoved: dist(flat(offFloor.frames[0]![0]!), flat(offFloor.frames.at(-1)![0]!)) };

const facts = {
  agents: AGENTS.length,
  frames: frames.length,
  framesExpected: FRAMES,
  checks: Object.fromEntries(Object.entries(checks).map(([k, ok]) => [k, ok ? 'pass' : 'fail'])),
  wrongInputs,
  resultChangesWith: changes,
  interpolatedPositionFrozenWhenElapsedIsWholeSteps: interpolatedFrozen,
  boxTopsAreWalkable: area.boxTops > 0,
  openGapsRoundedUpRadius: openGaps,
  openGapsDefaultRadius: openGapsDefault,
  unreachableGoal: {
    requestAccepted: stuck.accepted[0],
    computePathSuccess: asked.success,
    routeEndsShortOfGoal: asked.endToGoal > 1,
    stopsOnNearSide: stuckEnd[0] < -0.5,
    offFloorRequestAccepted: offFloor.accepted[0],
  },
};
writeFileSync('output/facts.json', `${JSON.stringify(facts, null, 2)}\n`);
writeFileSync('output/measured.json', `${JSON.stringify(measured, (_, v: unknown) => (typeof v === 'number' ? round(v) : v), 2)}\n`);
writeFileSync('output/variants.json', JSON.stringify({ noBoxes, defaultRadius }));
for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? 'pass' : 'KNOWN FAIL'} ${name}`);
if (Object.values(wrongInputs).includes(false)) throw new Error('a wrong input was not caught');
