// Compares CesiumJS screenshots with the judge in geodesy.ts, then records traps and network use.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, openScenePage, settleFrame, shuffle, type OpenScenePage } from "@vcr/capture";
import sharp from "sharp";
// @ts-expect-error plain JavaScript shared with the browser
import * as plan from "./flight.js";
import { Camera, direct, inverse, rhumbLine, toEarthCentred, type Place, type Point, type View } from "./geodesy.js";
import { LandMask } from "./land.js";

type Colour = [number, number, number];
interface Pixels { data: Buffer; width: number; height: number }
interface Marker extends Place { colour: string; clamp?: boolean }
interface Draws { nothing: boolean; clock_moved: boolean; globe_colour_changed: boolean; request_render: boolean }
interface Probe {
  open(options?: { width?: number; height?: number; land?: boolean; rowsFromSouth?: boolean }): Promise<void>;
  camera(view: View): void;
  cameraWithSetView(view: View): void;
  tilt(view: View): { degrees: number; reportedPitch: number };
  places(list: Marker[]): void;
  line(ends: Place[], arcType: string): void;
  settle(): Promise<number>;
  renderOnce(): void;
  pending(): { tilesLoaded: boolean; entitiesReady: boolean };
  depthTestAgainstTerrain(on: boolean): void;
  requestRender(maximumRenderTimeChange: number): Promise<Draws>;
  flyWithClockStopped(): Promise<{ partWay: number; clockMoved: boolean }>;
  twoSampleHeight(from: Place, to: Place): number;
  degreesAsRadians(): number;
  credits(): Promise<{ images: string[]; text: string; withoutLogo: number }>;
  defaults(): Promise<{ layers: number; layerReady: boolean; tilesLoaded: boolean; clockAnimates: boolean }>;
  tokenAudience(): string;
}
declare const window: { probe: Probe; __scene: { seek(t: number): void; settled(): Promise<number> } };

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, "output");
const [WIDTH, HEIGHT, FPS] = [960, 540, 8];
const FRAMES = Array.from({ length: plan.DURATION * FPS }, (_, frame) => frame);
const LAND: Colour = [0x5b, 0x7f, 0x95];
const SEA: Colour = [0x16, 0x32, 0x4f];
const RED: Colour = [255, 0, 0];
const { LONDON, TOKYO } = plan as { LONDON: Place; TOKYO: Place };
const ROUTE = inverse(LONDON, TOKYO);
/** Degrees from the horizon within which a marker or line may be cut; counted, not judged. */
const HORIZON_BAND = 1.5;

const PLACES: Marker[] = ([
  [-74, 40.7], [-0.45, 51.5], [139.8, 35.5], [151.2, -33.9], [18.4, -33.9], [-46.6, -23.6], [-157.9, 21.3], [77.2, 28.6], [-149.9, 61.2], [0, -80], [179.5, -17], [37, 0],
] as const).map(([longitude, latitude], index) => ({ longitude, latitude, colour: hue(index * 30) }));
const VIEWS: View[] = [
  { longitude: 0, latitude: 0, height: 2.2e7, heading: 0, pitch: -90, roll: 0 },
  { longitude: 100, latitude: -20, height: 1.6e7, heading: 30, pitch: -80, roll: 0 },
  { longitude: -100, latitude: 20, height: 1.8e7, heading: -40, pitch: -80, roll: 25 },
  { longitude: 20, latitude: -65, height: 1.4e7, heading: 200, pitch: -80, roll: 0 },
  { longitude: 179, latitude: 5, height: 2e7, heading: 90, pitch: -85, roll: -50 },
  { longitude: -8, latitude: 44, height: 1.2e6, heading: 35, pitch: -45, roll: 10 },
];

/** No name resolution, and run.sh points every proxy variable at a dead port, so a request for any other host fails here. */
const OFFLINE = ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"];

mkdirSync(output, { recursive: true });
const mask = new LandMask(join(here, "node_modules/world-atlas/land-50m.json"));
const result: Record<string, unknown> = { cesium: versionOf("cesium") };
const measured: Record<string, unknown> = {};
const startedAt = performance.now();
const tiles: Array<{ png: Buffer; rings: Point[] }> = [];

