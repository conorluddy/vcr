// Compares ply2d's converted files and browser frames with a projection worked out here from the grid in model.js.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, captureSceneFrame, openScenePage, settleFrame } from "@vcr/capture";
import { parseGlbToVolume } from "ply2d/importers/glb";
import sharp from "sharp";
import { cell, COLOURS, glbBytes, isSurface, objText, SIZE, voxBytes, voxels } from "./model.js";

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, "output");
const models = join(output, "models");
mkdirSync(models, { recursive: true });
const [W, L, H] = SIZE;
const TURN = Math.PI * 2;
const OUTLINE = 22 | (26 << 8) | (32 << 16);
const SHADES = [0.73, 0.87, 1.01, 1.14]; // ply2d's four cel-shading factors
const NAMES = Object.keys(COLOURS);
const pack = ([r, g, b]) => r | (g << 8) | (b << 16);
const shadesOf = Object.fromEntries(NAMES.map((name) => [name, new Set(SHADES.map((k) => pack(COLOURS[name].map((v) => Math.min(255, Math.round(v * k))))))]));
const facts = {};
const measured = {};
const failures = [];
/** Records a predeclared check. */
const check = (name, pass, detail) => { facts[name] = { pass, ...detail }; if (!pass) failures.push(name); };

// === REFERENCE ===

/** First voxel hit by the ray through each art pixel, as colour names; no ply2d code. Origin is where the model's floor centre lands. */
function project(yaw, width, height, originX, originY, cellAt = cell) {
  const c = Math.cos(yaw), s = Math.sin(yaw), step = 0.02;
  const image = new Array(width * height).fill(null);
  for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
    const wx = px - originX;
    for (let z = H; z > -1; z -= step) {
      const wy = (py - originY + z) / 0.68;
      const name = cellAt(Math.round(c * wx + s * wy + (W - 1) / 2), Math.round(-s * wx + c * wy + (L - 1) / 2), Math.round(z));
      if (name) { image[py * width + px] = name; break; }
    }
  }
  return image;
}

/** Counts silhouette pixels more than one art pixel off, and wrong colours where the 3x3 neighbourhood is one colour. */
function compare(expected, art, width, height) {
  let far = 0, judged = 0, wrong = 0;
  const near = (test, x, y) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (test((y + j) * width + x + i)) return true;
    return false;
  };
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x, want = expected[i], got = art[i];
    if (got !== null && !near((k) => expected[k] !== null, x, y)) far++;
    if (want !== null && !near((k) => art[k] !== null, x, y)) far++;
    if (want !== null && !near((k) => expected[k] !== want, x, y)) { judged++; if (!shadesOf[want].has(got)) wrong++; }
  }
  return { far, judged, wrong };
}
const matches = ({ far, wrong, judged }) => far === 0 && wrong === 0 && judged > 30;

// === FILES ===

async function pixels(source) {
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, at: (x, y) => { const i = (y * info.width + x) * 4; return { rgb: [...data.subarray(i, i + 3)], alpha: data[i + 3] }; } };
}
/** Runs the installed CLI on bytes; returns its exit status, message and what it wrote. */
async function convert(name, bytes, ...args) {
  const file = join(models, name);
  writeFileSync(file, bytes);
  const out = join(output, "converted", name.replace(".", "-"));
  const run = spawnSync(join(here, "node_modules/.bin/ply2d"), ["convert", file, "-o", out, ...args], { encoding: "utf8" });
  const result = { status: run.status, stderr: run.stderr.trim(), stdout: run.stdout.trim() };
  if (run.status !== 0) return result;
  const base = name.split(".")[0];
  const manifest = JSON.parse(readFileSync(join(out, `${base}.stack.json`), "utf8"));
  const strip = await pixels(join(out, manifest.files.slices));
  const [w, , h] = manifest.size;
  const voxel = (x, y, z) => { const p = strip.at(z * w + x, y); return p.alpha ? p.rgb : null; };
  return { ...result, out, manifest, strip, voxel, h, sheet: manifest.files.sheet && await pixels(join(out, manifest.files.sheet)) };
}
/** Compares a strip with the grid: cells missing, cells extra, colours off. `only` limits which cells must be present. */
function against({ voxel }, { flipped = false, only = () => true, colourOf = (name) => COLOURS[name] } = {}) {
  let missing = 0, extra = 0, colour = 0;
  for (let z = 0; z < H; z++) for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) {
    const want = cell(x, flipped ? L - 1 - y : y, z), got = voxel(x, y, z);
    if (want && !got && only({ x, y: flipped ? L - 1 - y : y, z })) missing++;
    if (!want && got) extra++;
    if (want && got && pack(colourOf(want)) !== pack(got)) colour++;
  }
  return { missing, extra, colour };
}
const none = (d) => d.missing + d.extra + d.colour === 0;

