// Measures cobe's output from browser screenshots and compares it with d3-geo's projections.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, openScenePage, settleFrame } from "@vcr/capture";
import { geoDistance, geoEquirectangular, geoOrthographic } from "d3-geo";
import sharp from "sharp";

type Colour = [number, number, number];
type Place = [latitude: number, longitude: number];
type Point = [x: number, y: number];
type Centre = [longitude: number, latitude: number];
interface Pixels { data: Buffer; width: number; height: number }
interface CanvasCounts { drawn: number; land: number; green: number }
interface LabelState { x: number; y: number; opacity: number; variable: string }
interface PageShape { cssWidth?: number; cssHeight?: number; label?: boolean; fading?: boolean }
interface Probe {
  open(options: object, page?: PageShape): Promise<void>;
  update(state: object): void;
  updateMessage(state: object): string | null;
  readCanvas(): CanvasCounts;
  updateThenRead(state: object): CanvasCounts;
  firstDraw(options: object): CanvasCounts;
  watchClock(options: object, milliseconds: number): Promise<{ onRenderCalls: number; animationFrameRequests: number }>;
  canvasSize(): [number, number];
  labelState(): LabelState;
}
declare const window: { probe: Probe };

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, "output");
const WIDTH = 960;
const HEIGHT = 540;
const MIDDLE: Point = [WIDTH / 2, HEIGHT / 2];
const BASE_RADIUS = 0.8; // cobe's globe radius in its own units, from its source
const ELEVATION = 0.02;
const RED: Colour = [255, 0, 0];

const CITIES: Array<{ name: string; location: Place; colour: Colour }> = [
  { name: "New York", location: [40.7128, -74.006], colour: [255, 0, 0] },
  { name: "London", location: [51.5074, -0.1278], colour: [0, 255, 0] },
  { name: "Tokyo", location: [35.6762, 139.6503], colour: [0, 0, 255] },
  { name: "Sydney", location: [-33.8688, 151.2093], colour: [255, 255, 0] },
  { name: "Cape Town", location: [-33.9249, 18.4241], colour: [255, 0, 255] },
  { name: "Sao Paulo", location: [-23.5505, -46.6333], colour: [0, 255, 255] },
  { name: "Honolulu", location: [21.3069, -157.8583], colour: [255, 128, 0] },
  { name: "Delhi", location: [28.6139, 77.209], colour: [128, 0, 255] },
];
const VIEWS: Centre[] = [[0, 0], [-74, 20], [100, 0], [140, -30], [-100, 45], [20, -60]];
const INLAND: Place[] = [[23, 10], [62, 100], [-5, -60], [-25, 135], [38.5, -98], [0, 23], [72, -40], [-82, 60]];
const OCEAN: Place[] = [[35, -45], [30, -160], [-35, -120], [-25, 80], [-25, -15], [-57, -150]];
const SMALL_PLACES: Record<string, Place> = {
  Hawaii: [19.6, -155.5], Iceland: [65, -19], England: [52.5, -1.5], Japan: [36, 138], "New Zealand": [-43.5, 171],
  Singapore: [1.35, 103.8], "Sri Lanka": [7.5, 80.7], "Mediterranean Sea": [35.5, 18], "Caspian Sea": [42, 51], "Lake Superior": [47.7, -87.5],
};

/** Grey globe and white land, so any saturated pixel belongs to a mark. */
const PLAIN = {
  width: WIDTH, height: HEIGHT, devicePixelRatio: 1, phi: 0, theta: 0, dark: 0, diffuse: 1.2, mapSamples: 16000, mapBrightness: 6,
  shading: 0, baseColor: [0.25, 0.25, 0.25], mapColor: [1, 1, 1], glowColor: [0, 0, 0], markerColor: [1, 0, 0],
  markerElevation: ELEVATION, markerSurface: 0, arcColor: [1, 0, 0], arcWidth: 2, arcHeight: 0.3, markers: [], arcs: [], flatten: 0,
};
const cityMarkers = CITIES.map(({ location, colour }) => ({ location, size: 0.05, color: colour.map((level) => level / 255) }));

