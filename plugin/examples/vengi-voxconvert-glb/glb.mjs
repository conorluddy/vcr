// Reads a GLB and compares its triangles with a voxel grid's unit faces. No vengi or three code.
import sharp from "sharp";
import { key, toLinear, toSrgb } from "./model.mjs";

const COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const READ = { 5121: ["readUInt8", 1], 5123: ["readUInt16LE", 2], 5125: ["readUInt32LE", 4], 5126: ["readFloatLE", 4] };
const multiply = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[(i % 4) + 4 * k] * b[4 * (i >> 2) + k], 0));
const matrixOf = ({ matrix, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) => matrix ?? [
  (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
  2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
  2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1];

/** World-space triangles with the colour a viewer should show by the glTF spec: texture (sRGB) x factor x COLOR_0 (linear), in sRGB 0-255. */
export async function readGlb(bytes) {
  const jsonLength = bytes.readUInt32LE(12), json = JSON.parse(bytes.toString("utf8", 20, 20 + jsonLength)), bin = bytes.subarray(28 + jsonLength);
  const accessor = (index) => {
    const a = json.accessors[index], view = json.bufferViews[a.bufferView], [read, size] = READ[a.componentType], n = COUNT[a.type];
    const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = view.byteStride ?? size * n, unit = a.normalized ? 2 ** (8 * size) - 1 : 1;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, j) => bin[read](start + i * stride + j * size) / unit));
  };
  const images = await Promise.all((json.images ?? []).map((image) => {
    const view = json.bufferViews[image.bufferView];
    const data = image.uri ? Buffer.from(image.uri.split(",")[1], "base64") : bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    return sharp(data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  }));
  const texel = ({ index }, [u, v]) => {
    const { data, info } = images[json.textures[index].source], wrap = (n, size) => ((Math.floor(n * size) % size) + size) % size;
    return [...data.subarray(4 * (wrap(v, info.height) * info.width + wrap(u, info.width))).subarray(0, 3)].map((c) => toLinear(c / 255));
  };
  const triangles = [], meshNodes = [];
  const visit = (index, parent) => {
    const node = json.nodes[index], world = multiply(parent, matrixOf(node));
    if (node.mesh !== undefined) meshNodes.push(node.name ?? "");
    for (const primitive of node.mesh === undefined ? [] : json.meshes[node.mesh].primitives) {
      const get = (name) => primitive.attributes[name] === undefined ? null : accessor(primitive.attributes[name]);
      const points = get("POSITION").map(([x, y, z]) => [0, 1, 2].map((r) => world[r] * x + world[4 + r] * y + world[8 + r] * z + world[12 + r]));
      const uv = get("TEXCOORD_0"), vertex = get("COLOR_0"), normals = get("NORMAL");
      const material = json.materials?.[primitive.material] ?? {}, pbr = material.pbrMetallicRoughness ?? {};
      const order = primitive.indices === undefined ? points.map((_, i) => i) : accessor(primitive.indices).flat();
      for (let i = 0; i < order.length; i += 3) {
        const corners = order.slice(i, i + 3);
        const mean = (list) => list[corners[0]].map((_, c) => corners.reduce((s, k) => s + list[k][c], 0) / 3);
        let colour = (pbr.baseColorFactor ?? [1, 1, 1]).slice(0, 3);
        if (pbr.baseColorTexture) { const t = texel(pbr.baseColorTexture, mean(uv)); colour = colour.map((c, k) => c * t[k]); }
        if (vertex) { const v = mean(vertex); colour = colour.map((c, k) => c * v[k]); }
        triangles.push({ points: corners.map((k) => points[k]), colour: colour.map((c) => Math.round(255 * toSrgb(Math.min(1, c)))), normals: normals && corners.map((k) => normals[k]), alphaMode: material.alphaMode ?? "OPAQUE" });
      }
    }
    for (const child of node.children ?? []) visit(child, world);
  };
  for (const root of json.scenes[json.scene ?? 0].nodes) visit(root, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return { json, triangles, meshNodes };
}

const cross = ([a, b, c]) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
export const volumeOf = (triangles) => triangles.reduce((s, { points }) => s + cross(points).reduce((t, n, i) => t + n * points[0][i], 0) / 6, 0);
export const areaOf = (triangles) => triangles.reduce((s, { points }) => s + Math.hypot(...cross(points)) / 2, 0);
export function boundsOf(triangles) {
  const all = triangles.flatMap((t) => t.points), side = (f) => [0, 1, 2].map((a) => all.reduce((m, p) => f(m, p[a]), all[0][a]));
  return { min: side(Math.min), max: side(Math.max) };
}
/** Directed edges with no exact opposite: 0 for a mesh whose triangles all meet corner to corner. */
export function openEdges(triangles) {
  const seen = new Map(), id = (p) => p.map((v) => Math.round(v * 1000)).join();
  for (const { points } of triangles) for (let i = 0; i < 3; i++) {
    const a = id(points[i]), b = id(points[(i + 1) % 3]), back = `${b}|${a}`;
    if (seen.get(back)) seen.set(back, seen.get(back) - 1); else seen.set(`${a}|${b}`, (seen.get(`${a}|${b}`) ?? 0) + 1);
  }
  return [...seen.values()].reduce((s, n) => s + n, 0);
}

/** The exposed unit faces of a grid: "axis,side,plane,u,v" to palette index. */
export function exposedFaces(cells) {
  const faces = new Map();
  for (const [k, index] of cells) {
    const p = k.split(",").map(Number);
    for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
      const next = [...p]; next[axis] += side;
      if (!cells.has(key(...next))) faces.set([axis, side, p[axis] + (side > 0 ? 1 : 0), p[(axis + 1) % 3], p[(axis + 2) % 3]].join(), index);
    }
  }
  return faces;
}

