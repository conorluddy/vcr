import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { PassThrough } from "node:stream";
import { encodeJPEGToStream, encodePNGToStream, registerFont } from "pureimage";
import sharp from "sharp";
import { Canvas, FontLibrary } from "skia-canvas";
import { openReference } from "./browser.mjs";
import { cases, controls, drawFrame, HEIGHT, measured, operationCase, operations, settingDraw, settings, WIDTH } from "./cases.mjs";
import { area, compare, inkColumns } from "./compare.mjs";
import { fontFile, FRAMES, render, renderFrame, SEQUENCE, supersample } from "./node-canvas.mjs";

const output = new URL("output/", import.meta.url).pathname;
mkdirSync(`${output}frames`, { recursive: true });
const size = { width: WIDTH, height: HEIGHT };
const facts = {};
const details = { versions: { pureimage: createRequire(import.meta.url)("pureimage/package.json").version, node: process.version } };
const collect = (encode) => { const stream = new PassThrough(); const chunks = []; stream.on("data", (c) => chunks.push(c)); return encode(stream).then(() => Buffer.concat(chunks)); };
const round = (value, digits = 2) => Number(value.toFixed(digits));
const attempt = (draw, options) => { try { return { bitmap: render(draw, options) }; } catch (error) { return { error: `${error.name}: ${error.message}` }; } };

const reference = await openReference();
details.versions.chromium = reference.version;

// 1. Features
const tiles = [];
facts.features = {};
facts.supersampled_4x = {};
details.features = {};
for (const [name, entry] of Object.entries(cases)) {
  const expected = await reference.draw("case", name, size);
  const { bitmap, error } = attempt(entry.draw, { ...size, raw: entry.raw });
  const result = error ? { verdict: "throws", error } : compare(bitmap.data, expected, WIDTH);
  facts.features[name] = result.verdict;
  if (entry.smooth) facts.supersampled_4x[name] = compare(supersample(entry.draw, size).data, expected, WIDTH).verdict;
  details.features[name] = result;
  tiles.push({ name, verdict: result.verdict, expected, actual: bitmap?.data ?? new Uint8Array(expected.length) });
}

// 8. Controls: the same comparison must reject deliberately wrong drawings
facts.controls_rejected = {};
for (const [name, draw] of Object.entries(controls)) {
  facts.controls_rejected[name] = compare(render(draw, size).data, await reference.draw("case", name, size), WIDTH).verdict === "wrong";
}

// 2. Compositing
const operationResults = {};
for (const op of operations) operationResults[op] = compare(render(operationCase(op), size).data, await reference.draw("operation", op, size), WIDTH);
details.operations = operationResults;
facts.composite_operations = { tested: operations.length, same: operations.filter((op) => operationResults[op].verdict === "same").length, others: operations.filter((op) => operationResults[op].verdict !== "same") };

// 3. Exact geometry
const shape = (draw) => render((c) => { c.fillStyle = "#000"; draw(c); }, size).data;
const within = (data, exact) => Math.abs(area(data) / exact - 1) < 0.005;
const alphaAt = (data, x, y) => data[(y * WIDTH + x) * 4 + 3];
const disc = (r) => shape((c) => { c.beginPath(); c.arc(80, 50, r, 0, Math.PI * 2); c.fill(); });
const pathRect = shape((c) => { c.beginPath(); c.rect(20.25, 10.25, 90.5, 60.5); c.fill(); });
const fillRect = shape((c) => c.fillRect(20.25, 10.25, 90.5, 60.5));
const over = render((c) => { c.fillStyle = "rgb(0,0,200)"; c.fillRect(0, 0, 9, 9); c.globalAlpha = 0.5; c.fillStyle = "rgba(200,100,0,0.5)"; c.fillRect(0, 0, 9, 9); }, size).data;
const lift = [...Array(11).keys()].map((i) => shape((c) => { c.beginPath(); c.rect(20, 10 + i / 10, 90, 60); c.fill(); }));
const slide = [...Array(11).keys()].map((i) => shape((c) => { c.beginPath(); c.rect(20 + i / 10, 10, 90, 60); c.fill(); }));
const distinct = (list) => new Set(list.map((d) => Buffer.from(d).toString("base64"))).size;
facts.geometry = {
  disc_area_matches: within(disc(40), Math.PI * 1600),
  disc_radius_41_rejected: !within(disc(41), Math.PI * 1600),
  ring_area_matches: within(shape((c) => { c.lineWidth = 6; c.beginPath(); c.arc(80, 50, 35, 0, Math.PI * 2); c.stroke(); }), 2 * Math.PI * 35 * 6),
  path_rect_area_matches: within(pathRect, 90.5 * 60.5),
  fillRect_area_matches: within(fillRect, 90.5 * 60.5),
  // the rectangle covers 0.75 of column 20 and of row 10: 191 of 255
  left_edge_alpha: { exact: 191, path: alphaAt(pathRect, 20, 40), fillRect: alphaAt(fillRect, 20, 40) },
  top_edge_alpha: { exact: 191, path: alphaAt(pathRect, 60, 10), fillRect: alphaAt(fillRect, 60, 10) },
  source_over: { exact: [50, 25, 150, 255], observed: [...over.slice(0, 4)] },
  distinct_pictures_in_11_steps_of_a_tenth_pixel: { sideways: distinct(slide), vertical: distinct(lift) },
};

