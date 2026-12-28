// The parts of recast-navigation 0.44.0 this fixture uses. Its own type files re-export without
// file extensions, so under this repo's NodeNext resolution every export goes missing.
// Written from the package's shipped dist/*.d.ts; the runtime import is unaffected.
declare module 'recast-navigation' {
  type Vector3 = { x: number; y: number; z: number };
  export function init(): Promise<void>;
  export class NavMesh {
    destroy(): void;
  }
  export function getNavMeshPositionsAndIndices(navMesh: NavMesh): [positions: number[], indices: number[]];
  export class NavMeshQuery {
    constructor(navMesh: NavMesh);
    computePath(start: Vector3, end: Vector3): { success: boolean; path: Vector3[] };
    destroy(): void;
  }
  export type CrowdAgentParams = {
    radius: number;
    height: number;
    maxAcceleration: number;
    maxSpeed: number;
    collisionQueryRange: number;
    pathOptimizationRange: number;
    separationWeight: number;
    obstacleAvoidanceType: number;
  };
  export class CrowdAgent {
    interpolatedPosition: Vector3;
    requestMoveTarget(position: Vector3): boolean;
    position(): Vector3;
  }
  export class Crowd {
    constructor(navMesh: NavMesh, params: { maxAgents: number; maxAgentRadius: number });
    addAgent(position: Vector3, params: Partial<CrowdAgentParams>): CrowdAgent;
    update(dt: number, timeSinceLastCalled?: number, maxSubSteps?: number): void;
    destroy(): void;
  }
}
declare module 'recast-navigation/generators' {
  import type { NavMesh } from 'recast-navigation';
  export function generateSoloNavMesh(
    positions: ArrayLike<number>,
    indices: ArrayLike<number>,
    config?: { cs?: number; ch?: number; walkableRadius?: number; walkableHeight?: number; walkableClimb?: number },
  ): { success: true; navMesh: NavMesh } | { success: false; error: string };
}