// Irrational offsets, so that no sample lies on a triangle edge.
const SAMPLES = [[Math.SQRT2 - 1.1, Math.PI - 2.97], [Math.E - 1.99, Math.sqrt(3) - 1.35], [Math.sqrt(5) - 2.02, Math.LN2 + 0.17]];
/** Lays every triangle over the unit faces. `map` takes a glTF point to grid space and `flips` says whether it mirrors. */
function coverage(triangles, map, flips) {
  const cover = new Map();
  let offGrid = 0;
  for (const { points, colour } of triangles) {
    const p = points.map(map), n = cross(p).map((v) => (flips ? -v : v)), axis = n.findIndex((v) => Math.abs(v) > 1e-6);
    if (axis < 0) continue;
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3], plane = p[0][axis];
    if (n.filter((c) => Math.abs(c) > 1e-6).length > 1 || Math.abs(plane - Math.round(plane)) > 1e-4) { offGrid++; continue; }
    const range = (a) => { const s = p.map((q) => q[a]); return [Math.floor(Math.min(...s) + 1e-4), Math.ceil(Math.max(...s) - 1e-4)]; };
    const inside = (x, y) => { const d = p.map((a, i) => { const b = p[(i + 1) % 3]; return (b[u] - a[u]) * (y - a[v]) - (b[v] - a[v]) * (x - a[u]); }); return d.every((s) => s > 0) || d.every((s) => s < 0); };
    for (let x = range(u)[0]; x < range(u)[1]; x++) for (let y = range(v)[0]; y < range(v)[1]; y++) SAMPLES.forEach(([dx, dy], s) => {
      if (!inside(x + dx, y + dy)) return;
      const id = [axis, Math.sign(n[axis]), Math.round(plane), x, y].join(), entry = cover.get(id) ?? { counts: [0, 0, 0], colours: [] };
      entry.counts[s]++; entry.colours.push(colour); cover.set(id, entry);
    });
  }
  return { cover, offGrid };
}

