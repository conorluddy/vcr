// Reads an ASCII drawing by the rules written in README.md. Knows nothing of svgbob.
export type Side = 'left' | 'right' | 'up' | 'down';
export interface Reading {
  width: number;
  height: number;
  joins: Set<string>; // "x,y>x2,y2", from a cell to its right or lower neighbour
  tips: Set<string>; // cell edges an arrowhead points across: neither required nor forbidden to carry ink
  arrows: Map<string, Side>;
  letters: Map<string, string>;
}

const step: Record<Side, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const opposite: Record<Side, Side> = { left: 'right', right: 'left', up: 'down', down: 'up' };
const heads: Record<string, Side> = { '<': 'left', '>': 'right', '^': 'up', v: 'down' };
const lines: Record<string, Side[]> = { '-': ['left', 'right'], '|': ['up', 'down'], '+': ['left', 'right', 'up', 'down'], '.': ['left', 'right', 'down'], "'": ['left', 'right', 'up'] };

export const edgeKey = (x: number, y: number, side: Side): string => {
  const [dx, dy] = step[side];
  return side === 'left' || side === 'up' ? `${x + dx},${y + dy}>${x},${y}` : `${x},${y}>${x + dx},${y + dy}`;
};

export function readGrid(source: string): Reading {
  const rows = source.replace(/\n$/, '').split('\n').map((row) => [...row]);
  const at = (x: number, y: number): string => rows[y]?.[x] ?? ' ';
  const isWord = (c: string): boolean => /[A-Za-z0-9]/.test(c);
  const headAt = (x: number, y: number): Side | undefined => {
    const side = heads[at(x, y)];
    if (!side) return undefined;
    if (at(x, y) === 'v' && (isWord(at(x - 1, y)) || isWord(at(x + 1, y)))) return undefined;
    return side;
  };
  const points = (x: number, y: number, side: Side): boolean => {
    const head = headAt(x, y);
    if (head) return side === opposite[head];
    if (at(x, y) === '|' && (side === 'left' || side === 'right')) return at(x + step[side][0], y) === '-';
    return lines[at(x, y)]?.includes(side) ?? false;
  };
  const reading: Reading = { width: Math.max(...rows.map((r) => r.length)), height: rows.length, joins: new Set(), tips: new Set(), arrows: new Map(), letters: new Map() };
  rows.forEach((row, y) => row.forEach((c, x) => {
    if (c === ' ') return;
    const head = headAt(x, y);
    if (head) { reading.arrows.set(`${x},${y}`, head); reading.tips.add(edgeKey(x, y, head)); }
    else if (!lines[c]) reading.letters.set(`${x},${y}`, c);
    for (const side of ['right', 'down'] as const) {
      const [dx, dy] = step[side];
      if (points(x, y, side) && points(x + dx, y + dy, opposite[side])) reading.joins.add(edgeKey(x, y, side));
    }
  }));
  return reading;
}
