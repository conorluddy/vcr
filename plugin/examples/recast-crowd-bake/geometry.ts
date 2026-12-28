// The fixture's own geometry. Nothing here comes from recast-navigation.
export type Vec2 = readonly [x: number, z: number];
export type Rect = { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number };

export const FLOOR: Rect = { x0: -10, x1: 10, z0: -6, z1: 6 };
export const BOX_HEIGHT = 2;
export const BOXES: readonly Rect[] = [
  { x0: -5, x1: -4, z0: -4.5, z1: 1.5 },
  { x0: -1, x1: 0, z0: -1.5, z1: 4.5 },
  { x0: 3, x1: 4.2, z0: -4.5, z1: 0.5 },
  { x0: -2.5, x1: 1.5, z0: -4.5, z1: -3.2 },
  { x0: 6, x1: 7, z0: 1, z1: 4 },
];
export const RADIUS = 0.3;

export const grow = (r: Rect, by: number): Rect => ({ x0: r.x0 - by, x1: r.x1 + by, z0: r.z0 - by, z1: r.z1 + by });
export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Distance from a point to a rectangle: negative inside. */
export function signedDistance(p: Vec2, r: Rect): number {
  const dx = Math.max(r.x0 - p[0], p[0] - r.x1);
  const dz = Math.max(r.z0 - p[1], p[1] - r.z1);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}

/** Does the segment pass through the rectangle's interior? Running along an edge does not count. */
export function crosses(a: Vec2, b: Vec2, r: Rect, eps = 1e-6): boolean {
  let lo = 0;
  let hi = 1;
  const axes = [
    [a[0], b[0], r.x0 + eps, r.x1 - eps],
    [a[1], b[1], r.z0 + eps, r.z1 - eps],
  ] as const;
  for (const [from, to, min, max] of axes) {
    const d = to - from;
    if (Math.abs(d) < 1e-12) {
      if (from <= min || from >= max) return false;
      continue;
    }
    const t0 = (min - from) / d;
    const t1 = (max - from) / d;
    lo = Math.max(lo, Math.min(t0, t1));
    hi = Math.min(hi, Math.max(t0, t1));
  }
  return lo < hi;
}

/** Shortest route round the boxes grown by `by`: a visibility graph over their corners, then Dijkstra. */
export function shortestRoute(start: Vec2, goal: Vec2, by: number): { length: number; points: Vec2[] } {
  const rects = BOXES.map((r) => grow(r, by));
  const bounds = grow(FLOOR, -by);
  const corners = rects
    .flatMap((r): Vec2[] => [[r.x0, r.z0], [r.x0, r.z1], [r.x1, r.z0], [r.x1, r.z1]])
    .filter((c) => signedDistance(c, bounds) <= 1e-9 && rects.every((r) => signedDistance(c, r) >= -1e-9));
  const nodes: Vec2[] = [start, goal, ...corners];
  const best = nodes.map((_, i) => (i === 0 ? 0 : Infinity));
  const from = nodes.map(() => -1);
  const open = new Set(nodes.keys());
  while (open.size > 0) {
    let u = -1;
    for (const i of open) if (u < 0 || best[i]! < best[u]!) u = i;
    open.delete(u);
    if (u === 1 || best[u] === Infinity) break;
    for (const v of open) {
      const a = nodes[u]!;
      const b = nodes[v]!;
      const through = best[u]! + dist(a, b);
      if (through < best[v]! && !rects.some((r) => crosses(a, b, r))) {
        best[v] = through;
        from[v] = u;
      }
    }
  }
  const points: Vec2[] = [];
  for (let i = 1; i >= 0; i = from[i]!) points.unshift(nodes[i]!);
  return { length: best[1]!, points };
}

/** Floor area whose points are at least `inset` from every box and floor edge (0.01 m grid). */
export function freeArea(inset: number): number {
  const h = 0.01;
  const nx = Math.round((FLOOR.x1 - FLOOR.x0) / h);
  const nz = Math.round((FLOOR.z1 - FLOOR.z0) / h);
  let cells = 0;
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const p: Vec2 = [FLOOR.x0 + (i + 0.5) * h, FLOOR.z0 + (k + 0.5) * h];
      if (clearance(p) >= inset) cells++;
    }
  }
  return cells * h * h;
}

/** Distance to the nearest box or floor edge: negative inside a box or off the floor. */
export function clearance(p: Vec2): number {
  return Math.min(-signedDistance(p, FLOOR), ...BOXES.map((r) => signedDistance(p, r)));
}