/** The 48 ways to line up axes: gltf axis a holds sign[a] * grid axis from[a]. */
const PLACEMENTS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].flatMap((from) => Array.from({ length: 8 }, (_, bits) => ({ from, sign: [0, 1, 2].map((a) => (bits >> a & 1 ? -1 : 1)) })));
const describe = ({ from, sign }) => from.map((f, a) => `${sign[a] < 0 ? "-" : ""}${"xyz"[f]}`).join(", ");
const mirrors = ({ from, sign }) => ([[0, 1, 2], [1, 2, 0], [2, 0, 1]].some((p) => p.join() === from.join()) ? 1 : -1) * sign[0] * sign[1] * sign[2] < 0;

/** Finds the placement under which the mesh covers the grid's faces once each, then counts what is wrong with it. */
export function compareWithGrid(triangles, cells, colours, scale = 1) {
  const faces = exposedFaces(cells), size = boundsOf(triangles), grid = [...cells.keys()].map((k) => k.split(",").map(Number));
  const low = [0, 1, 2].map((a) => Math.min(...grid.map((p) => p[a]))), high = [0, 1, 2].map((a) => Math.max(...grid.map((p) => p[a])) + 1);
  let best = null;
  for (const placement of PLACEMENTS) {
    const { from, sign } = placement;
    // Bounding boxes must agree, which also gives the translation.
    if (from.some((f, a) => Math.abs((size.max[a] - size.min[a]) / scale - (high[f] - low[f])) > 1e-3)) continue;
    const map = (p) => { const out = []; from.forEach((f, a) => { out[f] = sign[a] > 0 ? low[f] + (p[a] - size.min[a]) / scale : low[f] + (size.max[a] - p[a]) / scale; }); return out; };
    const { cover, offGrid } = coverage(triangles, map, mirrors(placement));
    let missing = 0, colour = 0;
    for (const [id, index] of faces) {
      const got = cover.get(id);
      if (!got || got.counts.some((n) => n !== 1)) missing++;
      else if (got.colours.some((c) => c.some((v, i) => Math.abs(v - colours[index - 1][i]) > 1))) colour++;
    }
    const extra = [...cover.keys()].filter((id) => !faces.has(id)).length, wrong = missing + extra + offGrid;
    if (!best || wrong + colour / 1e4 < best.score) best = { score: wrong + colour / 1e4, exact: wrong === 0, faces: faces.size, missing, extra, off_grid: offGrid, wrong_colour: colour, axes: describe(placement), mirrored: mirrors(placement) };
  }
  if (!best) return { exact: false, reason: "bounding box differs" };
  delete best.score;
  return best;
}

/** Same search for two sets of cells: is `found` the grid, up to a turn and a shift? Colours are compared exactly. */
export function sameCells(found, cells, colours) {
  const span = (list) => [0, 1, 2].map((a) => Math.min(...list.map((p) => p[a])));
  const points = [...found].map(([k, c]) => [k.split(",").map(Number), c]), want = [...cells.keys()].map((k) => k.split(",").map(Number)), low = span(want);
  let best = null;
  for (const placement of PLACEMENTS) {
    const moved = points.map(([p, c]) => { const out = []; placement.from.forEach((f, a) => { out[f] = placement.sign[a] * p[a]; }); return [out, c]; }), start = span(moved.map(([p]) => p));
    let extra = 0, wrong = 0, worst = 0;
    for (const [p, c] of moved) { const index = cells.get(key(...p.map((v, a) => v - start[a] + low[a]))); if (index === undefined) extra++; else { const off = Math.max(...c.map((v, i) => Math.abs(v - colours[index - 1][i]))); worst = Math.max(worst, off); if (off) wrong++; } }
    const missing = cells.size - (points.length - extra);
    if (!best || extra + missing + wrong / 1e4 < best.score) best = { score: extra + missing + wrong / 1e4, voxels: points.length, extra, missing, wrong_colour: wrong, largest_colour_error: worst, axes: describe(placement), mirrored: mirrors(placement) };
  }
  delete best.score;
  return best;
}
