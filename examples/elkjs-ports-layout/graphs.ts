import type { ElkExtendedEdge, ElkNode, ElkPort } from 'elkjs';

export type Side = 'NORTH' | 'EAST' | 'SOUTH' | 'WEST';
export const PORT_SIZE = 8;

/** Small seeded generator (mulberry32), so every random graph is the same on every machine. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function port(id: string, side: Side, at?: { x: number; y: number }): ElkPort {
  return { id, width: PORT_SIZE, height: PORT_SIZE, ...at, layoutOptions: { 'elk.port.side': side } };
}

function leaf(id: string, width: number, height: number, ports: ElkPort[], constraint = 'FIXED_SIDE'): ElkNode {
  return { id, width, height, ports, layoutOptions: { 'elk.portConstraints': constraint } };
}

function group(id: string, children: ElkNode[], ports: ElkPort[] = []): ElkNode {
  return { id, children, ports, layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE', 'elk.padding': '[top=32,left=20,bottom=20,right=20]' } };
}

const edge = (id: string, source: string, target: string): ElkExtendedEdge => ({ id, sources: [source], targets: [target] });

/** A render pipeline: groups two deep, ports on all four sides, a group's own port, and a loop back to the start. */
export function pipeline(): ElkNode {
  return {
    id: 'root',
    children: [
      leaf('brief', 110, 56, [port('brief.out', 'EAST'), port('brief.notes', 'SOUTH')]),
      group('author', [
        // FIXED_POS: the exact offsets a scene drew its sockets at.
        leaf('script', 120, 72, [
          port('script.in', 'WEST', { x: -PORT_SIZE, y: 12 }),
          port('script.voice', 'EAST', { x: 120, y: 10 }),
          port('script.shots', 'EAST', { x: 120, y: 50 }),
        ], 'FIXED_POS'),
        leaf('scene', 120, 56, [port('scene.in', 'WEST'), port('scene.out', 'EAST'), port('scene.assets', 'SOUTH')]),
        leaf('voice', 120, 56, [port('voice.in', 'WEST'), port('voice.out', 'EAST')]),
      ], [port('author.in', 'WEST')]),
      leaf('assets', 110, 56, [port('assets.out', 'NORTH')]),
      group('render', [
        group('frames', [
          leaf('capture', 110, 56, [port('capture.in', 'WEST'), port('capture.out', 'EAST')]),
          leaf('grade', 100, 56, [port('grade.in', 'WEST'), port('grade.out', 'EAST')]),
        ]),
        leaf('mix', 110, 56, [port('mix.in', 'WEST'), port('mix.out', 'EAST')]),
        leaf('mux', 100, 80, [port('mux.video', 'WEST'), port('mux.audio', 'WEST'), port('mux.out', 'EAST')]),
      ]),
      leaf('review', 110, 56, [port('review.in', 'WEST'), port('review.back', 'NORTH')]),
    ],
    edges: [
      edge('e.brief', 'brief.out', 'author.in'),
      edge('e.enter', 'author.in', 'script.in'),
      edge('e.shots', 'script.shots', 'scene.in'),
      edge('e.voice', 'script.voice', 'voice.in'),
      edge('e.assets', 'assets.out', 'scene.assets'),
      edge('e.scene', 'scene.out', 'capture.in'),
      edge('e.frames', 'capture.out', 'grade.in'),
      edge('e.audio', 'voice.out', 'mix.in'),
      edge('e.video', 'grade.out', 'mux.video'),
      edge('e.mixed', 'mix.out', 'mux.audio'),
      edge('e.movie', 'mux.out', 'review.in'),
      edge('e.notes', 'review.back', 'brief.notes'),
    ],
  };
}

/** Two or three groups of leaves plus loose leaves, one port per edge end, some ports north or south, some edges backwards. */
export function randomNested(seed: number): ElkNode {
  const next = random(seed);
  const pick = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
  const leaves: ElkNode[] = [];
  const make = (): ElkNode => {
    const node = leaf(`n${leaves.length}`, pick(6, 14) * 10, pick(5, 9) * 10, []);
    leaves.push(node);
    return node;
  };
  const children: ElkNode[] = [];
  for (let g = 0; g < pick(2, 3); g++) {
    const inner = Array.from({ length: pick(2, 3) }, make);
    if (next() < 0.5) inner.push(group(`g${g}.sub`, Array.from({ length: 2 }, make)));
    children.push(group(`g${g}`, inner));
  }
  children.push(make(), make());

  const edges: ElkExtendedEdge[] = [];
  const connect = (from: ElkNode, to: ElkNode) => {
    const id = `e${edges.length}`;
    from.ports!.push(port(`${id}.s`, next() < 0.8 ? 'EAST' : next() < 0.5 ? 'NORTH' : 'SOUTH'));
    to.ports!.push(port(`${id}.t`, next() < 0.8 ? 'WEST' : next() < 0.5 ? 'NORTH' : 'SOUTH'));
    edges.push(edge(id, `${id}.s`, `${id}.t`));
  };
  for (let i = 1; i < leaves.length; i++) {
    const other = leaves[pick(0, i - 1)]!;
    if (next() < 0.15) connect(leaves[i]!, other);
    else connect(other, leaves[i]!);
  }
  for (let extra = 0; extra < 3; extra++) {
    const a = pick(0, leaves.length - 2);
    connect(leaves[a]!, leaves[pick(a + 1, leaves.length - 1)]!);
  }
  return { id: 'root', children, edges };
}

/** A flat directed graph of 10 equal nodes; `grown` appends one more node joined to two existing ones. */
export function randomFlat(seed: number, grown: boolean): ElkNode {
  const next = random(seed);
  const pick = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
  const children: ElkNode[] = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, width: 100, height: 50 }));
  const edges: ElkExtendedEdge[] = [];
  const seen = new Set<string>();
  const connect = (a: number, b: number) => {
    if (seen.has(`${a}-${b}`)) return;
    seen.add(`${a}-${b}`);
    edges.push(edge(`e${a}-${b}`, `n${a}`, `n${b}`));
  };
  for (let i = 1; i < 10; i++) connect(pick(0, i - 1), i);
  for (let extra = 0; extra < 4; extra++) {
    const a = pick(0, 8);
    connect(a, pick(a + 1, 9));
  }
  const from = pick(0, 6);
  const to = pick(from + 1, 9);
  if (grown) {
    children.push({ id: 'new', width: 100, height: 50 });
    edges.push(edge('e-new-in', `n${from}`, 'new'), edge('e-new-out', 'new', `n${to}`));
  }
  return { id: 'root', children, edges };
}