const lifted4x = [...Array(11).keys()].map((i) => supersample((c) => { c.beginPath(); c.rect(20, 10 + i / 10, 90, 60); c.fill(); }, size).data);
const rect4x = supersample((c) => { c.beginPath(); c.rect(20.25, 10.25, 90.5, 60.5); c.fill(); }, size).data;
facts.geometry.supersampled_4x = { path_rect_area_matches: within(rect4x, 90.5 * 60.5), top_edge_alpha: alphaAt(rect4x, 60, 10), distinct_vertical_pictures: distinct(lifted4x) };
const wiped = render((c) => c.reset(), { ...size, raw: true }).data;
facts.reset_makes_a_new_bitmap_transparent = wiped.every((v) => v === 0);
const partial = (smoothing) => shape((c) => { c.imageSmoothingEnabled = smoothing; c.beginPath(); c.arc(80, 50, 40.3, 0, Math.PI * 2); c.fill(); }).filter((v, i) => i % 4 === 3 && v > 0 && v < 255).length;
facts.disc_has_soft_edge_pixels = { imageSmoothingEnabled_true: partial(true) > 0, imageSmoothingEnabled_false: partial(false) > 0 };
const mirrored = (data) => inkColumns(data, WIDTH);
const mirror = (c) => { c.fillStyle = "#000"; c.translate(100, 10); c.scale(-1, 1); };
const block = (c) => { c.fillRect(0, 0, 16, 16); };
facts.mirrored_16px_wide = { fillRect: mirrored(render((c) => { mirror(c); block(c); }, size).data), drawImage: mirrored(render((c, r) => { mirror(c); c.drawImage(r.sprite, 0, 0); }, size).data) };

// 4. Settings accepted and ignored
facts.settings = {};
const plain = { here: render(settingDraw(null), size).data, chromium: await (async () => reference.draw("setting", "none", size))() };
for (const [name, set] of Object.entries(settings)) {
  const here = Buffer.compare(Buffer.from(render(settingDraw(set), size).data), Buffer.from(plain.here)) !== 0;
  const there = Buffer.compare(await reference.draw("setting", name, size), plain.chromium) !== 0;
  facts.settings[name] = here ? "changes the picture" : there ? "ignored silently" : "changes nothing in either";
}
const members = ["setLineDash", "getLineDash", "getContextAttributes", "isContextLost", "drawFocusIfNeeded", "roundRect", "ellipse", "createConicGradient", "createPattern", "isPointInPath", "isPointInStroke", "getTransform", "reset", "putImageData"];
const context = render(() => {}, size).getContext("2d");
facts.missing_methods = members.filter((m) => typeof context[m] !== "function");
facts.missing_in_chromium = await reference.missing(members);

