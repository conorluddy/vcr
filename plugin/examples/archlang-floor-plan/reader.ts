// Reads floor plan SVG and DXF text without any ArchLang code, and compares it with rectangles.
import type { Dim, Rect, State } from "./hand.js";

export type Point = [number, number];
export type Label = { x: number; y: number; size: number; fill: string; text: string };
type Segment = { a: Point; b: Point };
type Drawing = { walls: Point[][]; dims: { axis: "x" | "y"; from: number; to: number; text: string }[] };

const attribute = (tag: string, name: string): string => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? "";
const number = (tag: string, name: string): number => Number(attribute(tag, name));
const pairs = (text: string): Point[] => (text.match(/-?[\d.]+,-?[\d.]+/g) ?? []).map((pair) => pair.split(",").map(Number) as Point);
export const elements = (svg: string): string[] => svg.match(/<[a-z][^>]*>/g) ?? [];
export const sequence = (svg: string): string => elements(svg).map((tag) => tag.match(/^<(\w+)/)![1]!).join(" ");
export const layer = (svg: string, name: string): string => svg.match(new RegExp(`<g id="${name}"[^>]*>(.*?)</g>`, "s"))?.[1] ?? "";
export const labels = (svg: string): Label[] => [...svg.matchAll(/(<text [^>]*>)([^<]*)</g)].map(([, tag, text]) => ({ x: number(tag!, "x"), y: number(tag!, "y"), size: number(tag!, "font-size"), fill: attribute(tag!, "fill"), text: text! }));

const winding = (rings: Point[][], x: number, y: number): number => {
  let turns = 0;
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const [ax, ay] = ring[i]!, [bx, by] = ring[(i + 1) % ring.length]!;
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) turns += by > ay ? 1 : -1;
  }
  return turns;
};
export const isWall = (rings: Point[][], x: number, y: number): boolean => winding(rings, x, y) !== 0;
const inside = (rects: Rect[], x: number, y: number): boolean => rects.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
const sorted = (values: number[]): number[] => [...new Set(values)].sort((a, b) => a - b);

// Cuts the plane at every coordinate either side uses, so each cell is wholly wall or wholly not.
export const compareWalls = (rings: Point[][], solids: Rect[], openings: Rect[]): { wrong_mm2: number; hand_perimeter: number } => {
  const xs = sorted([...rings.flat().map((p) => p[0]), ...[...solids, ...openings].flatMap((r) => [r[0], r[2]])]);
  const ys = sorted([...rings.flat().map((p) => p[1]), ...[...solids, ...openings].flatMap((r) => [r[1], r[3]])]);
  const wall = (x: number, y: number): boolean => inside(solids, x, y) && !inside(openings, x, y);
  let wrong = 0, perimeter = 0;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    const w = xs[i + 1]! - xs[i]!, h = ys[j + 1]! - ys[j]!, x = xs[i]! + w / 2, y = ys[j]! + h / 2;
    const hand = wall(x, y);
    if (hand !== isWall(rings, x, y)) wrong += w * h;
    if (!hand) continue;
    const beside = (at: number[], k: number): number => (k < 0 || k > at.length - 2 ? 1e9 : (at[k]! + at[k + 1]!) / 2);
    perimeter += (wall(beside(xs, i - 1), y) ? 0 : h) + (wall(beside(xs, i + 1), y) ? 0 : h) + (wall(x, beside(ys, j - 1)) ? 0 : w) + (wall(x, beside(ys, j + 1)) ? 0 : w);
  }
  return { wrong_mm2: Math.round(wrong * 1000) / 1000, hand_perimeter: perimeter };
};

export const svgWalls = (svg: string): Point[][] => {
  const path = elements(layer(svg, "A-WALL")).find((tag) => tag.startsWith("<path"));
  return path ? attribute(path, "d").split("Z").map(pairs).filter((ring) => ring.length > 2) : [];
};

const box = (points: Point[]): Rect => [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))];
const same = (a: Rect, b: Rect): boolean => a.every((value, i) => Math.abs(value - b[i]!) < 0.01);

