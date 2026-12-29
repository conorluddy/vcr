// Renders scenes with mapcast and judges the pixels with judge.ts. Facts go to output/result.json, measurements to output/measured.json.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Page, Browser } from "playwright";
import { Ajv2020 } from "ajv/dist/2020.js";
import sharp from "sharp";
import { awayFromEdges, expectedMask, frameBoxes, loadAtlas, mercator, type Country, type View } from "./judge.js";

interface Payload { countries: Array<{ name: string; frameBox: number[]; polygons: number[][][][] }>; width: number; height: number }
interface Mapcast {
  prepare(scene: unknown): Promise<Payload>;
  openPage(payload: Payload): Promise<{ browser: Browser; page: Page }>;
}
interface Feature { properties: Record<string, string> }
interface Geo { findCountry(features: Feature[], query: string): Feature }
type Scene = Record<string, unknown>;
type Rgb = [number, number, number];
interface Picture { data: Uint8Array; width: number; height: number }

const mapcast = (await import("mapcast" as string)) as Mapcast;
const geo = (await import(new URL("node_modules/mapcast/src/geo.js", import.meta.url).href)) as Geo;
const atlas = loadAtlas("node_modules/world-atlas/countries-10m.json");
const byName = (name: string): Country => atlas.find((country) => country.name === name) ?? fail(`world-atlas has no ${name}`);
const facts: Record<string, unknown> = {};
const measured: Record<string, unknown> = {};
const FETCH_LOG = "output/fetch.log";
const [WIDTH, HEIGHT, FRAMES] = [640, 360, 30];
const began = Date.now();
const lap = (what: string): void => console.log(`${what} ${((Date.now() - began) / 1000).toFixed(1)}s`);
mkdirSync("output/work", { recursive: true });

function fail(message: string): never { throw new Error(message); }
const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

function cli(scene: Scene | string, out: string, extra: string[] = [], env: Record<string, string> = {}): { code: number | null; text: string } {
  const file = typeof scene === "string" ? scene : `output/work/${out.replace(/\W/g, "_")}.json`;
  if (typeof scene !== "string") writeFileSync(file, JSON.stringify(scene));
  const run = spawnSync("node_modules/.bin/mapcast", ["render", file, "-o", `output/${out}`, ...extra], { encoding: "utf8", timeout: 60_000, env: { ...process.env, ...env } });
  return { code: run.status, text: `${run.stdout}${run.stderr}`.trim() };
}

async function read(source: string | Buffer): Promise<Picture> {
  const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

let chromium = "";
/** The tool's own still route (draw, then a PNG screenshot) at several times in one browser. */
async function stills(scene: Scene, times: number[]): Promise<Picture[]> {
  const { browser, page } = await mapcast.openPage(await mapcast.prepare(scene));
  try {
    chromium = browser.version();
    const pictures: Picture[] = [];
    for (const time of times) {
      await page.evaluate((t) => { (window as unknown as { mapcast: { draw(t: number): void } }).mapcast.draw(t); }, time);
      pictures.push(await read(await page.screenshot({ type: "png" })));
    }
    return pictures;
  } finally { await browser.close(); }
}

const same = (a: Picture, b: Picture): boolean => Buffer.compare(a.data, b.data) === 0;
const meanDifference = (a: Uint8Array, b: Uint8Array): number => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]!), 0) / a.length;
const changed = (a: Picture, b: Picture, i: number): boolean => [0, 1, 2].some((c) => Math.abs(a.data[i * 3 + c]! - b.data[i * 3 + c]!) > 12);
const worstChannel = (a: Rgb, b: Rgb): number => Math.max(...a.map((value, c) => Math.abs(value - b[c]!)));

function median(picture: Picture, keep: (i: number) => boolean): Rgb {
  const channels: number[][] = [[], [], []];
  for (let i = 0; i < picture.width * picture.height; i += 1) if (keep(i)) channels.forEach((channel, c) => channel.push(picture.data[i * 3 + c]!));
  return channels.map((channel) => channel.sort((a, b) => a - b)[channel.length >> 1] ?? -1) as Rgb;
}