// 5. Text measurement. pureimage kerns the second font when drawing but not when measuring.
const text = { width: 260, height: 80 };
facts.measureText = {};
details.measureText = {};
for (const family of ["Inter", "Kerned"]) {
  const widths = await reference.measure(family);
  measured.forEach((word, i) => {
    let own = 0;
    const ink = inkColumns(render((c) => { c.font = `40px ${family}`; own = c.measureText(word); c.fillText(word, 10, 50); }, text).data, text.width);
    const inkRight = ink.right + 1 - 10;
    facts.measureText[`${family} ${word}`] = { agrees_with_chromium: Math.abs(own.width - widths[i]) <= 0.5, agrees_with_own_ink: Math.abs(own.actualBoundingBoxRight - inkRight) <= 1.5 };
    details.measureText[`${family} ${word}`] = { pureimage: round(own.width), chromium: round(widths[i]), own_right_edge: round(own.actualBoundingBoxRight), ink_right_edge: inkRight };
  });
}
const rightEdge = (align) => inkColumns(render((c) => { c.font = "40px Kerned"; c.textAlign = align; c.fillText("AVATo", 200, 50); }, text).data, text.width).right + 1;
details.kerned_right_aligned_ink_stops_at_of_200 = rightEdge("right");
facts.kerned_font_right_aligned_text_stops_more_than_5px_short = 200 - rightEdge("right") > 5;

// Fonts: unknown family, second registration, unloaded
const word = (family) => Buffer.from(render((c) => { c.font = `40px ${family}`; c.fillText("Hamburg", 4, 60); }, text).data).toString("base64");
const regular = word("Inter");
facts.fonts = { unknown_family_draws_first_registered_font: word("NoSuchFont") === regular };
registerFont(fontFile(700), "InterBold").loadSync();
const bold = word("InterBold");
facts.fonts.own_family_name_for_bold_works = bold !== regular;
registerFont(fontFile(700), "Inter", 700).loadSync();
facts.fonts.registering_bold_under_the_same_family_replaces_regular = word("Inter") === bold;
registerFont(fontFile(400), "Inter").loadSync();
registerFont(fontFile(400), "Late");
facts.fonts.unloaded_font_draws_nothing = inkColumns(render((c) => { c.font = "40px Late"; c.fillText("Hamburg", 4, 60); }, text).data, text.width).right === -1;

// 6. Files
const ghost = render((c) => { for (let a = 0; a < 16; a++) { c.fillStyle = `rgba(200,100,50,${a / 15})`; c.fillRect(a * 10, 0, 10, 100); } }, size);
const png = await collect((s) => encodePNGToStream(ghost, s));
const decoded = await sharp(png).raw().toBuffer({ resolveWithObject: true });
const defaultPng = await sharp(await collect((s) => encodePNGToStream(render((c) => { c.fillStyle = "#f00"; c.fillRect(0, 0, 10, 10); }, { ...size, raw: true }), s))).raw().toBuffer();
facts.png = { channels: decoded.info.channels, pixels_equal_after_sharp_decode: Buffer.compare(decoded.data, Buffer.from(ghost.data)) === 0, untouched_corner_of_a_new_bitmap: [...defaultPng.subarray(-4)] };
const photo = render(cases["gradient-linear"].draw, size);
const jpeg = async (bitmap, quality) => { const file = await collect((s) => encodeJPEGToStream(bitmap, s, quality)); const raw = await sharp(file).raw().toBuffer(); let sum = 0; for (let i = 0; i < WIDTH * HEIGHT; i++) for (let k = 0; k < 3; k++) sum += (raw[i * 3 + k] - bitmap.data[i * 4 + k]) ** 2; return { bytes: file.length, rms: round(Math.sqrt(sum / (WIDTH * HEIGHT * 3))), raw }; };
const [q90, q09, q1] = [await jpeg(photo, 90), await jpeg(photo, 0.9), await jpeg(photo, 1)];
const half = await jpeg(render((c) => { c.fillStyle = "rgba(255,255,255,0.5)"; c.fillRect(0, 0, WIDTH, HEIGHT); }, size), 95);
facts.jpeg = { quality_90_error_below_4_levels: q90.rms < 4, quality_0_9_is_as_bad_as_quality_1: q09.rms >= q1.rms, half_transparent_white: { pureimage: half.raw[0], chromium: await reference.jpegGrey() } };
details.jpeg = Object.fromEntries(Object.entries({ q90, q09, q1 }).map(([k, { bytes, rms }]) => [k, { bytes, rms }]));