const vox = await convert("raw.vox", voxBytes());
const voxFixed = await convert("fixed.vox", voxBytes({ flipped: true }), "--sheet", "8");
const voxScene = await convert("scenegraph.vox", voxBytes({ sceneGraph: true }));
const { manifest } = voxFixed;
check("vox_strip_and_manifest", voxFixed.strip.width === W * H && voxFixed.strip.height === L && manifest.format === "ply2d-stack/1"
  && manifest.slices === H && manifest.voxels === voxels().length && manifest.colors === NAMES.length && String(manifest.size) === String(SIZE), {
  strip: [voxFixed.strip.width, voxFixed.strip.height], size: manifest.size, slices: manifest.slices, voxels: manifest.voxels, colours: manifest.colors, pivot: manifest.pivot,
});
check("vox_facing_as_imported", none(against(vox)), { ...against(vox), equals_model_reversed_in_depth: none(against(vox, { flipped: true })) });
check("vox_facing_scene_graph", none(against(voxScene)), { equals_model_reversed_in_depth: none(against(voxScene, { flipped: true })) });
check("vox_depth_flipped_first", none(against(voxFixed)), against(voxFixed));

const RES = ["--resolution", "13"];
const swatch = sharp(Buffer.from(NAMES.flatMap((name) => COLOURS[name])), { raw: { width: 8, height: 1, channels: 3 } });
const png = { bytes: await swatch.clone().png().toBuffer(), mimeType: "image/png" };
const jpeg = { bytes: await swatch.clone().jpeg({ quality: 100, chromaSubsampling: "4:4:4" }).toBuffer(), mimeType: "image/jpeg" };
const glb = await convert("raw.glb", glbBytes(), ...RES);
const glbFixed = await convert("fixed.glb", glbBytes({ flipped: true }), ...RES);
const textured = await convert("textured.glb", glbBytes({ flipped: true, texture: png, whiteFactor: true }), ...RES);
const noFactor = await convert("nofactor.glb", glbBytes({ flipped: true, texture: png }), ...RES);
const surface = { only: isSurface };
const linear = (name) => COLOURS[name].map((v) => Math.round((v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4) * 255));
const shape = ({ missing, extra }) => ({ missing, extra });
const rawBack = against(glb, { ...surface, flipped: true });
check("glb_facing_as_imported", shape(against(glb, surface)).missing === 0 && shape(against(glb, surface)).extra === 0, { ...shape(against(glb, surface)), reversed_in_depth: shape(rawBack) });
const obj = await convert("raw.obj", objText(), ...RES);
check("obj_facing_as_imported", against(obj, surface).missing === 0, { ...shape(against(obj, surface)), reversed_in_depth: shape(against(obj, { ...surface, flipped: true })) });
check("glb_occupancy_depth_flipped", against(glbFixed, surface).missing === 0 && against(glbFixed, surface).extra === 0, shape(against(glbFixed, surface)));
check("glb_factor_colours", against(glbFixed, surface).colour === 0, {
  wrong: against(glbFixed, surface).colour, equals_linear_values_unconverted: against(glbFixed, { ...surface, colourOf: linear }).colour === 0, green_written: COLOURS.front, green_read: linear("front"),
});
check("glb_png_texture_white_factor", against(textured, surface).colour === 0, { wrong: against(textured, surface).colour });
check("glb_png_texture_default_factor", against(noFactor, surface).colour === 0, {
  wrong: against(noFactor, surface).colour, white_reads_as: noFactor.voxel(4, L - 1, 3),
});
const quiet = ({ status, stderr }) => ({ exit: status, warning: stderr !== "" });
const jpegGlb = await convert("jpeg.glb", glbBytes({ flipped: true, texture: jpeg }), ...RES);
check("glb_jpeg_texture_kept_or_warned", jpegGlb.stderr !== "" || jpegGlb.manifest.colors > 1, { ...quiet(jpegGlb), colours: jpegGlb.manifest.colors, every_voxel: jpegGlb.voxel(0, 0, 0) });
const decoded = await parseGlbToVolume(readFileSync(join(models, "jpeg.glb")), { resolution: 13, decodeImage: async (bytes) => {
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
} });
facts.glb_jpeg_with_decode_image = { more_than_one_colour: decoded.palCount > 1 };
const strips = await convert("strips.glb", glbBytes({ flipped: true, stripFor: "chimney" }), ...RES);
check("glb_triangle_strip_kept_or_warned", strips.stderr !== "" || strips.manifest.slices === H, { ...quiet(strips), slices: strips.manifest.slices, slices_expected: H });
const draco = await convert("draco.glb", glbBytes({ draco: true }), ...RES);
check("glb_draco_refused", draco.status !== 0 || draco.stderr !== "", { ...quiet(draco), says: draco.stdout || draco.stderr });