mkdirSync(output, { recursive: true });
const { page, close } = await openScenePage({ sceneFile: join(here, "probe.html"), width: WIDTH, height: HEIGHT });
const measured: Record<string, unknown> = { chromium: page.context().browser()?.version() };
const result: Record<string, unknown> = {
  cobe: (JSON.parse(readFileSync(join(here, "node_modules/cobe/package.json"), "utf8")) as { version: string }).version,
};
const tiles: Array<{ png: Buffer; rings: Point[] }> = [];

try {
  await checkClock();
  const radius = await checkGlobePositions();
  await checkFlatMap();
  await checkArcs(radius);
  await checkLand();
  await checkReadback();
  await checkLabels(radius);
  await checkPixelRatio();
  await recordSilentFailures(radius);
  await addLitTile();
} finally {
  await close();
}
await checkFrameOrder();
await writeSheet();
writeFileSync(join(output, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
writeFileSync(join(output, "measured.json"), `${JSON.stringify(measured, null, 2)}\n`);

// === CHECKS ===

async function checkFrameOrder(): Promise<void> {
  const shared = { sceneFile: join(here, "scene.html"), width: WIDTH, height: HEIGHT, fps: 10, verifyDeterminism: true };
  const report = await captureFrames({ ...shared, outputDirectory: join(output, "frames") });
  const control = await captureFrames({ ...shared, frames: [0, 1, 2, 3, 4, 5], scripts: [{ path: join(here, "accumulate.js") }] });
  const first = await decode(readFileSync(join(output, "frames/frame-0000.png")));
  // mapColor [0.45, 0.66, 0.86] in scene.html
  const landPixels = pixelsNear(first, [115, 168, 219], 40).length;
  result["frame_order"] = {
    frames: report.frames,
    distinct_frames: new Set(report.hashes).size,
    shuffled_matches_sequential: report.shuffled_matches_sequential,
    control_stepping_phi_per_call_matches: control.shuffled_matches_sequential,
    first_frame_has_land: landPixels > 1000,
  };
  measured["first_frame_land_pixels"] = landPixels;
  measured["frames_per_second"] = report.frames_per_second;
  for (const frame of [0, 6, 10, 18, 24, 29]) tiles.push({ png: readFileSync(join(output, `frames/frame-${String(frame).padStart(4, "0")}.png`)), rings: [] });
}

async function checkGlobePositions(): Promise<number> {
  await open(PLAIN);
  const globe = await shoot();
  const radius = widthOfDrawn(globe) / 2;
  measured["globe_radius_px"] = radius;
  measured["globe_radius_at_half_alpha_px"] = extent(drawnPixels(globe)).width / 2;
  const right = await compareViews(cityMarkers, radius, true);
  const swapped = await compareViews(cityMarkers.map((marker) => ({ ...marker, location: [...marker.location].reverse() })), radius, false);
  result["markers"] = {
    near_side: right.near,
    near_side_within_1px: right.withinTolerance,
    far_side: right.far,
    far_side_with_pixels: right.farShowing,
    rim_not_judged: right.rim,
    control_swapped_coordinates_passes: swapped.withinTolerance === swapped.near && swapped.farShowing === 0,
  };
  measured["marker_max_error_px"] = right.maxError;
  measured["marker_offsets_px"] = right.offsets;
  measured["control_swapped"] = swapped;
  measured["rim_pixels"] = right.rimPixels;
  const diameter = await markerDiameter();
  measured["marker_size_0_1_diameter_px"] = diameter;
  return radius;
}

async function compareViews(markers: object[], radius: number, keepTiles: boolean) {
  const summary = { near: 0, withinTolerance: 0, missing: 0, far: 0, farShowing: 0, rim: 0, rimPixels: [] as number[], maxError: 0, offsets: [] as Point[] };
  const raised = (BASE_RADIUS + ELEVATION) / BASE_RADIUS;
  for (const centre of VIEWS) {
    await update({ centre, markers });
    const png = await shootPng();
    const pixels = await decode(png);
    const project = globeProjection(centre, radius);
    const rings: Point[] = [];
    for (const { location, colour } of CITIES) {
      const [latitude, longitude] = location;
      const angle = geoDistance([longitude, latitude], centre);
      const found = pixelsNear(pixels, colour, 60);
      if (angle <= Math.PI / 2) {
        summary.near += 1;
        const expected = project([longitude, latitude])!;
        rings.push(expected);
        if (found.length === 0) { summary.missing += 1; continue; }
        const [x, y] = centroid(found);
        summary.offsets.push([x - expected[0], y - expected[1]]);
        const error = distance([x, y], expected);
        summary.maxError = Math.max(summary.maxError, error);
        if (error <= 1) summary.withinTolerance += 1;
      } else if (Math.sin(angle) * raised * radius + 0.025 * (HEIGHT / 2) < radius) {
        summary.far += 1;
        if (found.length > 0) summary.farShowing += 1;
      } else {
        summary.rim += 1;
        summary.rimPixels.push(found.length);
      }
    }
    if (keepTiles) tiles.push({ png, rings });
  }
  return summary;
}

async function markerDiameter(): Promise<number> {
  await update({ centre: [0, 0], markers: [{ location: [0, 0], size: 0.1, color: [1, 0, 0] }] });
  return extent(pixelsNear(await shoot(), RED, 120)).width;
}

async function checkFlatMap(): Promise<void> {
  const centre: Centre = [10, 25];
  await open({ ...PLAIN, centre, markers: cityMarkers, flatten: 0.33 });
  tiles.push({ png: await shootPng(), rings: [] });
  await update({ flatten: 0.66 });
  tiles.push({ png: await shootPng(), rings: [] });
  await update({ flatten: 1 });
  const png = await shootPng();
  const pixels = await decode(png);
  const mapWidth = widthOfDrawn(pixels);
  const project = geoEquirectangular().rotate([-centre[0], 0]).scale(mapWidth / (2 * Math.PI)).translate(MIDDLE);
  const expected = CITIES.map(({ location: [latitude, longitude] }) => project([longitude, latitude])!);
  const errors = CITIES.map(({ colour }, index) => distance(centroid(pixelsNear(pixels, colour, 60)), expected[index]!));
  tiles.push({ png, rings: expected });
  result["flat_map"] = { cities: errors.length, within_1_5px: errors.filter((error) => error <= 1.5).length };
  measured["flat_map_errors_px"] = errors;
  measured["flat_map_width_px"] = mapWidth;
  await update({ flatten: 0, centre: [0, 0], markers: [{ location: [0, 0], size: 0.1, color: [1, 0, 0] }] });
  const onGlobe = extent(pixelsNear(await shoot(), RED, 120)).width;
  await update({ flatten: 1 });
  measured["marker_width_on_globe_and_map_px"] = [onGlobe, extent(pixelsNear(await shoot(), RED, 120)).width];
}

async function checkArcs(radius: number): Promise<void> {
  const pairs: Array<{ from: Place; to: Place; centre: Centre }> = [
    { from: [40.7128, -74.006], to: [51.5074, -0.1278], centre: [-40, 30] },
    { from: [35.6762, 139.6503], to: [-33.8688, 151.2093], centre: [120, 0] },
    { from: [-23.5505, -46.6333], to: [-33.9249, 18.4241], centre: [-15, -25] },
  ];
  await open(PLAIN);
  const gaps: number[] = [];
  let pixelsAtZero = 0;
  for (const { from, to, centre } of pairs) {
    const project = globeProjection(centre, radius);
    const ends = [from, to].map(([latitude, longitude]) => project([longitude, latitude])!);
    for (const progress of [0, 0.5, 1]) {
      await update({ centre, arcs: [{ from, to, progress }] });
      const png = await shootPng();
      const drawn = pixelsNear(await decode(png), RED, 120);
      if (progress === 0) pixelsAtZero += drawn.length;
      if (progress === 1) gaps.push(...ends.map((end) => nearest(drawn, end)));
      if (from[0] > 40) tiles.push({ png, rings: ends });
    }
  }
  // On the equator, seen head-on, the arc is a straight horizontal line and its middle is the canvas centre by symmetry.
  const symmetric = { from: [0, -40], to: [0, 40] };
  const reach = radius * ((BASE_RADIUS + ELEVATION) / BASE_RADIUS) * Math.sin((40 * Math.PI) / 180);
  const horizontal = async (progress: number | [number, number]) => {
    await update({ centre: [0, 0], arcs: [{ ...symmetric, progress }] });
    const box = extent(pixelsNear(await shoot(), RED, 120));
    return { left: box.left - MIDDLE[0], right: box.right - MIDDLE[0], thickness: box.height };
  };
  const whole = await horizontal(1);
  const half = await horizontal(0.5);
  const segment = await horizontal([0.25, 0.75]);
  const beyond = await horizontal(1.2);
  result["arcs"] = {
    ends_checked: gaps.length,
    ends_within_3px: gaps.filter((gap) => gap <= 3).length,
    pixels_at_progress_0: pixelsAtZero,
    half_stops_within_2px_of_middle: Math.abs(half.right) <= 2 && Math.abs(half.left + reach) <= 3,
    segment_touches_neither_end: segment.left > -reach + 20 && segment.right < reach - 20,
    progress_1_2_runs_past_the_end: beyond.right > reach + 20,
  };
  measured["arcs"] = { gaps, reach, whole, half, segment, beyond };
}

async function checkLand(): Promise<void> {
  const first = await page.evaluate((options) => window.probe.firstDraw(options), { ...PLAIN, centre: [10, 23] });
  await open({ ...PLAIN, centre: [10, 23], context: { preserveDrawingBuffer: true } });
  const loaded = await page.evaluate(() => window.probe.readCanvas());
  const shares = async (places: Place[]) => {
    const values: number[] = [];
    for (const [latitude, longitude] of places) {
      await update({ centre: [longitude, latitude] });
      values.push(landShare(await shoot()));
    }
    return values;
  };
  const inland = await shares(INLAND);
  const ocean = await shares(OCEAN);
  const small = await shares(Object.values(SMALL_PLACES));
  result["land"] = {
    globe_drawn_when_create_returns: first.drawn > 100000,
    land_pixels_when_create_returns: first.land,
    land_after_wait: loaded.land > 5000,
    inland_points_with_land: `${inland.filter((share) => share > 0.08).length} of ${inland.length}`,
    ocean_points_with_land: `${ocean.filter((share) => share > 0).length} of ${ocean.length}`,
  };
  measured["land"] = { first, loaded, inland, ocean, small: Object.fromEntries(Object.keys(SMALL_PLACES).map((name, index) => [name, small[index]])) };
}

async function checkClock(): Promise<void> {
  const watched = await page.evaluate((options) => window.probe.watchClock(options, 500), PLAIN);
  const before = await shootPng();
  await page.waitForTimeout(500);
  const after = await shootPng();
  result["clock"] = { ...watched, picture_unchanged_after_500ms: before.equals(after) };
}

async function checkReadback(): Promise<void> {
  const read = async (context: object) => {
    await open({ ...PLAIN, ...context });
    const sameTask = await page.evaluate((state) => window.probe.updateThenRead(state), { centre: [10, 23] });
    await settleFrame(page);
    const later = await page.evaluate(() => window.probe.readCanvas());
    return { same_task: sameTask.drawn > 100000, after_two_frames: later.drawn > 100000 };
  };
  result["canvas_readback_has_picture"] = { default: await read({}), preserve_drawing_buffer: await read({ context: { preserveDrawingBuffer: true } }) };
}

async function checkLabels(radius: number): Promise<void> {
  const [latitude, longitude]: Place = [40.7128, -74.006];
  const markers = [{ location: [latitude, longitude], size: 0.05, id: "pin", color: [1, 0, 0] }];
  const options = { ...PLAIN, markers, centre: [-40, 30], context: { preserveDrawingBuffer: true } };
  await open(options, { label: true });
  const near = await label();
  const expected = globeProjection([-40, 30], radius)([longitude, latitude])!;
  const green = pixelsNear(await shoot(), [0, 255, 0], 60).length;
  const canvas = await page.evaluate(() => window.probe.readCanvas());
  await update({ centre: [106, -30] });
  const far = await label();
  await open(options, { label: true, fading: true });
  await shoot();
  await update({ centre: [106, -30] });
  const fading = await label();
  result["dom_label"] = {
    within_2px_of_marker: distance([near.x, near.y], expected) <= 2,
    in_screenshot: green > 100,
    in_canvas_pixels: canvas.green > 0,
    opacity_near_side: near.opacity,
    opacity_far_side: far.opacity,
    visible_variable_near_side: near.variable,
    css_transition_still_running_after_seek: fading.opacity > 0,
  };
  measured["dom_label"] = { near, far, fading, expected };
}

async function checkPixelRatio(): Promise<void> {
  const marker = { markers: [{ location: [40.7128, -74.006], size: 0.05, color: [1, 0, 0] }], centre: [-40, 30] };
  const place = async () => centroid(pixelsNear(await shoot(), RED, 60));
  await open({ ...PLAIN, ...marker });
  const single = await place();
  await open({ ...PLAIN, ...marker, devicePixelRatio: 2 });
  const doubled = await place();
  const size = await page.evaluate(() => window.probe.canvasSize());
  await update({ devicePixelRatio: 1, width: WIDTH, height: HEIGHT });
  const afterUpdate = await page.evaluate(() => window.probe.canvasSize());
  result["pixel_ratio"] = {
    canvas_at_2: size,
    marker_moves_under_1px: distance(single, doubled) < 1,
    canvas_after_update_to_1: afterUpdate,
  };
  measured["pixel_ratio_shift_px"] = distance(single, doubled);
}

async function recordSilentFailures(radius: number): Promise<void> {
  // Seen from 90 degrees away, the middle of an equator arc is at the globe's edge, so its height shows against the radius.
  const sideways = (halfAngle: number, arcHeight: number) => ({ centre: [90, 0], arcHeight, arcs: [{ from: [0, -halfAngle], to: [0, halfAngle] }] });
  const height = async () => (MIDDLE[0] - extent(pixelsNear(await shoot(), RED, 120)).left) / radius;
  await open({ ...PLAIN, ...sideways(40, 0.3) });
  const original = await height();
  await update({ arcHeight: 0.6 });
  const heightOnly = await height();
  await update(sideways(40, 0.6));
  const second = await height();
  await update(sideways(40, 0.3));
  const together = await height();
  await update(sideways(40, 0.3));
  const repeated = await height();
  await update(sideways(72, 0.3));
  const long = await height();
  const opposite = (id: object) => ({ centre: [0, 0], arcs: [{ from: [0, 0], to: [0, 180], ...id }] });
  const withId = await page.evaluate((state) => window.probe.updateMessage(state), opposite({ id: "far" }));
  const withoutId = await page.evaluate((state) => window.probe.updateMessage(state), opposite({}));
  await open({ ...PLAIN, offset: [100, 0] });
  const shifted = extent(drawnPixels(await shoot()));
  const offsetMove = (shifted.left + shifted.right) / 2 - MIDDLE[0];
  result["accepted_but_wrong"] = {
    arc_height_alone_redraws_arcs: Math.abs(heightOnly - original) > 0.02,
    arc_height_sent_with_arcs_is_one_update_late: Math.abs(together - second) < 0.005 && Math.abs(repeated - original) < 0.005 && Math.abs(second - original) > 0.05,
    arc_of_80_degrees_clears_globe: original > 1,
    arc_of_144_degrees_clears_globe: long > 1,
    opposite_ends_with_id_throws: withId !== null,
    opposite_ends_without_id_throws: withoutId !== null,
    offset_100_moves_globe_px: Math.round(offsetMove),
  };
  measured["arc_middle_over_radius"] = { original, heightOnly, second, together, repeated, long };
  measured["opposite_ends_error"] = withId;
}

async function addLitTile(): Promise<void> {
  await open({
    ...PLAIN, shading: 1, dark: 1, centre: [-40, 25], baseColor: [0.3, 0.3, 0.3], glowColor: [0.2, 0.3, 0.6], markerColor: [1, 0.6, 0.2], arcColor: [1, 0.6, 0.2],
    markers: CITIES.map(({ location }) => ({ location, size: 0.05 })), arcs: [{ from: [40.7128, -74.006], to: [51.5074, -0.1278] }],
  });
  tiles.push({ png: await shootPng(), rings: [] });
}

// === PAGE ===

async function open(options: object, shape: PageShape = {}): Promise<void> {
  await page.evaluate(([settings, layout]) => window.probe.open(settings, layout), [options, shape] as const);
}

async function update(state: object): Promise<void> {
  await page.evaluate((next) => window.probe.update(next), state);
}

async function label(): Promise<LabelState> {
  await settleFrame(page);
  return page.evaluate(() => window.probe.labelState());
}

async function shootPng(): Promise<Buffer> {
  await settleFrame(page);
  return page.screenshot({ type: "png", omitBackground: true });
}

async function shoot(): Promise<Pixels> {
  return decode(await shootPng());
}

// === MEASURING ===

function globeProjection([longitude, latitude]: Centre, radius: number) {
  return geoOrthographic().rotate([-longitude, -latitude]).scale((radius * (BASE_RADIUS + ELEVATION)) / BASE_RADIUS).translate(MIDDLE);
}

async function decode(png: Buffer): Promise<Pixels> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Centres of the pixels that `keep` accepts, in canvas coordinates. */
function select({ data, width, height }: Pixels, keep: (red: number, green: number, blue: number, alpha: number) => boolean): Point[] {
  const points: Point[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      if (keep(data[at]!, data[at + 1]!, data[at + 2]!, data[at + 3]!)) points.push([x + 0.5, y + 0.5]);
    }
  }
  return points;
}

function pixelsNear(pixels: Pixels, [red, green, blue]: Colour, tolerance: number): Point[] {
  return select(pixels, (r, g, b, a) => a > 128 && Math.hypot(r - red, g - green, b - blue) <= tolerance);
}

function drawnPixels(pixels: Pixels): Point[] {
  return select(pixels, (_red, _green, _blue, alpha) => alpha > 128);
}

/** Width out to the last pixel with any alpha: cobe fades its unlit edge inwards, over the globe's outermost pixel. */
function widthOfDrawn(pixels: Pixels): number {
  return extent(select(pixels, (_red, _green, _blue, alpha) => alpha > 0)).width;
}

/** Share of white land-dot pixels within 9 px of the canvas centre. */
function landShare(pixels: Pixels): number {
  const nearCentre = drawnPixels(pixels).filter((point) => distance(point, MIDDLE) <= 9).length;
  return pixelsNear(pixels, [255, 255, 255], 120).filter((point) => distance(point, MIDDLE) <= 9).length / nearCentre;
}

function centroid(points: Point[]): Point {
  return [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, y]) => sum + y, 0) / points.length];
}

