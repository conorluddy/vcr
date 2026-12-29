// The test model and the files written from it. No ply2d code here, so the check can use it as the reference.
// Grid axes are the viewer's: x right, y towards the viewer, z up.
export const SIZE = [13, 9, 12];
export const COLOURS = {
  top: [230, 200, 40], front: [40, 160, 70], back: [230, 110, 30], left: [50, 90, 210], right: [210, 50, 150],
  bottom: [90, 90, 90], chimney: [120, 70, 170], letter: [240, 240, 240],
};
const NAMES = Object.keys(COLOURS);
const isLetter = (x, z) => (x === 4 && z >= 2 && z <= 6) || (z === 6 && x >= 4 && x <= 7) || (z === 4 && x >= 4 && x <= 6);

/** Name of the colour at a cell, or null when it is empty. */
export function cell(x, y, z) {
  const [w, l, h] = SIZE;
  if (x < 0 || y < 0 || z < 0 || x >= w || y >= l || z >= h) return null;
  if (z > 8) return x >= 9 && x <= 11 && y >= 1 && y <= 3 ? "chimney" : null;
  if (z === 8) return "top";
  if (y === l - 1) return isLetter(x, z) ? "letter" : "front";
  if (y === 0) return "back";
  if (x === 0) return "left";
  if (x === w - 1) return "right";
  return "bottom";
}

export function voxels() {
  const [w, l, h] = SIZE;
  const list = [];
  for (let z = 0; z < h; z++) for (let y = 0; y < l; y++) for (let x = 0; x < w; x++) {
    const name = cell(x, y, z);
    if (name) list.push({ x, y, z, name });
  }
  return list;
}

const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const isSurface = ({ x, y, z }) => FACES.some(([a, b, c]) => !cell(x + a, y + b, z + c));

const ascii = (text) => [...text].map((c) => c.charCodeAt(0));
const int32 = (...values) => [...new Uint8Array(new Int32Array(values).buffer)];
const chunk = (id, content, children = []) => [...ascii(id), ...int32(content.length, children.length), ...content, ...children];
const text = (value) => [...int32(value.length), ...ascii(value)];

/** MagicaVoxel bytes. Its Y runs away from the viewer; `flipped` writes depth the other way round. `sceneGraph` adds the nodes the editor saves. */
export function voxBytes({ flipped = false, sceneGraph = false } = {}) {
  const [w, l, h] = SIZE;
  const list = voxels();
  const points = list.flatMap(({ x, y, z, name }) => [x, flipped ? y : l - 1 - y, z, NAMES.indexOf(name) + 1]);
  const palette = NAMES.flatMap((name) => [...COLOURS[name], 255]);
  const nodes = sceneGraph ? [
    ...chunk("nTRN", int32(0, 0, 1, -1, 0, 1, 0)),
    ...chunk("nGRP", int32(1, 0, 1, 2)),
    ...chunk("nTRN", [...int32(2, 0, 3, -1, 0, 1, 1), ...text("_t"), ...text("5 -7 6")]),
    ...chunk("nSHP", int32(3, 0, 1, 0, 0)),
  ] : [];
  const children = [
    ...chunk("SIZE", int32(w, l, h)), ...chunk("XYZI", [...int32(list.length), ...points]), ...nodes,
    ...chunk("RGBA", [...palette, ...new Array(1024 - palette.length).fill(0)]),
  ];
  return new Uint8Array([...ascii("VOX "), ...int32(150), ...chunk("MAIN", [], children)]);
}

const toLinear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
/** Unit-square corners of a face, in cell units around the cell centre. */
function corners([a, b, c]) {
  const u = a ? [0, 1, 0] : [1, 0, 0];
  const v = c ? [0, 1, 0] : [0, 0, 1];
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([p, q]) => [0, 1, 2].map((i) => ([a, b, c][i] + p * u[i] + q * v[i]) / 2));
}