// A flag written as --out=dir is not understood, and nothing says so: the files go to the current folder.
const stray = join(output, "stray");
mkdirSync(stray, { recursive: true });
const equals = spawnSync(join(here, "node_modules/.bin/ply2d"), ["convert", join(models, "raw.vox"), "--out=elsewhere"], { cwd: stray, encoding: "utf8" });
facts.out_with_equals_sign = { ...quiet(equals), written_to_current_folder: existsSync(join(stray, "raw.stack.json")) };
const big = await convert("big.glb", glbBytes({ flipped: true, texture: png, whiteFactor: true }), "--resolution", "256");

// === TURNTABLE SHEET ===

/** Splits a sheet into frames of packed colours (null where clear or outline). */
function sheetFrame(sheet, d, size) {
  return Array.from({ length: size * size }, (_, i) => {
    const { rgb, alpha } = sheet.at(d * size + (i % size), Math.floor(i / size));
    return alpha && pack(rgb) !== OUTLINE ? pack(rgb) : null;
  });
}
const frameSize = voxFixed.sheet.width / 8;
/** Compares each sheet frame with the projection; `about` is the grid point that stays put, in cells from the floor centre. */
const sheetAgainst = (sign, about) => Array.from({ length: 8 }, (_, d) => {
  const yaw = (sign * d * TURN) / 8, [ax, ay] = about, c = Math.cos(yaw), s = Math.sin(yaw);
  const originX = frameSize / 2 + ax - (c * ax - s * ay), originY = frameSize / 2 + H * 0.35 + 0.68 * (ay - (s * ax + c * ay));
  return compare(project(yaw, frameSize, frameSize, originX, originY), sheetFrame(voxFixed.sheet, d, frameSize), frameSize, frameSize);
});
const CORNER = [-(W - 1) / 2, -(L - 1) / 2];
const aroundCentre = sheetAgainst(1, [0, 0]);
const inManifest = JSON.stringify(manifest);
check("sheet_turns_about_centre", voxFixed.sheet.height === frameSize && aroundCentre.every(matches), {
  frame_size: frameSize, matching: aroundCentre.filter(matches).length, matching_if_turned_about_corner_cell: sheetAgainst(1, CORNER).filter(matches).length,
  frame_size_in_manifest: inManifest.includes("frame"), directions_in_manifest: inManifest.includes("direction"),
});
facts.control_sheet_turning_backwards = { matching: sheetAgainst(-1, CORNER).filter(matches).length };
measured.sheet = aroundCentre;
let blendAlphas = new Set();
const blended = await convert("blend.glb", glbBytes({ flipped: true, blendFor: "top" }), ...RES, "--sheet", "1");
for (let y = 0; y < blended.sheet.height; y++) for (let x = 0; x < blended.sheet.width; x++) blendAlphas.add(blended.sheet.at(x, y).alpha);
facts.blend_alpha_0_3_draws_as = { alphas_in_sheet: [...blendAlphas].sort((a, b) => a - b), ...quiet(blended) };
const tallStrip = await sharp({ create: { width: 8 * 64, height: 8, channels: 4, background: "#c83c32" } }).png().toBuffer();
const tall = await convert("tall.png", tallStrip, "--slices", "64", "--sheet", "8");
/** Sheet frames with model colour on the last row or column ply2d draws to, where only outline could be complete: the picture was cut. */
const cutFrames = (sheet) => {
  const size = sheet.height;
  return Array.from({ length: 8 }, (_, d) => d).filter((d) => {
    for (let i = 0; i < size; i++) for (const [x, y] of [[i, 1], [i, size - 2], [1, i], [size - 2, i]]) {
      const { rgb, alpha } = sheet.at(d * size + x, y);
      if (alpha && pack(rgb) !== OUTLINE) return true;
    }
    return false;
  });
};
check("sheet_small_model_fits", cutFrames(voxFixed.sheet).length === 0, { model: SIZE, frame_size: frameSize, cut_frames: cutFrames(voxFixed.sheet) });
check("sheet_tall_model_fits", cutFrames(tall.sheet).length === 0, { model: tall.manifest.size, frame_size: tall.sheet.height, cut_frames: cutFrames(tall.sheet) });