checkJudge();
await checkScene();
await checkProbes();
recordBuilds();
await writeSheet();
measured["total_seconds"] = (performance.now() - startedAt) / 1000;
writeFileSync(join(output, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
writeFileSync(join(output, "measured.json"), `${JSON.stringify(measured, null, 2)}\n`);

// === JUDGE ===

function checkJudge(): void {
  const degrees = (d: number, m: number, s: number): number => Math.sign(d) * (Math.abs(d) + m / 60 + s / 3600);
  // Published worked example on GRS80: Flinders Peak to Buninyong.
  const line = inverse({ latitude: degrees(-37, 57, 3.7203), longitude: degrees(144, 25, 29.5244) }, { latitude: degrees(-37, 39, 10.1561), longitude: degrees(143, 55, 35.3839) });
  const end = direct(LONDON, ROUTE.azimuth, ROUTE.distance);
  result["judge"] = {
    published_line_m: Number(line.distance.toFixed(3)),
    direct_reaches_tokyo: Math.hypot(end.latitude - TOKYO.latitude, end.longitude - TOKYO.longitude) < 1e-9,
  };
  measured["route_km"] = ROUTE.distance / 1000;
}

// === SCENE ===

async function checkScene(): Promise<void> {
  const scene = await openLogged("scene.html", "scene");
  const sequential: string[] = [];
  const cities = tally();
  const aircraft = tally();
  const land: LandCount = { judged: 0, wrong: 0, examples: [] };
  const routeGaps: number[] = [];
  const renders: number[] = [];
  const framesStartedAt = performance.now();
  let shuffled: string[];
  measured["chromium"] = scene.page.context().browser()?.version();
  try {
    for (const frame of FRAMES) {
      const png = await sceneFrame(scene, frame, renders);
      sequential[frame] = hash(png);
      writeFileSync(join(output, `frame-${String(frame).padStart(2, "0")}.png`), png);
      const camera = new Camera(plan.cameraAt(frame / FPS), WIDTH, HEIGHT, plan.FOV_DEGREES);
      const pixels = await decode(png);
      const share: number = plan.progressAt(frame / FPS);
      const plane = { ...direct(LONDON, ROUTE.azimuth, ROUTE.distance * share), height: plan.CRUISE_HEIGHT as number };
      const planePoint = camera.project(toEarthCentred(plane));
      const marks = [planePoint, camera.project(toEarthCentred(LONDON)), camera.project(toEarthCentred(TOKYO))];
      judgeMarker(camera, pixels, plane, "#ff0000", aircraft, [LONDON, TOKYO].map((city) => camera.project(toEarthCentred(city))));
      judgeMarker(camera, pixels, LONDON, "#00ff00", cities, [planePoint]);
      judgeMarker(camera, pixels, TOKYO, "#ff00ff", cities, [planePoint]);
      if (share > 0.02) routeGaps.push(...gapsToDrawn(camera, geodesic(share), pixelsNear(pixels, [255, 255, 255], 90), marks));
      if (frame % 6 === 0) addCounts(land, judgeLand(camera, pixels, marks, geodesic(share)));
      if (frame % 5 === 0) tiles.push({ png, rings: planePoint ? [planePoint] : [] });
    }
    measured["seconds_per_frame"] = (performance.now() - framesStartedAt) / 1000 / FRAMES.length;
    shuffled = await hashesInOrder(scene, shuffle(FRAMES, 7));
  } finally {
    await scene.close();
  }
  const again = await openLogged("scene.html", "again");
  const some = shuffle(FRAMES, 11).slice(0, 4);
  const fresh = await hashesInOrder(again, some).finally(() => again.close());
  const plain = await captureFrames({ sceneFile: join(here, "scene.html"), width: WIDTH, height: HEIGHT, fps: FPS, frames: [0, 1], chromiumArgs: OFFLINE });

  result["frame_order"] = {
    frames: FRAMES.length,
    distinct_frames: new Set(sequential).size,
    shuffled_matches_sequential: FRAMES.every((frame) => shuffled[frame] === sequential[frame]),
    second_browser_matches: some.every((frame) => fresh[frame] === sequential[frame]),
    control_plain_capture_matches: plain.hashes.every((value, frame) => value === sequential[frame]),
  };
  result["scene_positions"] = {
    cities: outcome(cities), aircraft: outcome(aircraft),
    route_within_1_5px: Math.max(...routeGaps) <= 1.5,
    land_pixels_wrong: land.wrong,
  };
  measured["scene"] = { cities, aircraft, route_max_px: Math.max(...routeGaps), land, renders };
  measured["plain_capture_frames_right"] = plain.hashes.filter((value, frame) => value === sequential[frame]).length;
  recordServed(networkLog("scene"));
}

async function sceneFrame({ page }: OpenScenePage, frame: number, renders?: number[]): Promise<Buffer> {
  const count = await page.evaluate((t) => { window.__scene.seek(t); return window.__scene.settled(); }, frame / FPS);
  renders?.push(count);
  await settleFrame(page);
  return page.screenshot({ type: "png" });
}

async function hashesInOrder(scene: OpenScenePage, order: number[]): Promise<string[]> {
  const hashes: string[] = [];
  for (const frame of order) hashes[frame] = hash(await sceneFrame(scene, frame));
  return hashes;
}

// === PROBES ===

async function checkProbes(): Promise<void> {
  const scene = await openLogged("probe.html", "probe");
  const { page } = scene;
  const shoot = async (keep: Point[] | null = null): Promise<Pixels> => {
    await settleFrame(page);
    const png = await page.screenshot({ type: "png" });
    if (keep) tiles.push({ png, rings: keep });
    return decode(png);
  };
  const settled = async (keep: Point[] | null = null): Promise<Pixels> => {
    await page.evaluate(() => window.probe.settle());
    return shoot(keep);
  };
  const look = (view: View) => page.evaluate((next) => window.probe.camera(next), view);
  try {
    // Places seen from six directions, then the same with latitude and longitude swapped.
    const comparePlaces = async (list: Marker[], views: View[], keep: boolean, aim = look) => {
      await page.evaluate(() => window.probe.open());
      await page.evaluate((markers) => window.probe.places(markers), list);
      const counts = tally();
      for (const view of views) {
        await aim(view);
        const camera = new Camera(view, WIDTH, HEIGHT, plan.FOV_DEGREES);
        const rings = PLACES.filter((place) => camera.sees(toEarthCentred(place))).map((place) => camera.project(toEarthCentred(place))).filter((point) => point !== null);
        const pixels = await settled(keep ? rings : null);
        for (const place of PLACES) judgeMarker(camera, pixels, place, place.colour, counts, []);
      }
      return counts;
    };
    const right = await comparePlaces(PLACES, VIEWS, true);
    const swapped = await comparePlaces(PLACES.map((place) => ({ ...place, longitude: place.latitude, latitude: place.longitude })), VIEWS.slice(0, 1), false);
    const documented = await comparePlaces(PLACES, VIEWS.slice(1, 4), false, (view) => page.evaluate((next) => window.probe.cameraWithSetView(next), view));
    result["places"] = { ...outcome(right), control_swapped_within_1px: swapped.within };
    result["places_with_plain_setView_within_1px"] = documented.within === documented.visible;
    measured["places"] = { right, swapped, documented };

    // Lines of each arc type against the judge's geodesic and rhumb line.
    const view: View = { longitude: 70, latitude: 45, height: 9e6, heading: 0, pitch: -90, roll: 0 };
    const camera = new Camera(view, WIDTH, HEIGHT, plan.FOV_DEGREES);
    const straight = geodesic(1);
    const steady = rhumbLine(LONDON, TOKYO, 4000);
    const lines: Record<string, unknown> = {};
    let firstRender: Record<string, unknown> = {};
    const workers: string[] = [];
    for (const arcType of ["GEODESIC", "RHUMB", "NONE"]) {
      await page.evaluate(() => window.probe.open());
      await look(view);
      await page.evaluate(([ends, type]) => window.probe.line(ends, type), [[LONDON, TOKYO], arcType] as [Place[], string]);
      if (arcType === "GEODESIC") page.on("worker", (worker) => workers.push(worker.url()));
      if (arcType === "GEODESIC") {
        await page.evaluate(() => window.probe.renderOnce());
        const early = pixelsNear(await shoot(), RED, 120).length;
        firstRender = { route_drawn: early > 0, entities_ready: (await page.evaluate(() => window.probe.pending())).entitiesReady };
      }
      const drawn = pixelsNear(await settled([]), RED, 120);
      lines[arcType] = { from_geodesic_px: fit(camera, straight, drawn), from_rhumb_px: fit(camera, steady, drawn) };
    }
    const gap = (type: string, key: string) => (lines[type] as Record<string, number>)[key]!;
    result["arc_types"] = {
      geodesic_on_geodesic: gap("GEODESIC", "from_geodesic_px") <= 1.5,
      rhumb_on_rhumb_line: gap("RHUMB", "from_rhumb_px") <= 1.5,
      control_rhumb_on_geodesic: gap("RHUMB", "from_geodesic_px") <= 1.5,
      control_none_on_geodesic: gap("NONE", "from_geodesic_px") <= 1.5,
    };
    result["static_line_workers_come_from_blobs"] = workers.length > 0 && workers.every((url) => url.startsWith("blob:"));
    measured["arc_types"] = lines;

    // Land with tile rows counted from the wrong end, and the picture before tiles arrive.
    const europe: View = { longitude: 15, latitude: 45, height: 5e6, heading: 0, pitch: -90, roll: 0 };
    const europeCamera = new Camera(europe, WIDTH, HEIGHT, plan.FOV_DEGREES);
    await page.evaluate(() => window.probe.open({ land: true }));
    await look(europe);
    await page.evaluate(() => window.probe.renderOnce());
    const before = pixelsNear(await shoot(), LAND, 20).length;
    const after = await settled();
    const correct = judgeLand(europeCamera, after, [], []);
    await look({ ...europe, longitude: -100 });
    const staleTilesLoaded = (await page.evaluate(() => window.probe.pending())).tilesLoaded;
    await page.evaluate(() => window.probe.renderOnce());
    const tilesLoadedAfterRender = (await page.evaluate(() => window.probe.pending())).tilesLoaded;
    await page.evaluate(() => window.probe.open({ land: true, rowsFromSouth: true }));
    await look(europe);
    const upsideDown = judgeLand(europeCamera, await settled(), [], []);
    result["land"] = { wrong: correct.wrong, control_rows_from_south_wrong: upsideDown.wrong > 0 };
    result["one_render"] = {
      land_drawn: before > 100, ...firstRender,
      tiles_loaded_before_first_render_of_new_view: staleTilesLoaded, tiles_loaded_after_it: tilesLoadedAfterRender,
    };
    measured["land"] = { correct, upside_down_wrong: upsideDown.wrong, land_pixels_after_one_render: before, land_pixels_settled: pixelsNear(after, LAND, 20).length };

    // Heights: below the surface, clamped, and the field of view in a tall frame.
    const above: View = { longitude: 10, latitude: 20, height: 6e6, heading: 0, pitch: -60, roll: 0 };
    const aboveCamera = new Camera(above, WIDTH, HEIGHT, plan.FOV_DEGREES);
    const spot = { longitude: 10, latitude: 45 };
    const markerAt = async (marker: Marker, depthTest = false): Promise<Point[]> => {
      await page.evaluate(() => window.probe.open());
      await look(above);
      await page.evaluate(([list, on]) => { window.probe.depthTestAgainstTerrain(on); window.probe.places(list); }, [[marker], depthTest] as [Marker[], boolean]);
      return pixelsNear(await settled(), RED, 90);
    };
    const buried = { ...spot, height: -100_000, colour: "#ff0000" };
    const raised = { ...spot, height: 500_000, colour: "#ff0000" };
    const onGround = aboveCamera.project(toEarthCentred(spot))!;
    const inAir = aboveCamera.project(toEarthCentred(raised))!;
    const lifted = centroid(await markerAt(raised));
    const clamped = centroid(await markerAt({ ...raised, clamp: true }));
    result["heights"] = {
      height_500km_within_1px: distance(lifted, inAir) <= 1,
      clamp_to_ground_ignores_height: distance(clamped, onGround) <= 1,
      place_100km_underground_shows: (await markerAt(buried)).length > 0,
      underground_shows_with_depth_test: (await markerAt(buried, true)).length > 0,
    };
    measured["setView_tilt"] = await page.evaluate((view) => window.probe.tilt(view), above);
    measured["heights"] = { lifted, inAir, clamped, onGround };
    const [tallWidth, tallHeight] = [304, 540];
    await page.evaluate(([width, height]) => window.probe.open({ width, height }), [tallWidth, tallHeight] as const);
    await look(above);
    await page.evaluate((marker) => window.probe.places([marker]), { ...spot, colour: "#ff0000" });
    const tall = centroid(pixelsNear(await settled(), RED, 90));
    const expectedTall = new Camera(above, tallWidth, tallHeight, plan.FOV_DEGREES).project(toEarthCentred(spot))!;
    result["field_of_view_spans_longer_side"] = distance(tall, expectedTall) <= 1;
    measured["tall_frame"] = { tall, expectedTall };

    // Clocks, units and credits.
    const flight = await page.evaluate(() => window.probe.flyWithClockStopped());
    const middleKm = (await page.evaluate(([from, to]) => window.probe.twoSampleHeight(from, to), [LONDON, TOKYO] as const)) / 1000;
    const pitch = await page.evaluate(() => window.probe.degreesAsRadians());
    await page.evaluate(() => window.probe.open({ land: true }));
    await settled();
    const credits = await page.evaluate(() => window.probe.credits());
    result["silent"] = {
      fly_to_moves_camera_with_clock_stopped: flight.partWay > 1000 && !flight.clockMoved,
      two_samples_put_aircraft_underground: middleKm < -1000,
      pitch_minus_45_as_radians_is_accepted: Math.abs(pitch + 45) > 1,
    };
    result["request_render_mode_draws"] = {
      default: await page.evaluate(() => window.probe.requestRender(0)),
      maximum_change_infinity: await page.evaluate(() => window.probe.requestRender(Infinity)),
    };
    result["credits"] = credits;
    measured["silent"] = { flight, middleKm, pitch };
    result["default_token_audience"] = await page.evaluate(() => window.probe.tokenAudience());
  } finally {
    await scene.close();
  }
  const defaults = await openLogged("probe.html", "defaults");
  const state = await defaults.page.evaluate(() => window.probe.defaults()).finally(() => defaults.close());
  const remote = (name: string): string[] => [...new Set(networkLog(name).map((url) => url.hostname))].filter((host) => host !== "127.0.0.1").sort();
  result["remote_hosts_asked_for"] = { scene: remote("scene"), again: remote("again"), probes: remote("probe"), control_default_widget: remote("defaults") };
  result["default_widget_offline"] = state;

}

/** The minified build that a page normally loads leaves out the argument checks. */
function recordBuilds(): void {
  const load = createRequire(import.meta.url);
  const outcomes = ["CesiumUnminified", "Cesium"].map((build) => {
    const { Cartesian3 } = load(join(here, `node_modules/cesium/Build/${build}/index.cjs`)) as { Cartesian3: { fromDegrees(longitude?: number, latitude?: number): { x: number } } };
    const attempt = (...values: [number?, number?]): string => {
      try { return Number.isNaN(Cartesian3.fromDegrees(...values).x) ? "NaN" : "accepted"; } catch { return "throws"; }
    };
    return { latitude_missing: attempt(139.65), latitude_139: attempt(35.68, 139.65) };
  });
  result["bad_input"] = { unminified: outcomes[0], minified: outcomes[1] };
}

// === NETWORK ===

async function openLogged(file: string, name: string): Promise<OpenScenePage> {
  return openScenePage({ sceneFile: join(here, file), width: WIDTH, height: HEIGHT, chromiumArgs: [...OFFLINE, `--log-net-log=${join(output, `net-${name}.json`)}`] });
}

/** Every http(s) or ws(s) URL in Chromium's own network log. Read after the browser has closed. */
function networkLog(name: string): URL[] {
  const text = readFileSync(join(output, `net-${name}.json`), "utf8");
  return [...new Set([...text.matchAll(/"url":"((?:https?|wss?):[^"]+)"/g)].map((match) => match[1]!))].map((url) => new URL(url));
}

function recordServed(urls: URL[]): void {
  const files = [...new Set(urls.map((url) => decodeURIComponent(url.pathname)))].filter((path) => path !== "/").map((path) => ({ path, bytes: statSync(join(here, path), { throwIfNoEntry: false })?.size ?? null })).sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));
  const cesium = files.filter(({ path }) => path.includes("/cesium/"));
  result["served"] = { cesium_files: cesium.map(({ path }) => path.replace("/node_modules/cesium/Build/Cesium/", "").replace(/_\d+\.json$/, "_N.json")).sort() };
  measured["served"] = { files, cesium_bytes: cesium.reduce((sum, { bytes }) => sum + (bytes ?? 0), 0) };
}

// === MEASURING ===

interface LandCount { judged: number; wrong: number; examples: object[] }
interface Tally { visible: number; within: number; missing: number; hidden: number; hiddenShowing: number; edge: number; maxError: number }

function tally(): Tally { return { visible: 0, within: 0, missing: 0, hidden: 0, hiddenShowing: 0, edge: 0, maxError: 0 }; }

function outcome({ visible, within, hidden, hiddenShowing }: Tally) {
  return { visible, within_1px: within, behind_globe: hidden, behind_globe_showing: hiddenShowing };
}

/** Adds one marker to the tally. Off-frame, at the horizon, or touching another dot: counted as `edge`, not judged. */
function judgeMarker(camera: Camera, pixels: Pixels, place: Place, colour: string, counts: Tally, cover: Array<Point | null>): void {
  const found = pixelsNear(pixels, rgb(colour), 60);
  const inside = camera.degreesInsideHorizon(place);
  const expected = camera.project(toEarthCentred(place));
  if (expected === null || inside < 0) {
    // A 12 px dot faces the camera, so just past the horizon part of it stands clear of the globe.
    if (expected && !around(expected, 8).every((point) => camera.unproject(point))) { counts.edge += 1; return; }
    counts.hidden += 1;
    if (found.length) counts.hiddenShowing += 1;
    return;
  }
  const [x, y] = expected;
  const inFrame = x > 10 && x < WIDTH - 10 && y > 10 && y < HEIGHT - 26;
  if (inside < HORIZON_BAND || !inFrame || cover.some((point) => point && distance(point, expected) < 16)) { counts.edge += 1; return; }
  counts.visible += 1;
  if (!found.length) { counts.missing += 1; return; }
  const error = distance(centroid(found), expected);
  counts.maxError = Math.max(counts.maxError, error);
  if (error <= 1) counts.within += 1;
}

function around([x, y]: Point, radius: number): Point[] {
  return Array.from({ length: 16 }, (_, i): Point => [x + radius * Math.cos((i * Math.PI) / 8), y + radius * Math.sin((i * Math.PI) / 8)]);
}

function geodesic(share: number): Place[] {
  const count = Math.max(2, Math.ceil(4000 * share));
  return Array.from({ length: count + 1 }, (_, i) => direct(LONDON, ROUTE.azimuth, (ROUTE.distance * share * i) / count));
}

function onScreen(camera: Camera, line: Place[], insideHorizon: number): Point[] {
  return line.filter((place) => camera.degreesInsideHorizon(place) > insideHorizon).map((place) => camera.project(toEarthCentred(place)))
    .filter((point): point is Point => point !== null && point[0] > 2 && point[0] < WIDTH - 2 && point[1] > 2 && point[1] < HEIGHT - 26);
}

/** Distances from the judged line to drawn pixels, leaving out what the dots cover. */
function gapsToDrawn(camera: Camera, line: Place[], drawn: Point[], marks: Array<Point | null> = []): number[] {
  return onScreen(camera, line, HORIZON_BAND).filter((point, i) => i % 8 === 0 && !marks.some((mark) => mark && distance(mark, point) < 9)).map((point) => nearest(drawn, point));
}

/** Worst distance either way between a drawn line and a judged one. */
function fit(camera: Camera, line: Place[], drawn: Point[]): number {
  const judged = onScreen(camera, line, 0);
  return Math.max(...gapsToDrawn(camera, line, drawn), ...drawn.map((point) => nearest(judged, point)));
}

/** Grid pixels whose 3 px neighbourhood is all land or all sea, against the drawn colour. */
function judgeLand(camera: Camera, pixels: Pixels, marks: Array<Point | null>, line: Place[]): LandCount {
  const counts: LandCount = { judged: 0, wrong: 0, examples: [] };
  const route = onScreen(camera, line, 0).filter((_, i) => i % 4 === 0);
  for (let row = 3; row < HEIGHT - 26; row += 8) {
    for (let column = 3; column < WIDTH; column += 8) {
      const here: Point = [column + 0.5, row + 0.5];
      if (marks.some((mark) => mark && Math.abs(here[0] - mark[0]) < 60 && Math.abs(here[1] - mark[1]) < 45)) continue;
      const place = camera.unproject(here);
      if (!place || camera.degreesInsideHorizon(place) < HORIZON_BAND || nearest(route, here) < 6) continue;
      const isLand = mask.contains(place);
      const changes = (step: number): boolean => {
        for (let dy = -3; dy <= 3; dy += step) {
          for (let dx = -3; dx <= 3; dx += step) {
            const near = Math.hypot(dx, dy) <= 3 ? camera.unproject([here[0] + dx, here[1] + dy]) : place;
            if (!near || mask.contains(near) !== isLand) return true;
          }
        }
        return false;
      };
      if (changes(3)) continue;
      const at = (row * pixels.width + column) * 4;
      const seen: Colour = [pixels.data[at]!, pixels.data[at + 1]!, pixels.data[at + 2]!];
      const matches = Math.hypot(...difference(seen, isLand ? LAND : SEA)) <= 12;
      // A finer search before calling it wrong: islands can be smaller than the first search's 3 px step.
      if (!matches && counts.wrong < 50 && changes(0.25)) continue;
      counts.judged += 1;
      if (!matches) { counts.wrong += 1; counts.examples.push({ pixel: here, place, seen }); }
    }
  }
  return counts;
}

function addCounts(total: LandCount, more: LandCount): void {
  total.judged += more.judged;
  total.wrong += more.wrong;
  total.examples.push(...more.examples);
}

async function decode(png: Buffer): Promise<Pixels> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function pixelsNear({ data, width, height }: Pixels, colour: Colour, tolerance: number): Point[] {
  const points: Point[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      if (Math.hypot(data[at]! - colour[0], data[at + 1]! - colour[1], data[at + 2]! - colour[2]) <= tolerance) points.push([x + 0.5, y + 0.5]);
    }
  }
  return points;
}

function difference(a: Colour, b: Colour): Colour { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function centroid(points: Point[]): Point { return [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, y]) => sum + y, 0) / points.length]; }
function distance(a: Point, b: Point): number { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
function nearest(points: Point[], target: Point): number { return points.reduce((best, point) => Math.min(best, distance(point, target)), Infinity); }
function hash(data: Buffer): string { return createHash("sha256").update(data).digest("hex"); }
function rgb(colour: string): Colour { return [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)) as Colour; }
function hue(degrees: number): string {
  const level = (shift: number): string => {
    const k = (shift + degrees / 30) % 12;
    return Math.round(255 * (0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${level(0)}${level(8)}${level(4)}`;
}
function versionOf(name: string): string { return (JSON.parse(readFileSync(join(here, `node_modules/${name}/package.json`), "utf8")) as { version: string }).version; }

/** Three tiles a row at half size; rings mark where the judge expects a mark. */
async function writeSheet(): Promise<void> {
  const [width, height, columns] = [WIDTH / 2, HEIGHT / 2, 3];
  const composites = await Promise.all(tiles.map(async ({ png, rings }, index) => {
    const circles = rings.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="none" stroke="#fff" stroke-width="1.5"/>`).join("");
    const marked = await sharp(png).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">${circles}</svg>`) }]).png().toBuffer();
    return { input: await sharp(marked).resize(width, height).png().toBuffer(), left: (index % columns) * width, top: Math.floor(index / columns) * height };
  }));
  await sharp({ create: { width: columns * width, height: Math.ceil(tiles.length / columns) * height, channels: 3, background: "#05080f" } }).composite(composites).png().toFile(join(output, "sheet.png"));
}