function extent(points: Point[]): { left: number; right: number; width: number; height: number } {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of points) {
    left = Math.min(left, x - 0.5);
    right = Math.max(right, x + 0.5);
    top = Math.min(top, y - 0.5);
    bottom = Math.max(bottom, y + 0.5);
  }
  return { left, right, width: right - left, height: bottom - top };
}

function nearest(points: Point[], target: Point): number {
  return points.reduce((best, point) => Math.min(best, distance(point, target)), Infinity);
}

function distance([ax, ay]: Point, [bx, by]: Point): number {
  return Math.hypot(ax - bx, ay - by);
}

/** Three tiles a row at half size; thin rings mark the positions d3-geo expects. */
async function writeSheet(): Promise<void> {
  const [tileWidth, tileHeight, columns] = [WIDTH / 2, HEIGHT / 2, 3];
  const composites = await Promise.all(tiles.map(async ({ png, rings }, index) => {
    const circles = rings.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="none" stroke="#fff" stroke-width="1.5"/>`).join("");
    const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">${circles}</svg>`);
    const marked = await sharp(png).composite([{ input: overlay }]).png().toBuffer();
    return { input: await sharp(marked).resize(tileWidth, tileHeight).png().toBuffer(), left: (index % columns) * tileWidth, top: Math.floor(index / columns) * tileHeight };
  }));
  await sharp({ create: { width: columns * tileWidth, height: Math.ceil(tiles.length / columns) * tileHeight, channels: 3, background: "#0b1220" } })
    .composite(composites).png().toFile(join(output, "sheet.png"));
}