// === BROWSER ===

const sceneOptions = { width: 480, height: 480, fps: 30 };
const scene = await openScenePage({ sceneFile: join(here, "probe.html"), ...sceneOptions });
const { page } = scene;
const chromium = page.context().browser().version();
const probe = (method, ...args) => page.evaluate(([m, a]) => window.probe[m](...a), [method, args]);
/** Reads a screenshot back to art pixels; `mixed` counts blocks that are not one flat colour. */
async function artPixels(target, width, height, scale) {
  const shot = await pixels(await target.screenshot({ type: "png" }));
  const art = [];
  let mixed = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const seen = new Set();
    for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) { const p = shot.at(x * scale + i, y * scale + j); seen.add(p.alpha ? pack(p.rgb) + p.alpha * 2 ** 24 : 0); }
    if (seen.size > 1) mixed++;
    const value = [...seen][0];
    art.push(value ? value % 2 ** 24 : null);
  }
  return { art, mixed };
}
const YAWS = [0, 30, 45, 48, 90, 135, 180, 222, 270, 300, 315, 359];
async function views(volume, sign = 1) {
  const { width, height, canvas } = await probe("open", volume, { scale: 8 });
  const results = [], exact = new Set(NAMES.map((name) => pack(COLOURS[name])));
  let unshaded = 0;
  for (const degrees of YAWS) {
    await probe("pose", (degrees * Math.PI) / 180);
    await settleFrame(page);
    const { art, mixed } = await artPixels(page, width, height, 8);
    unshaded += art.filter((v) => exact.has(v)).length;
    results.push({ degrees, mixed, ...compare(project((sign * degrees * Math.PI) / 180, width, height, width / 2, height / 2 + H * 0.3), art, width, height) });
  }
  return { width, height, canvas, results, unshaded };
}
const good = await views("fixed");
const matching = (v) => v.results.filter(matches).length;
check("frames_match_projection", matching(good) === YAWS.length, { yaws: YAWS.length, matching: matching(good), art_size: [good.width, good.height] });
check("frames_whole_pixels", good.results.every((r) => r.mixed === 0) && good.canvas === good.width * 8, { mixed_blocks: good.results.reduce((n, r) => n + r.mixed, 0) });
facts.pixels_in_the_models_own_colours = good.unshaded;
facts.control_yaw_negated = { matching: matching(await views("fixed", -1)) };
check("frames_as_imported", matching(await views("imported")) === YAWS.length, { matching: matching(await views("imported")) });
measured.frames = good.results;