/** The same visible faces as Wavefront OBJ, without materials. Same axes as glTF: Y up, +Z towards the viewer. */
export function objText() {
  const lines = [];
  let count = 0;
  for (const v of voxels()) for (const f of FACES) if (!cell(v.x + f[0], v.y + f[1], v.z + f[2])) {
    for (const [x, y, z] of corners(f)) lines.push(`v ${v.x + x} ${v.z + z} ${v.y + y}`);
    lines.push(`f ${count + 1} ${count + 2} ${count + 4} ${count + 3}`);
    count += 4;
  }
  return lines.join("\n");
}

/**
 * The same model as a GLB of visible voxel faces, one primitive per colour. glTF is Y up with +Z towards the viewer.
 * `texture` ({ bytes, mimeType }) paints it from an 8x1 image instead; `whiteFactor` then writes the spec's default factor out.
 */
export function glbBytes({ texture, whiteFactor = false, flipped = false, stripFor, blendFor, draco = false } = {}) {
  const parts = [];
  const json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, ...(flipped ? { scale: [1, 1, -1] } : {}) }],
    meshes: [{ primitives: [] }], materials: [], accessors: [], bufferViews: [] };
  let length = 0;
  const view = (bytes) => {
    parts.push({ at: length, bytes });
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length });
    length += Math.ceil(bytes.length / 4) * 4;
    return json.bufferViews.length - 1;
  };
  const accessor = (rows, type) => {
    const entry = { componentType: 5126, count: rows.length, type };
    if (type === "VEC3") Object.assign(entry, { min: [0, 1, 2].map((i) => Math.min(...rows.map((r) => r[i]))), max: [0, 1, 2].map((i) => Math.max(...rows.map((r) => r[i]))) });
    json.accessors.push(draco ? entry : { bufferView: view(new Uint8Array(new Float32Array(rows.flat()).buffer)), ...entry });
    return json.accessors.length - 1;
  };
  for (const name of NAMES) {
    const quads = [];
    for (const v of voxels()) if (v.name === name) for (const f of FACES) if (!cell(v.x + f[0], v.y + f[1], v.z + f[2])) {
      quads.push(corners(f).map(([x, y, z]) => [v.x + x, v.z + z, v.y + y]));
    }
    const material = json.materials.length;
    if (texture) {
      json.materials.push({ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, ...(whiteFactor ? { baseColorFactor: [1, 1, 1, 1] } : {}) } });
    } else {
      const blend = name === blendFor;
      json.materials.push({ pbrMetallicRoughness: { baseColorFactor: [...COLOURS[name].map(toLinear), blend ? 0.3 : 1], metallicFactor: 0 }, ...(blend ? { alphaMode: "BLEND" } : {}) });
    }
    const add = (points, mode) => {
      const attributes = { POSITION: accessor(points, "VEC3") };
      if (texture) attributes.TEXCOORD_0 = accessor(points.map(() => [(NAMES.indexOf(name) + 0.5) / 8, 0.5]), "VEC2");
      json.meshes[0].primitives.push({ attributes, material, mode, ...(draco ? { extensions: { KHR_draco_mesh_compression: { bufferView: 0, attributes: { POSITION: 0 } } } } : {}) });
    };
    if (name === stripFor) for (const quad of quads) add(quad, 5);
    else add(quads.flatMap(([a, b, c, d]) => [a, b, c, c, b, d]), 4);
  }
  if (texture) {
    json.images = [{ bufferView: view(texture.bytes), mimeType: texture.mimeType }];
    json.textures = [{ source: 0 }];
  }
  if (draco) {
    view(new Uint8Array(64)); // stands in for the compressed data, which ply2d never looks at
    json.extensionsUsed = json.extensionsRequired = ["KHR_draco_mesh_compression"];
  }
  json.buffers = [{ byteLength: length }];
  const head = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = Math.ceil(head.length / 4) * 4;
  const out = new Uint8Array(28 + jsonLength + length).fill(0x20, 20, 20 + jsonLength);
  const header = new DataView(out.buffer);
  [0x46546c67, 2, out.length, jsonLength, 0x4e4f534a].forEach((value, i) => header.setUint32(i * 4, value, true));
  out.set(head, 20);
  header.setUint32(20 + jsonLength, length, true);
  header.setUint32(24 + jsonLength, 0x004e4942, true);
  for (const { at, bytes } of parts) out.set(bytes, 28 + jsonLength + at);
  return out;
}