export const openingFaults = (svg: string, state: State): string[] => {
  const faults: string[] = [];
  const doorTags = elements(layer(svg, "A-DOOR"));
  const gaps = doorTags.filter((tag) => tag.startsWith("<polygon") && attribute(tag, "fill") === "none").map((tag) => box(pairs(attribute(tag, "points"))));
  const arcs = doorTags.filter((tag) => tag.startsWith("<path")).map((tag) => {
    const [, ax, ay, rx, ry, bx, by] = attribute(tag, "d").match(/^M ([-\d.]+),([-\d.]+) A ([\d.]+) ([\d.]+) 0 0 [01] ([-\d.]+),([-\d.]+)$/)!.map(Number);
    return { ends: [[ax, ay], [bx, by]] as Point[], rx, ry };
  });
  if (gaps.length !== Object.keys(state.doors).length || arcs.length !== gaps.length) faults.push("door count");
  for (const [id, door] of Object.entries(state.doors)) {
    if (!gaps.some((gap) => same(gap, door.gap))) faults.push(`${id} gap`);
    const [x0, y0, x1, y1] = door.gap, across = x1 - x0 < y1 - y0;
    const jambs: Point[] = across ? [[(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1]] : [[x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]];
    const near = (a: Point, b: Point): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;
    // Closed, the leaf ends at one jamb; open, it stands square to the wall at the other, inside the right room.
    const right = arcs.some(({ ends, rx, ry }) => rx === door.width && ry === door.width && [0, 1].some((k) => [0, 1].some((j) => {
      const tip = ends[1 - k]!, hinge = jambs[1 - j]!;
      return near(ends[k]!, jambs[j]!) && inside([door.tip], tip[0], tip[1]) && Math.abs(Math.hypot(tip[0] - hinge[0], tip[1] - hinge[1]) - door.width) < 0.01 && (across ? tip[1] === hinge[1] : tip[0] === hinge[0]);
    })));
    if (!right) faults.push(`${id} leaf`);
  }
  // The white patch under the glass runs the length of the opening and is centred on the wall.
  const panes = elements(layer(svg, "A-GLAZ")).filter((tag) => attribute(tag, "fill") === "#ffffff").map((tag) => box(pairs(attribute(tag, "points"))));
  if (panes.length !== Object.keys(state.windows).length) faults.push("window count");
  for (const [id, [x0, y0, x1, y1]] of Object.entries(state.windows)) {
    const tall = y1 - y0 > x1 - x0;
    if (!panes.some((p) => (tall ? p[1] === y0 && p[3] === y1 && p[0] + p[2] === x0 + x1 : p[0] === x0 && p[2] === x1 && p[1] + p[3] === y0 + y1))) faults.push(id);
  }
  return faults;
};

export const areaOf = ([x0, y0, x1, y1]: Rect): number => ((x1 - x0) * (y1 - y0)) / 1e6;
export const areaFaults = (svg: string, state: State): string[] => {
  const text = labels(layer(svg, "A-ANNO-TEXT"));
  return Object.entries(state.clear).filter(([name, rect]) => {
    const printed = text[text.findIndex((label) => label.text === name) + 1]?.text.match(/^([\d.]+) m²$/)?.[1];
    return !printed || Math.abs(Number(printed) - areaOf(rect)) > 0.05 + 1e-9;
  }).map(([name]) => `${name} area`);
};

const dimension = (a: Point, b: Point, text: string): Drawing["dims"][number] => {
  const axis = Math.abs(a[1] - b[1]) < 1e-6 ? "x" : "y", k = axis === "x" ? 0 : 1;
  return { axis, from: Math.min(a[k], b[k]), to: Math.max(a[k], b[k]), text };
};
// In the SVG a dimension is a square line, two slanted ticks and then its number.
export const svgDims = (svg: string): Drawing["dims"] => {
  const tags = [...layer(svg, "A-ANNO-DIMS").matchAll(/(<(?:line|text) [^>]*>)([^<]*)/g)];
  return tags.flatMap(([, tag, text], i) => {
    if (!tag!.startsWith("<text")) return [];
    const line = tags[i - 3]![1]!;
    return [dimension([number(line, "x1"), number(line, "y1")], [number(line, "x2"), number(line, "y2")], text!)];
  });
};
export const dimFaults = (drawn: Drawing["dims"], hand: Dim[]): string[] => {
  const key = (axis: string, from: number, to: number): string => `${axis} ${from}..${to}`;
  const left = hand.map((dim) => key(...dim)), faults: string[] = [];
  for (const { axis, from, to, text } of drawn) {
    const at = left.indexOf(key(axis, from, to));
    if (at < 0) faults.push(`unexpected ${key(axis, from, to)}`); else left.splice(at, 1);
    if (Number(text) !== to - from) faults.push(`${key(axis, from, to)} says ${text}`);
  }
  return [...faults, ...left.map((dim) => `missing ${dim}`)];
};

// Drawing units per real millimetre on paper, read three ways.
export const scales = (svg: string): { page: number; bar: number; printed: number } => {
  const root = elements(svg)[0]!, bar = elements(svg).filter((tag) => tag.startsWith("<rect") && attribute(tag, "height") === "140");
  const barLabel = Number(labels(svg).find((label) => / m$/.test(label.text))?.text.split(" ")[0]) * 1000;
  const drawn = bar.reduce((sum, tag) => sum + number(tag, "width"), 0), page = Number(attribute(root, "viewBox").split(" ")[2]) / parseFloat(attribute(root, "width"));
  return { page, bar: (barLabel / drawn) * page, printed: Number(labels(svg).find((label) => /^1:\d+$/.test(label.text))?.text.slice(2)) };
};

// Every element of a layer whose coordinates all lie inside a region.
export const within = (svg: string, name: string, region: Rect): string[] => elements(layer(svg, name)).filter((tag) => {
  const points: Point[] = tag.startsWith("<line") ? [[number(tag, "x1"), number(tag, "y1")], [number(tag, "x2"), number(tag, "y2")]] : pairs(attribute(tag, "d") || attribute(tag, "points"));
  return points.length > 0 && points.every(([x, y]) => x >= region[0] && x <= region[2] && y >= region[1] && y <= region[3]);
});

const furniture = (svg: string): Rect[] => elements(layer(svg, "A-FURN")).filter((tag) => tag.startsWith("<path") || tag.startsWith("<polygon")).map((tag) => box(pairs(attribute(tag, "d") || attribute(tag, "points"))));
export const furnitureFaults = (svg: string): string[] => {
  const boxes = furniture(svg);
  const has = (w: number, h: number, side: number, at: number): boolean => boxes.some((b) => b[2] - b[0] === w && b[3] - b[1] === h && b[side] === at);
  return Object.entries({ sofa: has(2000, 900, 1, 100), bed: has(2000, 1600, 2, 8900), basin: has(600, 450, 1, 3650), tub: has(1700, 700, 3, 5900) }).filter(([, ok]) => !ok).map(([name]) => name);
};

export const svgFaults = (svg: string, state: State): string[] => {
  const openings = [...Object.values(state.doors).map((door) => door.gap), ...Object.values(state.windows)];
  const { wrong_mm2 } = compareWalls(svgWalls(svg), state.solids, openings), scale = scales(svg);
  return [
    ...(wrong_mm2 === 0 ? [] : [`walls differ by ${wrong_mm2} mm2`]), ...openingFaults(svg, state), ...areaFaults(svg, state),
    ...dimFaults(svgDims(svg), state.dims), ...(Object.values(scale).every((value) => Math.abs(value - 100) < 1e-6) ? [] : [`scale ${JSON.stringify(scale)}`]), ...furnitureFaults(svg),
  ];
};

// DXF: pairs of group code and value; y points up, so it is negated on the way in.
export const dxfFaults = (dxf: string, state: State): string[] => {
  const lines = dxf.split(/\r?\n/), groups: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) groups.push([Number(lines[i]), lines[i + 1]!.trim()]);
  const entities: [number, string][][] = [];
  const start = groups.findIndex(([code, value]) => code === 2 && value === "ENTITIES");
  for (const group of groups.slice(start + 1)) {
    if (group[0] === 0 && group[1] === "ENDSEC") break;
    if (group[0] === 0) entities.push([]);
    entities.at(-1)!.push(group);
  }
  const value = (entity: [number, string][], code: number): string => entity.find((group) => group[0] === code)?.[1] ?? "";
  const kind = (name: string, on: string): [number, string][][] => entities.filter((entity) => entity[0]![1] === name && value(entity, 8).startsWith(on));
  const faults: string[] = [];
  const units = groups[groups.findIndex(([, name]) => name === "$INSUNITS") + 1]?.[1];
  if (units !== "4") faults.push(`units ${units}`);
  const rings: Point[][] = [];
  for (const hatch of kind("HATCH", "A-WALL")) {
    let open = 0;
    for (let i = 0; i < hatch.length; i++) {
      const [code, text] = hatch[i]!;
      if (code === 93) { open = Number(text); rings.push([]); }
      if (code === 10 && open > 0) { rings.at(-1)!.push([Number(text), -Number(hatch[i + 1]![1])]); open--; }
    }
  }
  const openings = [...Object.values(state.doors).map((door) => door.gap), ...Object.values(state.windows)];
  const { wrong_mm2, hand_perimeter } = compareWalls(rings, state.solids, openings);
  if (wrong_mm2 !== 0) faults.push(`hatch differs by ${wrong_mm2} mm2`);
  const segments: Segment[] = kind("LINE", "A-WALL").map((line) => ({ a: [Number(value(line, 10)), -Number(value(line, 20))], b: [Number(value(line, 11)), -Number(value(line, 21))] }));
  const drawn = segments.reduce((sum, { a, b }) => sum + Math.hypot(a[0] - b[0], a[1] - b[1]), 0);
  if (Math.abs(drawn - hand_perimeter) > 0.01) faults.push(`wall lines ${drawn} mm, hand ${hand_perimeter}`);
  const dims = kind("DIMENSION", "A-ANNO-DIMS").map((entity) => {
    const dim = dimension([Number(value(entity, 13)), -Number(value(entity, 23))], [Number(value(entity, 14)), -Number(value(entity, 24))], value(entity, 1));
    // No text, or "<>", means the CAD program prints its own measurement.
    return ["", "<>"].includes(dim.text) ? { ...dim, text: String(dim.to - dim.from) } : dim;
  });
  return [...faults, ...dimFaults(dims, state.dims).map((fault) => `dxf ${fault}`)];
};