/** Captures the same frames forwards, then in a mixed order on a "slow machine" (250 ms late); returns whether any differ. */
async function orderDependence(setup) {
  const order = [0, 1, 2, 3, 4, 5], mixed = [3, 0, 5, 1, 4, 2];
  const run = async (frames, lag) => {
    await setup();
    const hashes = {};
    for (const f of frames) {
      if (lag) {
        await page.evaluate((t) => window.__scene.seek(t), f / 10);
        await page.waitForTimeout(lag);
        await settleFrame(page);
        hashes[f] = (await page.screenshot({ type: "png" })).toString("base64");
      } else hashes[f] = (await captureSceneFrame(scene, f, 10)).toString("base64");
    }
    return hashes;
  };
  const a = await run(order, 0), b = await run(mixed, 250);
  return order.some((f) => a[f] !== b[f]);
}
facts.frames_depend_on_order = {
  set_pose: await orderDependence(() => probe("open", "fixed")),
  auto_spin: await orderDependence(() => probe("open", "fixed", { autoSpin: 3 })),
  explode: await orderDependence(async () => { await probe("open", "fixed"); await probe("explode"); }),
  create_loop: await orderDependence(async () => { await probe("open", "fixed"); await probe("loop"); }),
};

const count = async (name, options, yaw) => { const size = await probe("open", name, options); if (yaw !== undefined) await probe("pose", yaw); return { ...size, ...(await probe("count")) }; };
const drawnAll = await count("fixed", { size: 200 });
const early = await count("none", {}, 0.3);
const nan = await count("fixed", {}, NaN);
facts.blank_without_error = { no_volume_yet: early.drawn, yaw_nan: nan.drawn, normal: drawnAll.drawn > 0 };
const cut = async (name, options) => { const auto = await count(name, options), roomy = await count(name, { ...options, size: 400 }); return { auto_size: [auto.width, auto.height], pixels_lost: roomy.drawn > auto.drawn }; };
facts.automatic_canvas = { model: await cut("fixed", {}), spacing_2: await cut("fixed", { spacing: 2 }), tall_8x8x128: await cut("tall", {}) };
const widest = async () => { let edge = 0; await probe("open", "fixed"); for (let d = 0; d < 360; d += 5) { await probe("pose", (d * Math.PI) / 180); edge += (await probe("count")).edge; } return edge; };
check("no_corner_cut_through_a_turn", (await widest()) === 0, { steps: 72 });
const bigDraw = await probe("load", "./output/converted/big-glb/big.stack.json");
facts.resolution_256 = { size: big.manifest.size, strip_width: big.strip.width, loads_and_draws_in_the_browser: bigDraw.drawn > 0 };
measured.resolution_256_milliseconds = bigDraw;
facts.scale_2_5_draws_at = (({ width, canvas }) => canvas / width)(await probe("open", "fixed", { scale: 2.5 }));
const url = page.url();

// Device pixel ratio 2, with and without the package stylesheet.
const retina = await page.context().browser().newContext({ deviceScaleFactor: 2, viewport: { width: 480, height: 480 } });
const retinaPage = await retina.newPage();
await retinaPage.goto(url);
await retinaPage.waitForFunction(() => window.probe);
const at2 = async () => {
  const { width, height } = await retinaPage.evaluate(() => window.probe.open("fixed", { scale: 4 }));
  await settleFrame(retinaPage);
  return (await artPixels(retinaPage, width, height, 8)).mixed;
};
const without = await at2();
await retinaPage.addStyleTag({ url: "./node_modules/ply2d/style.css" });
const withCss = await at2();
facts.device_pixel_ratio_2 = { smoothed_without_stylesheet: without > 0, smoothed_with_stylesheet: withCss > 0 };
measured.ratio2_mixed_blocks = { without, withCss };
await retina.close();

