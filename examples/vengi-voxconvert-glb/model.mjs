// The known voxel models, a .vox writer and reader, and small mesh files. No vengi code; the layout follows MagicaVoxel's published format text.
export const key = (x, y, z) => `${x},${y},${z}`;

/** 256 RGBA entries; entry i-1 is palette index i. */
export function palette(entries) {
  const out = Array.from({ length: 256 }, (_, i) => [(i * 7) % 256, (i * 13) % 256, (i * 29) % 256, 255]);
  for (const [index, colour] of Object.entries(entries)) out[index - 1] = [...colour, 255];
  return out;
}
export const PALETTE = palette({
  1: [200, 190, 170], 2: [220, 40, 50], 3: [40, 160, 70], 4: [41, 160, 70], 200: [30, 80, 200], 255: [250, 250, 250],
  10: [230, 120, 20], 11: [20, 20, 20], 20: [90, 60, 160], 21: [128, 128, 128],
});

const fill = (cells, [x0, y0, z0], [x1, y1, z1], index) => {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) cells.set(key(x, y, z), index);
};
const model = (size, build) => { const cells = new Map(); build(cells); return { size, cells }; };

export const letter = model([7, 5, 8], (c) => {
  fill(c, [0, 0, 0], [6, 4, 0], 1);     // plate
  fill(c, [1, 0, 1], [1, 0, 7], 2);     // F: stem
  fill(c, [2, 0, 7], [4, 0, 7], 3);     // F: top bar
  fill(c, [5, 0, 7], [5, 0, 7], 4);     // its tip, one level of red away
  fill(c, [2, 0, 4], [4, 0, 4], 200);   // F: middle bar
  fill(c, [5, 4, 1], [6, 4, 3], 255);   // chimney, back right
});
export const hollow = model([4, 4, 4], (c) => {
  fill(c, [0, 0, 0], [3, 3, 3], 2);
  for (const x of [1, 2]) for (const y of [1, 2]) for (const z of [1, 2]) c.delete(key(x, y, z));
});
const arm = model([4, 2, 2], (c) => { fill(c, [0, 0, 0], [3, 1, 1], 10); c.set(key(0, 0, 0), 11); c.delete(key(3, 1, 1)); });
const post = model([2, 2, 6], (c) => { fill(c, [0, 0, 0], [1, 1, 5], 20); c.set(key(1, 0, 5), 21); c.delete(key(0, 1, 5)); });
export const glass = model([3, 1, 1], (c) => { c.set(key(0, 0, 0), 2); c.set(key(1, 0, 0), 3); c.set(key(2, 0, 0), 2); });

const TURN_Z = [[0, -1, 0], [1, 0, 0], [0, 0, 1]]; // 90 degrees anticlockwise about Z
const SAME = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** `at` is the whole translation, `group` the part of it that a parent group carries. */
export const INSTANCES = [
  { name: "arm-turned", model: 0, turn: TURN_Z, at: [10, -4, 6] },
  { name: "post-grouped", model: 1, turn: SAME, at: [-6, 13, 5], group: [0, 5, 2] },
  { name: "arm-again", model: 0, turn: SAME, at: [0, 0, 1] },
  { name: "post-hidden", model: 1, turn: SAME, at: [20, 0, 3], hidden: true },
];
export const SCENE_MODELS = [arm, post];

/** World cells of the placed models: every size is even, so a model turns about its exact centre. */
export function sceneCells(names) {
  const out = new Map();
  for (const { name, model: m, turn, at } of INSTANCES.filter((i) => names.includes(i.name))) {
    const { size, cells } = SCENE_MODELS[m];
    for (const [k, index] of cells) {
      const v = k.split(",").map((n, a) => +n + 0.5 - size[a] / 2);
      out.set(key(...turn.map((row, a) => Math.floor(row.reduce((s, r, b) => s + r * v[b], at[a])))), index);
    }
  }
  return out;
}

// === .vox WRITER AND READER ===

const i32 = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((n, i) => b.writeInt32LE(n, 4 * i)); return b; };
const chunk = (id, content, children = Buffer.alloc(0)) => Buffer.concat([Buffer.from(id), i32(content.length, children.length), content, children]);
const text = (s) => Buffer.concat([i32(Buffer.byteLength(s)), Buffer.from(s)]);
const dict = (o) => Buffer.concat([i32(Object.keys(o).length), ...Object.entries(o).flatMap(([k, v]) => [text(k), text(v)])]);
const shape = ({ size, cells }) => [
  chunk("SIZE", i32(...size)),
  chunk("XYZI", Buffer.concat([i32(cells.size), ...[...cells].map(([k, index]) => Buffer.from([...k.split(",").map(Number), index]))])),
];
const wrap = (chunks) => Buffer.concat([Buffer.from("VOX "), i32(150), chunk("MAIN", Buffer.alloc(0), Buffer.concat(chunks))]);
const rgba = (pal) => chunk("RGBA", Buffer.from(pal.flat()));

export const voxFile = (m, { pal = PALETTE, extra = [] } = {}) => wrap([...shape(m), ...(pal ? [rgba(pal)] : []), ...extra]);
/** MagicaVoxel glass for one palette index. */
export const glassMaterial = (index) => chunk("MATL", Buffer.concat([i32(index), dict({ _type: "_glass", _alpha: "0.5", _trans: "0.5" })]));