/** Counts pixels, away from borders and the legend, where "was filled" disagrees with the judge. */
function wrongPixels(before: Picture, after: Picture, mask: Uint8Array, legend = false): { judged: number; filled: number; wrong: number } {
  const clear = awayFromEdges(mask, after.width, after.height, 3);
  const counts = { judged: 0, filled: 0, wrong: 0 };
  clear.forEach((ok, i) => {
    if (ok === 0 || (legend && i % after.width < 160 && i > after.width * (after.height - 66))) return;
    counts.judged += 1;
    if (mask[i]! > 0) counts.filled += 1;
    if (changed(before, after, i) !== mask[i]! > 0) counts.wrong += 1;
  });
  return counts;
}

function decode(file: string, filter = "null"): Uint8Array[] {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", filter, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 });
  const size = WIDTH * HEIGHT * 3;
  return Array.from({ length: raw.length / size }, (_, n) => raw.subarray(n * size, (n + 1) * size));
}

function probe(file: string): Record<string, string> {
  const text = execFileSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v", "-show_entries", "stream=width,height,avg_frame_rate,nb_read_frames,duration,color_space,color_range,color_primaries,pix_fmt", "-of", "default=nw=1", file], { encoding: "utf8" });
  return Object.fromEntries(text.trim().split("\n").map((line) => line.split("=") as [string, string]));
}

/** Puts single-grey tiles in the cache for every tile a still view needs. The tool takes the next whole zoom level up. */
async function seedTiles(shot: View, greyOf: (x: number, y: number) => number): Promise<{ zoom: number; files: string[]; tileAt(i: number): [number, number, number] }> {
  const zoom = Math.ceil(Math.log2((shot.pixelsPerDegree * 360) / 256));
  const size = 360 / 2 ** zoom;
  const tileAt = (i: number): [number, number, number] => {
    const x = (shot.centre[0] + ((i % shot.width) + 0.5 - shot.width / 2) / shot.pixelsPerDegree + 180) / size;
    const y = (180 - (shot.centre[1] + (shot.height / 2 - Math.floor(i / shot.width) - 0.5) / shot.pixelsPerDegree)) / size;
    return [Math.floor(x), Math.floor(y), Math.min(x % 1, 1 - (x % 1), y % 1, 1 - (y % 1)) * size * shot.pixelsPerDegree];
  };
  const keys = [...new Set(Array.from({ length: shot.width * shot.height }, (_, i) => tileAt(i).slice(0, 2).join("/")))];
  const files: string[] = [];
  for (const key of keys) {
    const [x, y] = key.split("/").map(Number) as [number, number];
    const grey = greyOf(x, y);
    const file = `output/data/tiles/satellite/${zoom}/${key}.jpg`;
    mkdirSync(`output/data/tiles/satellite/${zoom}/${x}`, { recursive: true });
    await sharp({ create: { width: 256, height: 256, channels: 3, background: { r: grey, g: grey, b: grey } } }).jpeg({ quality: 100 }).toFile(file);
    files.push(file);
  }
  return { zoom, files, tileAt };
}

// ---- main scene: checks 1 to 7 ----
const scene = JSON.parse(readFileSync("scene.json", "utf8")) as Scene & { data: { values: Record<string, number> } };
const values = Object.entries(scene.data.values);
const first = cli("scene.json", "clip.mp4");
if (first.code !== 0) fail(first.text);
const video = probe("output/clip.mp4");
facts["format"] = { frames: Number(video["nb_read_frames"]), size: `${video["width"]}x${video["height"]}`, rate: video["avg_frame_rate"], seconds: Number(video["duration"]), pixels: video["pix_fmt"] };

