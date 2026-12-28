// Everything that touches recast-navigation: navmesh from triangles, crowd, per-frame bake.
import { Crowd, getNavMeshPositionsAndIndices, init, type NavMesh, NavMeshQuery } from 'recast-navigation';
import { generateSoloNavMesh } from 'recast-navigation/generators';
import { BOX_HEIGHT, BOXES, FLOOR, RADIUS, type Rect, type Vec2 } from './geometry.js';

await init();

export const FPS = 30;
export const SECONDS = 24;
export const FRAMES = SECONDS * FPS + 1;
export const STEP = 1 / 60;
export const CELL = 0.1;
export const SPEED = 1.4;

export type Agent = { readonly start: Vec2; readonly goal: Vec2 };
const rows = [-5, -3, -1, 1, 3, 5];
export const AGENTS: readonly Agent[] = [
  ...rows.map((z): Agent => ({ start: [-8.2, z], goal: [9, -z] })),
  ...rows.map((z): Agent => ({ start: [8.2, z * 0.8], goal: [-9, -z * 0.8] })),
];

type Mesh = { positions: number[]; indices: number[] };
function addQuad(mesh: Mesh, ...corners: number[][]): void {
  const n = mesh.positions.length / 3;
  mesh.positions.push(...corners.flat());
  mesh.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
}
/** Floor plus closed boxes, wound so that upward faces point up. */
export function worldMesh(boxes: readonly Rect[], floor: Rect = FLOOR): Mesh {
  const mesh: Mesh = { positions: [], indices: [] };
  const { x0, x1, z0, z1 } = floor;
  addQuad(mesh, [x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0]);
  const h = BOX_HEIGHT;
  for (const b of boxes) {
    addQuad(mesh, [b.x0, h, b.z0], [b.x0, h, b.z1], [b.x1, h, b.z1], [b.x1, h, b.z0]);
    addQuad(mesh, [b.x0, 0, b.z0], [b.x0, h, b.z0], [b.x1, h, b.z0], [b.x1, 0, b.z0]);
    addQuad(mesh, [b.x1, 0, b.z1], [b.x1, h, b.z1], [b.x0, h, b.z1], [b.x0, 0, b.z1]);
    addQuad(mesh, [b.x0, 0, b.z1], [b.x0, h, b.z1], [b.x0, h, b.z0], [b.x0, 0, b.z0]);
    addQuad(mesh, [b.x1, 0, b.z0], [b.x1, h, b.z0], [b.x1, h, b.z1], [b.x1, 0, b.z1]);
  }
  return mesh;
}

export type MeshOptions = { cell?: number; defaultRadius?: boolean; floor?: Rect };
export function buildNavMesh(boxes: readonly Rect[], { cell = CELL, defaultRadius = false, floor = FLOOR }: MeshOptions = {}): NavMesh {
  const { positions, indices } = worldMesh(boxes, floor);
  const result = generateSoloNavMesh(positions, indices, {
    cs: cell,
    ch: 0.1,
    // These three are whole numbers of cells, not metres.
    ...(defaultRadius ? {} : { walkableRadius: Math.ceil(RADIUS / cell) }),
    walkableHeight: 18,
    walkableClimb: 2,
  });
  if (!result.success) throw new Error(result.error);
  return result.navMesh;
}

/** Area of the navmesh near floor height, summed over its triangles. */
export function floorNavMeshArea(navMesh: NavMesh): { floor: number; boxTops: number } {
  const [p, idx] = getNavMeshPositionsAndIndices(navMesh);
  const area = { floor: 0, boxTops: 0 };
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i]! * 3, idx[i + 1]! * 3, idx[i + 2]! * 3];
    const size = Math.abs((p[b]! - p[a]!) * (p[c + 2]! - p[a + 2]!) - (p[c]! - p[a]!) * (p[b + 2]! - p[a + 2]!)) / 2;
    area[p[a + 1]! < BOX_HEIGHT / 2 ? 'floor' : 'boxTops'] += size;
  }
  return area;
}

export type Bake = { frames: [x: number, y: number, z: number][][]; accepted: boolean[] };
export type BakeOptions = {
  /** Seconds per crowd step, given the step's index within a frame. Default: two steps of 1/60 s. */
  steps?: (frame: number) => number[];
  /** Use update(dt, elapsed, max) and interpolatedPosition, calling it with these elapsed times per frame. */
  interpolated?: (frame: number) => number[];
  separationWeight?: number;
  frames?: number;
};
export function bake(navMesh: NavMesh, agents: readonly Agent[], options: BakeOptions = {}): Bake {
  const crowd = new Crowd(navMesh, { maxAgents: agents.length, maxAgentRadius: RADIUS });
  const accepted: boolean[] = [];
  const walkers = agents.map(({ start, goal }) => {
    const walker = crowd.addAgent({ x: start[0], y: 0, z: start[1] }, {
      radius: RADIUS,
      height: 1.8,
      maxAcceleration: 8,
      maxSpeed: SPEED,
      collisionQueryRange: RADIUS * 12,
      pathOptimizationRange: RADIUS * 30,
      separationWeight: options.separationWeight ?? 0,
      obstacleAvoidanceType: 3,
    });
    accepted.push(walker.requestMoveTarget({ x: goal[0], y: 0, z: goal[1] }));
    return walker;
  });
  const steps = options.steps ?? (() => [STEP, STEP]);
  const frames: Bake['frames'] = [];
  const count = options.frames ?? FRAMES;
  for (let f = 0; f < count; f++) {
    const useInterpolated = options.interpolated !== undefined && f > 0;
    frames.push(walkers.map((w) => {
      const p = useInterpolated ? w.interpolatedPosition : w.position();
      return [p.x, p.y, p.z];
    }));
    if (options.interpolated) for (const elapsed of options.interpolated(f)) crowd.update(STEP, elapsed, 10);
    else for (const dt of steps(f)) crowd.update(dt);
  }
  crowd.destroy();
  return { frames, accepted };
}

/** Ask for a route, as a production would before trusting a goal. */
export function route(navMesh: NavMesh, start: Vec2, goal: Vec2): { success: boolean; endToGoal: number; points: Vec2[] } {
  const query = new NavMeshQuery(navMesh);
  const { success, path } = query.computePath({ x: start[0], y: 0, z: start[1] }, { x: goal[0], y: 0, z: goal[1] });
  const end = path.at(-1);
  query.destroy();
  return {
    success,
    endToGoal: end ? Math.hypot(end.x - goal[0], end.z - goal[1]) : Infinity,
    points: path.map((p): Vec2 => [p.x, p.z]),
  };
}