export function sceneFile() {
  const nodes = [];
  let next = 0;
  /** Row-major signed permutation packed as the format describes. */
  const packed = (m) => { const at = m.map((r) => r.findIndex((v) => v)); return at[0] | (at[1] << 2) | m.reduce((s, r, i) => s | ((r[at[i]] < 0 ? 1 : 0) << (4 + i)), 0); };
  const transform = (id, child, attributes, frame) => nodes.push(chunk("nTRN", Buffer.concat([i32(id), dict(attributes), i32(child, -1, -1, 1), dict(frame)])));
  const group = (id, children) => nodes.push(chunk("nGRP", Buffer.concat([i32(id), dict({}), i32(children.length, ...children)])));
  const root = next++, top = next++, children = [];
  for (const { name, model: m, turn, at, group: parent = [0, 0, 0], hidden } of INSTANCES) {
    const place = next++, leaf = next++;
    transform(place, leaf, { _name: name, ...(hidden ? { _hidden: "1" } : {}) }, { _t: at.map((v, a) => v - parent[a]).join(" "), ...(turn === SAME ? {} : { _r: String(packed(turn)) }) });
    nodes.push(chunk("nSHP", Buffer.concat([i32(leaf), dict({}), i32(1, m), dict({})])));
    if (parent.some(Boolean)) { const move = next++, holder = next++; transform(move, holder, {}, { _t: parent.join(" ") }); group(holder, [place]); children.push(move); } else children.push(place);
  }
  transform(root, top, {}, {});
  group(top, children);
  return wrap([...SCENE_MODELS.flatMap(shape), ...nodes, rgba(PALETTE)]);
}

/** Models as coloured cells, in each model's own coordinates. */
export function readVox(bytes) {
  const models = [];
  let colours = null;
  for (let at = 20; at < bytes.length;) {
    const id = bytes.toString("latin1", at, at + 4), length = bytes.readInt32LE(at + 4), body = at + 12;
    if (id === "SIZE") models.push({ size: [0, 4, 8].map((o) => bytes.readInt32LE(body + o)), voxels: [] });
    if (id === "XYZI") for (let i = 0; i < bytes.readInt32LE(body); i++) models.at(-1).voxels.push([...bytes.subarray(body + 4 + 4 * i, body + 8 + 4 * i)]);
    if (id === "RGBA") colours = Array.from({ length: 256 }, (_, i) => [...bytes.subarray(body + 4 * i, body + 4 * i + 3)]);
    at = body + length + bytes.readInt32LE(at + 8);
  }
  return models.map(({ size, voxels }) => ({ size, cells: new Map(voxels.map(([x, y, z, c]) => [key(x, y, z), colours[c - 1]])) }));
}

// === MESHES OF KNOWN VOLUME ===

const BOX = [[0, 0, 0], [10, 0, 0], [10, 6, 0], [0, 6, 0], [0, 0, 4], [10, 0, 4], [10, 6, 4], [0, 6, 4]];
const BOX_FACES = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]].flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]);
const obj = (points, faces) => [...points.map((p) => `v ${p.join(" ")}`), ...faces.map((f) => `f ${f.map((i) => i + 1).join(" ")}`), ""].join("\n");
export const boxObj = () => obj(BOX, BOX_FACES);

export function sphereObj(radius = 10, rings = 24, sides = 48) {
  const points = [[0, radius, 0]], faces = [];
  for (let r = 1; r < rings; r++) for (let s = 0; s < sides; s++) {
    const a = (r / rings) * Math.PI, b = (s / sides) * 2 * Math.PI;
    points.push([radius * Math.sin(a) * Math.cos(b), radius * Math.cos(a), -radius * Math.sin(a) * Math.sin(b)]);
  }
  points.push([0, -radius, 0]);
  const id = (r, s) => 1 + (r - 1) * sides + (s % sides), end = points.length - 1;
  for (let s = 0; s < sides; s++) {
    faces.push([0, id(1, s), id(1, s + 1)], [end, id(rings - 1, s + 1), id(rings - 1, s)]);
    for (let r = 1; r < rings - 1; r++) faces.push([id(r, s), id(r + 1, s), id(r + 1, s + 1)], [id(r, s), id(r + 1, s + 1), id(r, s + 1)]);
  }
  return obj(points, faces);
}

export const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** The box as a GLB whose colour is a linear baseColorFactor, as the glTF spec defines it. */
export function boxGlb([r, g, b]) {
  const bin = Buffer.concat([Buffer.from(new Float32Array(BOX.flat()).buffer), Buffer.from(new Uint32Array(BOX_FACES.flat()).buffer)]);
  let json = JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [...[r, g, b].map((v) => toLinear(v / 255)), 1], metallicFactor: 0 } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 8, type: "VEC3", min: [0, 0, 0], max: [10, 6, 4] }, { bufferView: 1, componentType: 5125, count: 36, type: "SCALAR" }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 96 }, { buffer: 0, byteOffset: 96, byteLength: 144 }], buffers: [{ byteLength: bin.length }],
  });
  json = json.padEnd(Math.ceil(json.length / 4) * 4);
  return Buffer.concat([Buffer.from("glTF"), i32(2, 20 + json.length + 8 + bin.length, json.length), Buffer.from("JSON"), Buffer.from(json), i32(bin.length), Buffer.from("BIN\0"), bin]);
}