const frames = decode("output/clip.mp4");
const order = Array.from({ length: FRAMES }, (_, i) => (i * 29 + 7) % FRAMES);
const shuffled = await stills(scene, [...order.map((n) => n / 24), 1.25]); // the last one is what a still shows by default
measured["versions"] = { mapcast: (JSON.parse(readFileSync("node_modules/mapcast/package.json", "utf8")) as { version: string }).version, chromium };
const still = order.map((_, n) => shuffled[order.indexOf(n)]!);
let [judgedFrames, rightFrames] = [0, 0];
for (let n = 1; n < FRAMES - 1; n += 1) {
  if (same(still[n]!, still[n - 1]!) || same(still[n]!, still[n + 1]!)) continue;
  // Only the samples that move are compared, or compression noise elsewhere hides a slow fade.
  const [before, after] = [still[n - 1]!.data, still[n + 1]!.data];
  const moving = [...before.keys()].filter((i) => Math.abs(before[i]! - after[i]!) > 2);
  const [previous, own, next] = [n - 1, n, n + 1].map((m) => moving.reduce((sum, i) => sum + Math.abs(frames[n]![i]! - still[m]!.data[i]!), 0)) as Rgb;
  const [stillBefore, stillAfter] = [-1, 1].map((step) => moving.some((i) => still[n]!.data[i] !== still[n + step]!.data[i]));
  if (!stillBefore || !stillAfter) continue; // no movement to tell the two apart
  judgedFrames += 1;
  if (own < previous && own < next) rightFrames += 1;
  else console.log("not closest", n, moving.length, previous, own, next);
}
facts["frames_that_move"] = judgedFrames;
facts["moving_frames_closest_to_their_own_still"] = rightFrames;

const load = Array.from({ length: 2 }, () => spawn(process.execPath, ["-e", "for(;;);"], { stdio: "ignore", env: { PATH: process.env["PATH"] ?? "" } }));
lap("before the loaded run");
const second = cli("scene.json", "again.mp4");
load.forEach((busy) => busy.kill("SIGKILL"));
const again = decode("output/again.mp4");
facts["repeat_under_load_same_frames"] = second.code === 0 && again.length === frames.length && again.every((frame, n) => Buffer.compare(frame, frames[n]!) === 0);
const hash = (file: string): string => createHash("sha256").update(readFileSync(file)).digest("hex");
measured["mp4_sha256"] = [hash("output/clip.mp4"), hash("output/again.mp4")];

const png = shuffled[FRAMES]!;
const blank = still[0]!;
const countries = values.map(([name]) => byName(name));
const view = frameBoxes(countries.map((country) => country.mainlandBox()), WIDTH, HEIGHT);
const mask = expectedMask(countries, view);
const places = wrongPixels(blank, png, mask, true);
const control = wrongPixels(blank, png, expectedMask(countries, view, true), true);
measured["places"] = { ...places, control };
facts["places_wrong_pixels"] = places.wrong;
facts["places_control_linear_latitude_fails"] = control.wrong > 100;
facts["lesotho_left_unfilled"] = !changed(blank, png, pixelAt(view, 28.3, -29.5));

function pixelAt({ centre, pixelsPerDegree, width, height }: View, longitude: number, latitude: number): number {
  const x = Math.floor(width / 2 + (longitude - centre[0]) * pixelsPerDegree);
  const y = Math.floor(height / 2 - (mercator(latitude) - centre[1]) * pixelsPerDegree);
  return x < 0 || y < 0 || x >= width || y >= height ? -1 : y * width + x;
}

const clear = awayFromEdges(mask, WIDTH, HEIGHT, 3);
const inside = (index: number) => (i: number): boolean => clear[i] === 1 && mask[i] === index + 1;
const ramp = (value: number): Rgb => ([[255, 179], [225, 0], [77, 0]] as const).map(([low, high]) => Math.round(low + ((high - low) * value) / 100)) as Rgb;
const fills = values.map(([name, value], index) => {
  const drawn = median(png, inside(index));
  const legend = median(png, (i) => Math.abs((i % WIDTH) - (24.5 + 1.17 * value)) <= 1 && Math.abs(Math.floor(i / WIDTH) - 324) <= 1);
  return { name, value, asked: ramp(value), drawn, legend, worst: worstChannel(drawn, ramp(value)), worstToLegend: worstChannel(drawn, legend) };
});
measured["fills"] = fills;
facts["fills_in_data_order"] = fills.every((fill, i) => i === 0 || fill.drawn[1] < fills[i - 1]!.drawn[1]);
facts["fills_within_8_of_ramp"] = fills.every((fill) => fill.worst <= 8);
facts["fills_within_8_of_legend"] = fills.every((fill) => fill.worstToLegend <= 8);

