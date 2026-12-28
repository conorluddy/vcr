// Independent answers: closed forms, Clipper2 and an arc-length walk. Nothing here imports @thi.ng.
// @ts-expect-error the package ships no types beside its ES build
import Clipper2Z from "clipper2-wasm/dist/es/clipper2z.js";

export type Point = readonly [number, number];
export type Ring = readonly Point[];

const PRECISION = 5;
const clipper = await Clipper2Z();

function toPaths(ring: Ring) {
  const paths = new clipper.PathsD();
  const path = new clipper.PathD();
  for (const [x, y] of ring) path.push_back(new clipper.PointD(x, y, 0));
  paths.push_back(path);
  return paths;
}

function summary(paths: ReturnType<typeof toPaths>): { area: number; rings: Ring[] } {
  const rings: Ring[] = [];
  for (let i = 0; i < paths.size(); i++) {
    const path = paths.get(i);
    rings.push(Array.from({ length: path.size() }, (_, j): Point => [path.get(j).x, path.get(j).y]));
  }
  return { area: Math.abs(clipper.AreaPathsD(paths)), rings };
}

export function clipper2Intersect(subject: Ring, clip: Ring): { area: number; rings: Ring[] } {
  return summary(clipper.IntersectD(toPaths(subject), toPaths(clip), clipper.FillRule.NonZero, PRECISION));
}

export function clipper2Offset(ring: Ring, distance: number): { area: number; rings: Ring[] } {
  return summary(clipper.InflatePathsD(toPaths(ring), distance, clipper.JoinType.Miter, clipper.EndType.Polygon, 10, PRECISION, 0.01));
}

export function regular(sides: number, radius: number, turn = 0, center: Point = [0, 0]): Ring {
  return Array.from({ length: sides }, (_, i): Point => [center[0] + radius * Math.cos(turn + (2 * Math.PI * i) / sides), center[1] + radius * Math.sin(turn + (2 * Math.PI * i) / sides)]);
}

export function star(points: number, outer: number, inner: number, turn = 0, center: Point = [0, 0]): Ring {
  return Array.from({ length: points * 2 }, (_, i): Point => {
    const r = i % 2 === 0 ? outer : inner;
    const a = turn + (Math.PI * i) / points;
    return [center[0] + r * Math.cos(a), center[1] + r * Math.sin(a)];
  });
}

export const starArea = (points: number, outer: number, inner: number): number => points * outer * inner * Math.sin(Math.PI / points);
export const starPerimeter = (points: number, outer: number, inner: number): number => 2 * points * Math.sqrt(outer ** 2 + inner ** 2 - 2 * outer * inner * Math.cos(Math.PI / points));

/** Largest error between each sample and the point the same distance along the outline, walked here edge by edge. */
export function spacingError(samples: readonly ArrayLike<number>[], outline: Ring, count: number): number {
  const edges = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const total = edges.reduce((sum, edge) => sum + edge.length, 0);
  let worst = 0;
  for (let i = 0; i < count; i++) {
    let left = (total * i) / count;
    let e = 0;
    while (left > edges[e]!.length && e < edges.length - 1) left -= edges[e++]!.length;
    const { a, b, length } = edges[e]!;
    const sample = samples[i];
    if (!sample) return Infinity;
    worst = Math.max(worst, Math.hypot(sample[0]! - (a[0] + ((b[0] - a[0]) * left) / length), sample[1]! - (a[1] + ((b[1] - a[1]) * left) / length)));
  }
  return worst;
}

/** Seeded generator (mulberry32), so every run sees the same cases. */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
