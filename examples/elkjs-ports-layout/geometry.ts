import type { ElkNode, ElkPoint } from 'elkjs';

// Nothing here calls elkjs: it reads the returned JSON and does its own arithmetic.
const TOLERANCE = 0.01;

export interface Box { id: string; x: number; y: number; width: number; height: number }
interface NodeBox extends Box { parent: NodeBox | null; group: boolean }
interface PortBox extends Box { node: NodeBox; side: string }
export interface Route { id: string; source: string; target: string; points: ElkPoint[] }
export interface Flat { nodes: Map<string, NodeBox>; ports: Map<string, PortBox>; routes: Route[] }

/**
 * Nodes are relative to their parent, ports to their node, and route points to the edge's `container`:
 * the innermost node holding both ends, which is not necessarily where the edge was declared.
 */
export function flatten(root: ElkNode, readRoutesFrom: 'container' | 'declared' | 'root' = 'container'): Flat {
  const flat: Flat = { nodes: new Map(), ports: new Map(), routes: [] };
  const declared: { node: NodeBox; source: ElkNode }[] = [];
  const visit = (source: ElkNode, parent: NodeBox | null) => {
    const node: NodeBox = {
      id: source.id, parent, group: (source.children?.length ?? 0) > 0,
      x: (parent?.x ?? 0) + (source.x ?? 0), y: (parent?.y ?? 0) + (source.y ?? 0),
      width: source.width ?? 0, height: source.height ?? 0,
    };
    flat.nodes.set(node.id, node);
    declared.push({ node, source });
    for (const port of source.ports ?? []) {
      flat.ports.set(port.id, {
        id: port.id, node, side: port.layoutOptions?.['elk.port.side'] ?? '',
        x: node.x + (port.x ?? 0), y: node.y + (port.y ?? 0), width: port.width ?? 0, height: port.height ?? 0,
      });
    }
    for (const child of source.children ?? []) visit(child, node);
  };
  visit(root, null);
  for (const { node, source } of declared) {
    for (const edge of source.edges ?? []) {
      const origin = readRoutesFrom === 'root' ? { x: 0, y: 0 }
        : readRoutesFrom === 'declared' ? node : flat.nodes.get(edge.container ?? '');
      if (!origin) throw new Error(`edge ${edge.id} has no known container`);
      if (edge.sections?.length !== 1) throw new Error(`edge ${edge.id} has ${edge.sections?.length ?? 0} sections`);
      const section = edge.sections[0]!;
      flat.routes.push({
        id: edge.id, source: edge.sources[0]!, target: edge.targets[0]!,
        points: [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
          .map((point) => ({ x: point.x + origin.x, y: point.y + origin.y })),
      });
    }
  }
  return flat;
}

const near = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE;
/** Do the interiors share area? Touching edges do not count. A segment is a box with no width or height. */
function overlaps(a: Omit<Box, 'id'>, b: Omit<Box, 'id'>): boolean {
  return Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > TOLERANCE
    && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > TOLERANCE;
}
/** Clip the segment to the box shrunk by the tolerance (Liang-Barsky), so diagonals are handled too. */
function enters(a: ElkPoint, b: ElkPoint, box: Box): boolean {
  let from = 0;
  let to = 1;
  for (const axis of ['x', 'y'] as const) {
    const low = box[axis] + TOLERANCE;
    const high = box[axis] + (axis === 'x' ? box.width : box.height) - TOLERANCE;
    const delta = b[axis] - a[axis];
    if (delta === 0) {
      if (a[axis] <= low || a[axis] >= high) return false;
      continue;
    }
    const t1 = (low - a[axis]) / delta;
    const t2 = (high - a[axis]) / delta;
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
  }
  return from < to;
}
function onBorder(point: ElkPoint, box: Box): boolean {
  const dx = Math.max(box.x - point.x, 0, point.x - box.x - box.width);
  const dy = Math.max(box.y - point.y, 0, point.y - box.y - box.height);
  if (dx > TOLERANCE || dy > TOLERANCE) return false;
  return near(point.x, box.x) || near(point.x, box.x + box.width) || near(point.y, box.y) || near(point.y, box.y + box.height);
}

export type Failures = Record<
  'siblings_clear' | 'children_inside' | 'ports_on_side' | 'routes_meet_ports' | 'routes_axis_aligned' | 'routes_clear', string[]
>;

export function overlappingSiblings(flat: Flat): string[] {
  const nodes = [...flat.nodes.values()];
  return nodes.flatMap((node, index) => nodes.slice(index + 1)
    .filter((other) => node.parent === other.parent && overlaps(node, other))
    .map((other) => `${node.id} over ${other.id}`));
}

export function check(flat: Flat): Failures {
  const failures: Failures = {
    siblings_clear: overlappingSiblings(flat), children_inside: [], ports_on_side: [], routes_meet_ports: [], routes_axis_aligned: [], routes_clear: [],
  };
  const nodes = [...flat.nodes.values()];
  nodes.forEach((node) => {
    const parent = node.parent;
    if (parent && (node.x < parent.x - TOLERANCE || node.y < parent.y - TOLERANCE
      || node.x + node.width > parent.x + parent.width + TOLERANCE || node.y + node.height > parent.y + parent.height + TOLERANCE)) {
      failures.children_inside.push(`${node.id} outside ${parent.id}`);
    }
  });
  for (const port of flat.ports.values()) {
    const { node } = port;
    const vertical = port.side === 'WEST' || port.side === 'EAST';
    const touching = port.side === 'WEST' ? near(port.x + port.width, node.x)
      : port.side === 'EAST' ? near(port.x, node.x + node.width)
      : port.side === 'NORTH' ? near(port.y + port.height, node.y)
      : port.side === 'SOUTH' && near(port.y, node.y + node.height);
    const within = vertical
      ? port.y >= node.y - TOLERANCE && port.y + port.height <= node.y + node.height + TOLERANCE
      : port.x >= node.x - TOLERANCE && port.x + port.width <= node.x + node.width + TOLERANCE;
    if (!touching || !within) failures.ports_on_side.push(`${port.id} not on ${port.side}`);
  }
  for (const route of flat.routes) {
    const source = flat.ports.get(route.source)!;
    const target = flat.ports.get(route.target)!;
    if (!onBorder(route.points[0]!, source)) failures.routes_meet_ports.push(`${route.id} start`);
    if (!onBorder(route.points.at(-1)!, target)) failures.routes_meet_ports.push(`${route.id} end`);
    const holders = new Set<NodeBox>();
    for (const end of [source.node, target.node]) {
      for (let node: NodeBox | null = end; node; node = node.parent) if (node.group) holders.add(node);
    }
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1]!;
      const b = route.points[i]!;
      if (!near(a.x, b.x) && !near(a.y, b.y)) failures.routes_axis_aligned.push(`${route.id} segment ${i}`);
      for (const node of nodes) {
        if (!holders.has(node) && enters(a, b, node)) failures.routes_clear.push(`${route.id} through ${node.id}`);
      }
    }
  }
  return failures;
}

export function sameRoutes(a: Flat, b: Flat): boolean {
  return a.routes.length === b.routes.length && a.routes.every((route, i) => {
    const other = b.routes[i]!;
    return route.id === other.id && route.points.length === other.points.length
      && route.points.every((point, j) => near(point.x, other.points[j]!.x) && near(point.y, other.points[j]!.y));
  });
}