// 7. Sequence
const [first, second] = ["ordered", "shuffled"].map((mode) => JSON.parse(execFileSync(process.execPath, [new URL("sequence.mjs", import.meta.url).pathname, mode], { encoding: "utf8" })));
const verdicts = [];
const sheetFrames = [];
for (let frame = 0; frame < FRAMES; frame++) {
  const bitmap = renderFrame(frame);
  const result = compare(bitmap.data, await reference.draw("frame", frame, SEQUENCE), SEQUENCE.width);
  verdicts.push(result);
  const file = await collect((s) => encodePNGToStream(bitmap, s));
  writeFileSync(`${output}frames/frame-${String(frame).padStart(4, "0")}.png`, file);
  if (frame % 4 === 0) sheetFrames.push(file);
}
facts.sequence = { frames: FRAMES, distinct: new Set(first).size, shuffled_process_equals_ordered_process: JSON.stringify(first) === JSON.stringify(second), all_frames_same_or_edge: verdicts.every((v) => v.verdict === "same" || v.verdict === "edge"), frames_wrong: verdicts.filter((v) => v.verdict === "wrong").length };
details.sequence = verdicts;

// Speed: output only
FontLibrary.use("Inter", [fontFile(400)]);
const time = async (run, repeats) => { await run(); const start = performance.now(); for (let i = 0; i < repeats; i++) await run(); return round((performance.now() - start) / repeats, 1); };
const hd = (c, clip) => { c.scale(4, 4); if (clip) { c.beginPath(); c.arc(160, 90, 80, 0, Math.PI * 2); c.clip(); } drawFrame(c, {}, 12); };
const skia = (clip) => async () => { const canvas = new Canvas(1280, 720); canvas.gpu = false; hd(canvas.getContext("2d"), clip); await canvas.toBuffer("raw"); };
details.milliseconds_per_1280x720_frame = {
  pureimage: await time(() => render((c) => hd(c, false), { width: 1280, height: 720 }), 2),
  pureimage_supersampled_4x: await time(() => supersample((c) => hd(c, false), { width: 1280, height: 720 }), 1),
  pureimage_with_one_clip: await time(() => render((c) => hd(c, true), { width: 1280, height: 720 }), 1),
  skia_canvas: await time(skia(false), 5),
  skia_canvas_with_one_clip: await time(skia(true), 5),
};
await reference.close();

// Contact sheets: Chromium left, pureimage right, on white
const caption = (label, w) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="14"><text x="2" y="11" font-size="11" font-family="sans-serif">${label}</text></svg>`);
const raw = (data) => sharp(Buffer.from(data), { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }).png().toBuffer();
const columns = 5;
const [cellW, cellH] = [WIDTH * 2 + 14, HEIGHT + 22];
const layers = [];
for (const [i, tile] of tiles.entries()) {
  const [left, top] = [(i % columns) * cellW + 4, Math.floor(i / columns) * cellH + 2];
  layers.push({ input: caption(`${tile.name}: ${tile.verdict}`, cellW - 6), left, top });
  layers.push({ input: await raw(tile.expected), left, top: top + 16 }, { input: await raw(tile.actual), left: left + WIDTH + 4, top: top + 16 });
}
await sharp({ create: { width: columns * cellW, height: Math.ceil(tiles.length / columns) * cellH, channels: 3, background: "#ffffff" } }).composite(layers).png().toFile(`${output}features.png`);
await sharp({ create: { width: 3 * SEQUENCE.width, height: 2 * SEQUENCE.height, channels: 3, background: "#fff" } }).composite(sheetFrames.map((input, i) => ({ input, left: (i % 3) * SEQUENCE.width, top: Math.floor(i / 3) * SEQUENCE.height }))).png().toFile(`${output}sequence.png`);

writeFileSync(`${output}facts.json`, `${JSON.stringify(facts, null, 2)}\n`);
writeFileSync(`${output}details.json`, `${JSON.stringify(details, null, 2)}\n`);
const failing = Object.entries(facts.features).filter(([, v]) => v !== "same" && v !== "edge").map(([name, v]) => `${name} (${v})`);
console.log(`pureimage ${details.versions.pureimage}, Chromium ${details.versions.chromium}`);
console.log(`KNOWN FAIL: ${failing.length} of ${tiles.length} features: ${failing.join(", ")}`);