// Pictures for the sheet, and the default shadow of a wide model.
await probe("open", "wide", { shadow: true, outline: true, scale: 4 });
await settleFrame(page);
const wideShot = await page.screenshot({ type: "png" });
const shadowHoles = await page.evaluate(() => {
  const c = document.querySelector("canvas"), g = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  const alpha = (x, y) => g[((y * 4 + 1) * c.width + x * 4 + 1) * 4 + 3];
  let holes = 0;
  for (let y = 1; y < c.height / 4 - 1; y++) for (let x = 1; x < c.width / 4 - 1; x++) if (!alpha(x, y) && [alpha(x - 1, y), alpha(x + 1, y)].every((a) => a > 0 && a < 255)) holes++;
  return holes;
});
facts.default_shadow_on_64x64x8 = { has_holes: shadowHoles > 0 };
measured.shadow_holes = shadowHoles;
await probe("open", "imported", { scale: 8, outline: true, shadow: true });
await settleFrame(page);
const importedShot = await page.screenshot({ type: "png" });
await scene.close();

const report = await captureFrames({ sceneFile: join(here, "scene.html"), ...sceneOptions, outputDirectory: join(output, "frames"), verifyDeterminism: true });
const second = await captureFrames({ sceneFile: join(here, "scene.html"), ...sceneOptions });
check("scene_any_order", report.shuffled_matches_sequential === true && new Set(report.hashes).size === 60 && String(second.hashes) === String(report.hashes), {
  frames: report.frames, distinct: new Set(report.hashes).size, shuffled_equal: report.shuffled_matches_sequential, second_browser_equal: String(second.hashes) === String(report.hashes),
});

// === REPORT ===

const label = (value) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="20"><text x="6" y="15" font-family="sans-serif" font-size="13" fill="#111">${value}</text></svg>`);
const tiles = [...[0, 8, 15, 23, 30, 38, 45, 53].map((f) => [`frame ${f}, yaw ${f * 6}`, join(output, "frames", `frame-${String(f).padStart(4, "0")}.png`)]),
  ["as imported: F is on the far side", importedShot], ["64x64x8, default shadow", wideShot]];
const layers = [];
for (const [i, [name, source]] of tiles.entries()) {
  const left = (i % 5) * 240, top = Math.floor(i / 5) * 260;
  layers.push({ input: await sharp(source).resize(240, 240, { kernel: "nearest" }).png().toBuffer(), left, top: top + 20 }, { input: label(name), left, top });
}
layers.push({ input: await sharp(join(voxFixed.out, manifest.files.slices)).resize(1200, null, { kernel: "nearest" }).png().toBuffer(), left: 0, top: 530 });
layers.push({ input: await sharp(join(voxFixed.out, manifest.files.sheet)).resize(1200, null, { kernel: "nearest" }).png().toBuffer(), left: 0, top: 620 });
layers.push({ input: await sharp(join(tall.out, tall.manifest.files.sheet)).resize(1200, null, { kernel: "nearest" }).png().toBuffer(), left: 0, top: 780 });
await sharp({ create: { width: 1200, height: 940, channels: 3, background: "#dfe6ee" } }).composite(layers).png().toFile(join(output, "sheet.png"));

const version = JSON.parse(readFileSync(join(here, "node_modules/ply2d/package.json"), "utf8")).version;
writeFileSync(join(output, "result.json"), `${JSON.stringify({ ply2d: version, known_failures: failures, ...facts }, null, 1)}\n`);
writeFileSync(join(output, "measured.json"), `${JSON.stringify({ chromium, ...measured }, null, 1)}\n`);
for (const [name, fact] of Object.entries(facts)) if (typeof fact === "object" && "pass" in fact) console.log(`${fact.pass ? "ok        " : "KNOWN FAIL"} ${name}`);