const asTagged = meanDifference(frames[FRAMES - 1]!, still[FRAMES - 1]!.data);
const as709 = decode("output/clip.mp4", "scale=in_color_matrix=bt709:out_color_matrix=bt709")[FRAMES - 1]!;
const videoFill = (data: Uint8Array): number => Math.max(...values.map((_, index) => worstChannel(median({ data, width: WIDTH, height: HEIGHT }, inside(index)), median(still[FRAMES - 1]!, inside(index)))));
measured["video_colour"] = { asTagged: round(asTagged), as709: round(meanDifference(as709, still[FRAMES - 1]!.data)), worstFillAsTagged: videoFill(frames[FRAMES - 1]!), worstFillAs709: videoFill(as709) };
facts["video_tags"] = { matrix: video["color_space"], range: video["color_range"], primaries: video["color_primaries"] };
facts["video_matches_still_as_tagged"] = asTagged <= 4 && videoFill(frames[FRAMES - 1]!) <= 4;
facts["video_matches_still_read_as_709"] = videoFill(as709) <= 4;

facts["fetches_with_full_cache"] = existsSync(FETCH_LOG) ? readFileSync(FETCH_LOG, "utf8").trim().split("\n").length : 0;
const empty = cli("scene.json", "empty.mp4", [], { MAPCAST_CACHE: "output/work/empty-cache" });
facts["empty_cache"] = { exit: empty.code, fetches: readFileSync(FETCH_LOG, "utf8").trim().split("\n").map((url) => url.replace(/^.*\/geojson\//, "")), file: existsSync("output/empty.mp4") };

lap("before: check 8: names");
// ---- check 8: names ----
const features = (JSON.parse(readFileSync("output/data/natural-earth/ne_10m_admin_0_countries.geojson", "utf8")) as { features: Feature[] }).features;
const find = (query: string): Record<string, string> | undefined => { try { return geo.findCountry(features, query).properties; } catch { return undefined; } };
const results = atlas.map((country) => ({ country, found: find(country.name) }));
facts["names"] = {
  asked: results.length,
  refused: results.filter(({ found }) => found === undefined).map(({ country }) => country.name),
  wrong_country: results.filter(({ country, found }) => found && found["NAME"] !== country.name && found["ISO_N3_EH"] !== country.id).map(({ country, found }) => `${country.name} -> ${found!["NAME"]}`),
};
facts["names_find_their_country_or_fail"] = results.every(({ country, found }) => !found || found["NAME"] === country.name || found["ISO_N3_EH"] === country.id);
const codes = [...new Set(features.map(({ properties }) => properties["ISO_A3_EH"]!).filter((code) => code !== "-99"))];
facts["iso_a3_codes"] = { asked: codes.length, wrong_country: codes.filter((code) => find(code)?.["ISO_A3_EH"] !== code).length };
facts["short_or_misspelt"] = Object.fromEntries(["United", "South", "Austri", "Nig", "SLO", "", "DR Congo", "Holland", "Swaziland"].map((query) => [query || "(empty)", find(query)?.["NAME"] ?? "error"]));

// ---- the same trap in a picture ----
const small = { width: 480, height: 270, duration: 2, basemap: "paper", camera: "static", pov: "default" };
const uk = { ...small, data: { values: { "United Kingdom": 1, France: 0, Ireland: 0 } } };
const ukCli = cli(uk, "uk.png");
const ukNames = (await mapcast.prepare(uk)).countries.map((country) => country.name);
facts["united_kingdom_scene"] = { exit: ukCli.code, warned: /warning/i.test(ukCli.text), draws: ukNames };
facts["GBR_in_data"] = (await mapcast.prepare({ ...small, data: { values: { GBR: 1, France: 0 } } })).countries.map((country) => country.name);

lap("before: check 9: 180th meridian");
// ---- check 9: 180th meridian ----
/** The tool's own framing, so these judge shapes and wrapping, not framing. */
const toolView = (payload: Payload): View => {
  const boxes = payload.countries.map(({ frameBox }) => frameBox.map((v, i) => (i % 2 === 0 ? (v / 256) * 360 - 180 : 180 - (v / 256) * 360)));
  const [west, east, north, south] = [Math.min(...boxes.map((b) => b[0]!)), Math.max(...boxes.map((b) => b[2]!)), Math.max(...boxes.map((b) => b[1]!)), Math.min(...boxes.map((b) => b[3]!))];
  return { centre: [(west + east) / 2, (north + south) / 2], width: payload.width, height: payload.height, pixelsPerDegree: Math.min((payload.width * 0.72) / (east - west), (payload.height * 0.72) / (north - south)) };
};
// The whole world on paper takes several seconds to draw, so these are small.
const world = { ...small, width: 240, height: 135 };
const plain = (country: string, more: Scene = {}): Scene => ({ country, label: false, color: "#c8102e", ...more });
const meridian: Record<string, unknown> = {};
for (const [name, atlasName, place] of [["Russia", "Russia", [-173, 65]], ["Fiji", "Fiji", [179.37, -16.6]], ["USA", "United States of America", [-150, 64.5]]] as const) {
  const one = { ...world, highlights: [plain(name)] };
  const shot = toolView(await mapcast.prepare(one));
  const [longitude, latitude] = place;
  meridian[`${name}: far part in frame`] = [0, 360].some((turn) => pixelAt(shot, longitude + turn, latitude) >= 0);
  if (name === "USA") continue; // only the lower 48 states are in frame, so there is no wrapping to see
  const [before, after] = await stills(one, [0, 2]);
  const count = wrongPixels(before!, after!, expectedMask([byName(atlasName)], shot));
  measured[`meridian_${name}`] = count;
  meridian[`${name}: wrong pixels under 2% of the fill`] = count.wrong < count.filled / 50;
}
const spans: Record<string, unknown> = {};
for (const pair of [["Japan", "USA"], ["Fiji", "Samoa"]]) {
  const shot = toolView(await mapcast.prepare({ ...world, highlights: pair.map((name) => plain(name)) }));
  spans[pair.join(" and ")] = Math.round((world.width * 0.72) / shot.pixelsPerDegree);
}
facts["pacific_pairs_framed_the_short_way"] = Object.values(spans).every((degrees) => (degrees as number) < 180);
facts["meridian"] = { ...meridian, degrees_framed: spans };
// Neighbouring land is wrapped round the first country only. Both orders give the same view, so the same pixel is compared.
const orders = await Promise.all([["Japan", "USA"], ["USA", "Japan"]].map(async (names) => {
  const pair = { ...world, highlights: names.map((name) => plain(name, { start: 99 })) };
  return { payload: await mapcast.prepare(pair), pair };
}));
const pictures: Picture[] = [];
for (const { pair } of orders) pictures.push((await stills(pair, [0]))[0]!);
const brightness = (picture: Picture, longitude: number, latitude: number): number => {
  const i = pixelAt(toolView(orders[0]!.payload), longitude, latitude);
  return median(picture, (k) => Math.abs((k % 240) - (i % 240)) <= 1 && Math.abs(Math.floor(k / 240) - Math.floor(i / 240)) <= 1).reduce((a, b) => a + b);
};
const lost = (longitude: number, latitude: number, drawnIn: 0 | 1): number => brightness(pictures[drawnIn]!, longitude, latitude) - brightness(pictures[1 - drawnIn]!, longitude, latitude);
measured["land_brighter_than_sea_by"] = { china: lost(103, 34, 0), canada: lost(-103, 57, 1) };
facts["land_missing_from_paper_map"] = { "China, with USA first": lost(103, 34, 0) > 20, "Canada, with Japan first": lost(-103, 57, 1) > 20 };

lap("before: disputed borders");
// ---- disputed borders ----
const holds = (payload: Payload, index: number, longitude: number, latitude: number): boolean => {
  const [x, y] = [((longitude + 180) / 360) * 256, 128 - (mercator(latitude) / 360) * 256];
  let odd = false;
  for (const ring of payload.countries[index]!.polygons.flat()) ring.forEach(([x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length] as [number, number];
    if (y1! > y !== y2 > y && x < x1! + ((y - y1!) / (y2 - y1!)) * (x2 - x1!)) odd = !odd;
  });
  return odd;
};
const { pov: _, ...auto } = small;
facts["gilgit_drawn_in_india"] = {
  "India alone": holds(await mapcast.prepare({ ...auto, highlights: ["India"] }), 0, 74.3, 35.9),
  "India and Nepal": holds(await mapcast.prepare({ ...auto, highlights: ["India", "Nepal"] }), 0, 74.3, 35.9),
  "India, pov default": holds(await mapcast.prepare({ ...small, highlights: ["India"] }), 0, 74.3, 35.9),
};
const crimea = await mapcast.prepare({ ...auto, highlights: ["Ukraine", "Russia"] });
facts["crimea_with_both_in_scene"] = crimea.countries.filter((_country, i) => holds(crimea, i, 34.2, 45.3)).map((country) => country.name);

lap("before: accepted without a word");
// ---- accepted without a word ----
const final = async (scene_: Scene): Promise<Picture> => (await stills(scene_, [2]))[0]!;
const kenya = (more: Scene, top: Scene = {}): Scene => ({ ...flat, highlights: [plain("Kenya", { border: false, ...more })], ...top });
// On flat grey tiles, because the paper map takes about two seconds to set up each time.
const flat = { ...world, basemap: "satellite" };
const kenyaBox = frameBoxes([byName("Kenya").mainlandBox()], 240, 135);
await seedTiles(kenyaBox, () => 150);
const kenyaMask = expectedMask([byName("Kenya")], kenyaBox);
const kenyaClear = awayFromEdges(kenyaMask, 240, 135, 3);
const fillOf = (picture: Picture): Rgb => median(picture, (i) => kenyaClear[i] === 1 && kenyaMask[i] === 1);
const base = await final(kenya({}));
const near = (a: Rgb, b: Rgb): boolean => worstChannel(a, b) <= 3;
const dataKenya = (value: unknown, scheme: unknown = "reds"): Scene => ({ ...flat, data: { min: 0, max: 100, scheme, values: { Kenya: value } } });
const unfilled = (await stills(kenya({}), [0]))[0]!;
const misspelt = fillOf(await final(kenya({ color: "bleu" })));
const shortHex = fillOf(await final(dataKenya(100, ["#fff", "#00f"])));
measured["misspelt_colour_draws"] = misspelt;
measured["short_hex_ramp_draws"] = shortHex;
measured["kenya_asked_c8102e_draws"] = fillOf(base);
facts["accepted_without_error"] = {
  "unknown keys change nothing": same(base, await final(kenya({ colour: "blue", opcaity: 0.1 }, { framerate: 60 }))),
  "misspelt colour draws black": worstChannel(misspelt, [0, 0, 0]) <= 70,
  "null value drawn as 0": same(await final(dataKenya(null)), await final(dataKenya(0))),
  "500 drawn as the maximum 100": same(await final(dataKenya(500)), await final(dataKenya(100))),
  "short hex ramp draws black": worstChannel(shortHex, [0, 0, 0]) <= 70,
  "start after the end leaves it unfilled": near(fillOf(await final(kenya({ start: 5 }))), fillOf(unfilled)),
  "unknown font falls back": !same(await final(kenya({ label: "KENYA", labelFont: "Nope Sans" })), base),
};

// The published schema is not applied by the renderer, but can be applied before it.
const validate = new Ajv2020({ strict: false }).compile(JSON.parse(execFileSync("node_modules/.bin/mapcast", ["schema"], { encoding: "utf8" })) as object);
facts["schema_accepts"] = {
  "the scene": validate(scene), "unknown key": validate(kenya({ colour: "blue" })), "null value": validate(dataKenya(null)), "value over the maximum": validate(dataKenya(500)),
  "misspelt colour": validate(kenya({ color: "bleu" })), "misspelt country": validate({ highlights: [{ country: "Kenia" }] }),
};

lap("before: sizes, rates, GIF");
// ---- sizes, rates, GIF ----
await seedTiles(frameBoxes([byName("Kenya").mainlandBox()], 160, 90), () => 150);
const tiny = { ...flat, width: 160, height: 90, duration: 0.5, highlights: [plain("Kenya")] };
const odd = cli({ ...tiny, width: 161 }, "odd.mp4");
const ntsc = cli({ ...tiny, fps: 23.976 }, "ntsc.mp4");
const gif = cli(tiny, "tiny.gif");
const gifProbe = probe("output/tiny.gif");
facts["odd_width_mp4"] = { exit: odd.code };
facts["fps_23.976"] = { exit: ntsc.code, frames: probe("output/ntsc.mp4")["nb_read_frames"], rate: probe("output/ntsc.mp4")["avg_frame_rate"] };
facts["gif_asked_160x90"] = { exit: gif.code, says: /\((\d+x\d+)/.exec(gif.text)?.[1], is: `${gifProbe["width"]}x${gifProbe["height"]}`, rate: gifProbe["avg_frame_rate"] };

lap("before: the default basemap, with made-up grey tiles");
// ---- the default basemap, with made-up grey tiles ----
const LEVELS = [50, 100, 150, 200];
const kenyaView = frameBoxes([byName("Kenya").mainlandBox()], 480, 270);
const bigMask = expectedMask([byName("Kenya")], kenyaView);
const bigClear = awayFromEdges(bigMask, 480, 270, 3);
const levelOf = (x: number, y: number): number => (x % 2) + 2 * (y % 2);
const seeded = await seedTiles(kenyaView, (x, y) => LEVELS[levelOf(x, y)]!);
const tileOf = (i: number): [number, number, number] => seeded.tileAt(i);
const satellite = { ...small, basemap: "satellite", effects: { vignette: 0 }, highlights: [plain("Kenya", { opacity: 1 })] };
const map = await final(satellite);
const onTile = (level: number, country: number) => (i: number): boolean => { const [x, y, edge] = tileOf(i); return edge > 3 && levelOf(x, y) === level && bigClear[i] === 1 && bigMask[i] === country; };
const ground = LEVELS.map((_level, l) => median(map, onTile(l, 0)));
const tinted = LEVELS.map((_level, l) => median(map, onTile(l, 1)));
let misplaced = 0;
for (let i = 0; i < 480 * 270; i += 1) {
  const [x, y, edge] = tileOf(i);
  // The border's glow reaches well past the line, so only ground far from Kenya is judged.
  if (edge > 3 && bigMask[i] === 0 && kenyaFar(i) && Math.abs(map.data[i * 3]! - ground[levelOf(x, y)]![0]) > 6) misplaced += 1;
}
function kenyaFar(i: number): boolean {
  for (let dy = -40; dy <= 40; dy += 8) for (let dx = -40; dx <= 40; dx += 8) if (bigMask[i + dy * 480 + dx] === 1) return false;
  return true;
}
measured["satellite"] = { zoom: seeded.zoom, tiles: seeded.files.length, ground, tintedAskedC8102e: tinted, misplaced };
facts["tiles_misplaced_pixels"] = misplaced;
facts["satellite_fill_depends_on_ground"] = Math.max(...[0, 1, 2].map((c) => Math.max(...tinted.map((t) => t[c]!)) - Math.min(...tinted.map((t) => t[c]!)))) > 60;
rmSync(seeded.files[0]!);
const holed = cli(satellite, "holed.png");
facts["missing_tile"] = { exit: holed.code, warning: /warning: .*/.exec(holed.text)?.[0] ?? "none", credit: /credit: .*/.exec(holed.text)?.[0] };
rmSync("output/data/tiles", { recursive: true });

lap("before: contact sheet");
// ---- contact sheet ----
const sheetFrames = [0, 9, 14, 17, 20, 29].map((n) => ({ data: Buffer.from(frames[n]!), raw: { width: WIDTH, height: HEIGHT, channels: 3 as const } }));
const cells = [
  ...sheetFrames.map(({ data, raw }) => sharp(data, { raw })),
  sharp("output/uk.png"),
  sharp(Buffer.from(map.data), { raw: { width: 480, height: 270, channels: 3 } }),
  sharp("output/holed.png"),
];
const composites = await Promise.all(cells.map(async (cell, i) => ({ input: await cell.resize(480, 270).png().toBuffer(), left: (i % 3) * 490, top: Math.floor(i / 3) * 280 })));
await sharp({ create: { width: 1460, height: 830, channels: 3, background: "#222" } }).composite(composites).png().toFile("output/sheet.png");

writeFileSync("output/result.json", `${JSON.stringify(facts, null, 2)}\n`);
lap("end");
writeFileSync("output/measured.json", `${JSON.stringify(measured)}\n`);
