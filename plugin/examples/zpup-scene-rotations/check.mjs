// Independent hand projection of the documented convention; imports nothing from zpup.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const spec = JSON.parse(readFileSync("scenes.json", "utf8"));
const TOLERANCE_PX = 0.0051;
const EDGE_MARGIN_PX = 1.5;

const sin = (deg) => Math.sin((deg * Math.PI) / 180);
const cos = (deg) => Math.cos((deg * Math.PI) / 180);
const aboutX = (a) => ([x, y, z]) => [x, y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
const aboutY = (a) => ([x, y, z]) => [x * cos(a) + z * sin(a), y, -x * sin(a) + z * cos(a)];
const aboutZ = (a) => ([x, y, z]) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), z];
const rotation = ({ x = 0, y = 0, z = 0 }, order = "zyx") => (point) => {
  const steps = { x: aboutX(x), y: aboutY(y), z: aboutZ(z) };
  return [...order].reduce((p, axis) => steps[axis](p), point);
};

const FACES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]; // [axis, side]

/** Front-facing faces of a box as screen-space quads. */
function visibleFaces(box, scene, rotate, order) {
  const turn = rotation(rotate, order);
  const zoom = scene.zoom ?? 1;
  const size = [box.width, box.height, box.depth];
  const centre = ["x", "y", "z"].map((k) => box.translate?.[k] ?? 0);
  return FACES.flatMap(([axis, side]) => {
    const normal = [0, 0, 0];
    normal[axis] = side;
    if (turn(normal)[2] <= 1e-9) return [];
    const [u, v] = [0, 1, 2].filter((i) => i !== axis);
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => {
      const p = [...centre];
      p[axis] += (side * size[axis]) / 2;
      p[u] += (su * size[u]) / 2;
      p[v] += (sv * size[v]) / 2;
      const [x, y] = turn(p);
      return [scene.width / 2 + zoom * x, scene.height / 2 + zoom * y];
    });
    return [quad];
  });
}

const pathVertices = (svg) =>
  [...svg.matchAll(/<path d="([^"]+)"/g)].map(([, d]) => {
    if (/[^MLZ0-9 .\-]/.test(d)) throw new Error(`unexpected path command: ${d}`);
    const numbers = d.match(/-?\d+(\.\d+)?/g).map(Number);
    return Array.from({ length: numbers.length / 2 }, (_, i) => [numbers[2 * i], numbers[2 * i + 1]]);
  });

/** Largest per-coordinate distance between two vertex sets, Infinity if they differ in size. */
function mismatchPx(drawn, expected) {
  const nearest = (p, others) => Math.min(...others.map((q) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]))));
  return Math.max(...drawn.map((p) => nearest(p, expected)), ...expected.map((q) => nearest(q, drawn)));
}

function compareCorners(svg, viewName, order) {
  const view = spec.views[viewName];
  const scene = { ...spec.corners, ...view };
  const expected = visibleFaces(scene.children[0], scene, view.rotate, order);
  const drawn = pathVertices(svg);
  const errors = expected.map((face) => Math.min(Infinity, ...drawn.map((path) => mismatchPx(path, face))));
  const worstPx = Math.max(...errors);
  return { faces: expected.length, paths: drawn.length, worstPx, pass: drawn.length === expected.length && worstPx <= TOLERANCE_PX };
}

// === Depth order: ray cast against resvg pixels ===
function hitDepth(box, turnInverse, x, y) {
  // Ray in scene space: origin + t * direction, t = view-space z (larger is nearer).
  const origin = turnInverse([x, y, 0]);
  const direction = turnInverse([0, 0, 1]);
  const size = [box.width, box.height, box.depth];
  const centre = ["x", "y", "z"].map((k) => box.translate?.[k] ?? 0);
  let low = -Infinity;
  let high = Infinity;
  for (let i = 0; i < 3; i++) {
    const a = (centre[i] - size[i] / 2 - origin[i]) / direction[i];
    const b = (centre[i] + size[i] / 2 - origin[i]) / direction[i];
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
  }
  return low <= high ? high : undefined;
}

function distanceToSegment([px, py], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

const rgbaHex = (buffer, offset) =>
  buffer[offset + 3] === 0 ? "none" : `#${buffer.subarray(offset, offset + 3).toString("hex")}`;

/** Rasterises `<stem>.svg` and counts pixels that disagree with a ray cast of `scene` seen at `rotate`. */
export function compareDepth(stem, scene, rotate, pick = 1) {
  const { width, height, children } = scene;
  const inverse = (p) => aboutZ(-(rotate.z ?? 0))(aboutY(-(rotate.y ?? 0))(aboutX(-(rotate.x ?? 0))(p)));
  const edges = children.flatMap((box) =>
    visibleFaces(box, scene, rotate).flatMap((quad) => quad.map((p, i) => [p, quad[(i + 1) % 4]])));
  const png = `${stem}.png`;
  execFileSync("resvg", [`${stem}.svg`, png]);
  const pixels = execFileSync("magick", [png, "-depth", "8", "rgba:-"], { maxBuffer: 1 << 24 });
  if (pixels.length !== width * height * 4) throw new Error(`unexpected raster size ${pixels.length}`);
  let compared = 0;
  let wrong = 0;
  let overlapped = 0;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const centre = [column + 0.5, row + 0.5];
      if (edges.some(([a, b]) => distanceToSegment(centre, a, b) <= EDGE_MARGIN_PX)) continue;
      const hits = children
        .map((box) => ({ color: box.color, z: hitDepth(box, inverse, centre[0] - width / 2, centre[1] - height / 2) }))
        .filter((hit) => hit.z !== undefined)
        .sort((a, b) => pick * (b.z - a.z));
      compared++;
      if (hits.length > 1) overlapped++;
      if (rgbaHex(pixels, (row * width + column) * 4) !== (hits[0]?.color ?? "none")) wrong++;
    }
  }
  return { compared, overlapped, wrong };
}

export function runChecks(dir) {
  const svg = (name) => readFileSync(`${dir}/${name}.svg`, "utf8");
  const views = Object.fromEntries(Object.keys(spec.views).map((v) => [v, compareCorners(svg(`corners-${v}`), v)]));
  const depthAt = (i, pick) => compareDepth(`${dir}/depth-${i}`, spec.depth, spec.depthViews[i], pick);
  const depth = spec.depthViews.map((_, i) => depthAt(i));
  const controls = {
    viewBAgainstViewASvgFails: !compareCorners(svg("corners-a"), "b").pass,
    xFirstRotationOrderFails: !compareCorners(svg("corners-b"), "b", "xyz").pass,
    farthestBoxRayCastDisagrees: depthAt(1, -1).wrong > 0,
  };
  return { views, depth, controls };
}
