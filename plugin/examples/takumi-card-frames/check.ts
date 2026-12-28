// Renders the card and the animation with Takumi, measures both from pixels, and compares them with Chromium.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DETERMINISTIC_CHROMIUM_ARGS } from "@vcr/capture";
import { chromium, type Page } from "playwright";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp, { type Sharp } from "sharp";
import { render, renderAnimation } from "takumi-js";
import { Renderer } from "takumi-js/node";
import { BLOCKS, BOXES, CARD, CARD_CSS, MOTION, MOTION_CSS, PROBES, card, motion } from "./card.js";

// === TYPES ===

interface Size { width: number; height: number }
interface Box { left: number; top: number; right: number; bottom: number }
interface Ink extends Box { centreX: number }
type Reader = (css: string, threshold: number) => Promise<Ink>;

// === SETUP ===

const here = dirname(fileURLToPath(import.meta.url));
const output = (name: string) => join(here, "output", name);
const fontFile = (path: string) => readFileSync(join(here, "node_modules/@fontsource", path));
const fonts = [
  { name: "Fixture Inter", weight: 400, style: "normal", data: fontFile("inter/files/inter-latin-400-normal.woff2") },
  { name: "Fixture Inter", weight: 700, style: "normal", data: fontFile("inter/files/inter-latin-700-normal.woff2") },
  { name: "Fixture Arabic", weight: 400, style: "normal", data: fontFile("noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff2") },
];
const latin = fonts.slice(0, 2);
const faces = fonts.map((font) => `@font-face{font-family:"${font.name}";font-weight:${font.weight};src:url(data:font/woff2;base64,${font.data.toString("base64")})}`).join("");
const TOLERANCE_PX = 1;
const HALF = 128, ANY_INK = 24;
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const HIDE = "*{color:transparent!important;background:transparent!important}";
const onlyBox = (id: string) => `${HIDE}#${id}{background:#000!important}`;
const onlyWord = (id: string) => `${HIDE}span#${id}{color:#000!important}`;
const frameTimes = Array.from({ length: MOTION.duration * MOTION.fps }, (_, index) => (index * 1000) / MOTION.fps);

const warnings: string[] = [];
console.warn = (message: unknown) => { warnings.push(String(message)); };
const collected = async <T>(work: () => Promise<T>) => { warnings.length = 0; const value = await work(); return { value, warnings: [...warnings] }; };

const renderCard = () => render(card(), { ...CARD, css: [CARD_CSS], fonts, emoji: false });
const stage = { width: MOTION.width, height: MOTION.height };
const renderFrame = (timeMs: number, renderer = new Renderer()) => render(motion(), { ...stage, css: [MOTION_CSS], fonts: latin, emoji: false, timeMs, renderer });

// A second process prints its own hashes and stops here.
if (process.argv.includes("--hashes")) {
  const frames: string[] = [];
  for (const time of frameTimes) frames.push(sha(await renderFrame(time)));
  console.log(JSON.stringify({ card: sha(await renderCard()), frames }));
  process.exit(0);
}

// === MEASURING ===

/** Bounding box and horizontal centre of everything darker than the threshold, on white. */
async function inkOf(png: Uint8Array | Sharp, threshold: number): Promise<Ink> {
  const source = png instanceof Uint8Array ? sharp(png) : png;
  const { data, info } = await source.flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const box: Ink = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity, centreX: NaN };
  let sum = 0, moment = 0;
  for (let y = 0; y < info.height; y += 1) for (let x = 0; x < info.width; x += 1) {
    const dark = 255 - data[(y * info.width + x) * info.channels]!;
    sum += dark; moment += dark * (x + 0.5);
    if (dark < threshold) continue;
    box.left = Math.min(box.left, x); box.right = Math.max(box.right, x + 1);
    box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y + 1);
  }
  box.centreX = moment / sum;
  return box;
}

const takumiReader = (tree: () => ReactElement, css: string, size: Size, useFonts = fonts, timeMs = 0): Reader => async (extra, threshold) => {
  const raw = await render(tree(), { ...size, css: [css + extra], fonts: useFonts, emoji: false, format: "raw", timeMs });
  return inkOf(sharp(raw, { raw: { ...size, channels: 4 } }), threshold);
};
const chromiumReader = (page: Page): Reader => async (extra, threshold) => {
  await page.evaluate((text) => { document.getElementById("extra")!.textContent = text; }, extra);
  return inkOf(await page.screenshot(), threshold);
};
async function open(page: Page, html: string, css: string, size: Size) {
  await page.setViewportSize(size);
  await page.setContent(`<!doctype html><html lang="en"><head><style>${faces}html,body{margin:0;background:#fff}</style><style>${css}</style><style id="extra"></style></head><body>${html}</body></html>`);
  await page.evaluate(async () => { await Promise.all([...document.fonts].map((face) => face.load())); await document.fonts.ready; });
}

const edges = ["left", "top", "right", "bottom"] as const;
const distance = (a: Box, b: Box) => Math.max(...edges.map((edge) => Math.abs(a[edge] - b[edge])));
const wordsOf = (block: string) => BLOCKS[block]!.text.split(" ").map((text, index) => ({ id: `${block}-${index}`, text }));

async function measureWords(read: Reader) {
  const inks: Record<string, Ink> = {};
  for (const block of Object.keys(BLOCKS)) for (const word of wordsOf(block)) inks[word.id] = await read(onlyWord(word.id), ANY_INK);
  return inks;
}
/** Lines as painted: the word's vertical middle picks the line, its left edge the place in it. */
function linesFrom(places: Record<string, Box>, tops: Record<string, number>) {
  return Object.fromEntries(Object.entries(BLOCKS).map(([block, { line }]) => {
    const rows: { text: string; left: number }[][] = [];
    for (const word of wordsOf(block)) {
      const place = places[word.id]!;
      const row = Math.floor(((place.top + place.bottom) / 2 - tops[block]!) / line);
      (rows[Number.isFinite(row) && row >= 0 ? row : 0] ??= []).push({ text: word.text, left: place.left });
    }
    return [block, [...rows].map((row) => (row ?? []).sort((a, b) => a.left - b.left).map((word) => word.text).join(" "))];
  }));
}
async function measureCard(read: Reader) {
  const boxes: Record<string, Ink> = {};
  for (const id of BOXES) boxes[id] = await read(onlyBox(id), HALF);
  const words = await measureWords(read);
  return { boxes, words, lines: linesFrom(words, Object.fromEntries(Object.keys(BLOCKS).map((id) => [id, boxes[id]!.top]))) };
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// === CHROMIUM'S ANSWER ===

const browser = await chromium.launch({ args: DETERMINISTIC_CHROMIUM_ARGS });
const page = await browser.newPage({ viewport: CARD, deviceScaleFactor: 1 });
await open(page, renderToStaticMarkup(card()), CARD_CSS, CARD);
const cardChromium = await page.screenshot({ path: output("card-chromium.png") });
const dom = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => {
  const { left, top, right, bottom } = document.getElementById(id)!.getBoundingClientRect();
  return [id, { left, top, right, bottom }];
})), [...BOXES, ...Object.keys(BLOCKS).flatMap((block) => wordsOf(block).map((word) => word.id))]) as Record<string, Box>;
const domLines = linesFrom(dom, Object.fromEntries(Object.keys(BLOCKS).map((id) => [id, dom[id]!.top])));
const reference = await measureCard(chromiumReader(page));

// === THE CARD ===

const cardPng = await collected(renderCard);
writeFileSync(output("card-takumi.png"), cardPng.value);
const cardFromHtml = await render(renderToStaticMarkup(card()), { ...CARD, css: [CARD_CSS], fonts, emoji: false });
const [paintA, paintB] = await Promise.all([cardPng.value, cardChromium].map((png) => sharp(png).flatten({ background: "#fff" }).greyscale().raw().toBuffer()));
const paintDifference = paintA!.reduce((worst, value, index) => Math.max(worst, Math.abs(value - paintB![index]!)), 0);
const takumi = await measureCard(takumiReader(card, CARD_CSS, CARD));
const boxOff = Math.max(...BOXES.map((id) => distance(takumi.boxes[id]!, dom[id]!)));
const wordOff = (words: Record<string, Ink>) => Math.max(...Object.keys(words).map((id) => distance(words[id]!, reference.words[id]!)));

const spaced = await measureCard(takumiReader(card, `${CARD_CSS} #card, #title { letter-spacing: 0.6px; }`, CARD));
const noInter = await collected(() => measureCard(takumiReader(card, CARD_CSS, CARD, fonts.slice(2))));

// === FRAMES BY TIME ===

await open(page, renderToStaticMarkup(motion()), MOTION_CSS, stage);
const shared = new Renderer();
const frames: { hash: string; png: Uint8Array }[] = [];
for (const time of frameTimes) { const png = await renderFrame(time, shared); frames.push({ hash: sha(png), png }); }
const shuffled = frameTimes.map((_, index) => (index * 7 + 3) % frameTimes.length);
const outOfOrder: string[] = [];
for (const index of shuffled) outOfOrder[index] = sha(await renderFrame(frameTimes[index]!));
const positions = [];
for (const time of frameTimes) {
  await page.evaluate((ms) => { for (const animation of document.getAnimations()) { animation.pause(); animation.currentTime = ms; } }, time);
  const read = takumiReader(motion, MOTION_CSS, stage, latin, time);
  positions.push({
    time,
    linear: (await read(onlyBox("linear"), HALF)).centreX, formula: 80 + 250 * (time / 1000),
    eased: (await read(onlyBox("eased"), HALF)).centreX, chromium: (await chromiumReader(page)(onlyBox("eased"), HALF)).centreX,
  });
}
const linearOff = Math.max(...positions.map((row) => Math.abs(row.linear - row.formula)));
const easedOff = Math.max(...positions.map((row) => Math.abs(row.eased - row.chromium)));

const hashAt = async (timeMs: number) => sha(await renderFrame(timeMs));
const fraction = { at: await hashAt(200 / 3), up: await hashAt(67), down: await hashAt(66) };

const other = JSON.parse(execFileSync(process.execPath, ["--import", "tsx", join(here, "check.ts"), "--hashes"], { cwd: here, encoding: "utf8" })) as { card: string; frames: string[] };

const webp = await renderAnimation({ scenes: [{ node: motion(), durationMs: MOTION.duration * 1000 }], ...stage, fps: MOTION.fps, css: [MOTION_CSS], fonts: latin, emoji: false, format: "webp", lossless: true });
writeFileSync(output("motion.webp"), webp);
const pages = (await sharp(webp).metadata()).pages ?? 1;
const pageMatches: boolean[] = [], wholeMsMatches: boolean[] = [];
for (let index = 0; index < pages; index += 1) {
  const pixels = (input: Uint8Array, options = {}) => sharp(input, options).flatten({ background: "#fff" }).removeAlpha().raw().toBuffer();
  const frame = frames[index], page = await pixels(webp, { page: index });
  pageMatches.push(frame !== undefined && page.equals(await pixels(frame.png)));
  wholeMsMatches.push(page.equals(await pixels(await renderFrame(Math.floor((index * 1000) / MOTION.fps)))));
}

// === FONTS ===

const line = (family: string, text = "iiii WWWW 0123") => () => render(`<div style="font:400 40px '${family}';color:#000">${text}</div>`, { width: 480, height: 80, fonts: latin, emoji: false });
const missing = await collected(line("No Such Family"));
const systemFamilies = ["DejaVu Sans", "Liberation Sans", "Arial", "Helvetica", "Times New Roman"];
const system = [];
for (const family of systemFamilies) system.push({ family, same: sha(await line(family)()) === sha(missing.value) });
const noArabic = await collected(line("Fixture Inter", "مرحبا"));
const chromiumLine = async (family: string) => { await open(page, `<div style="font:400 40px '${family}'">iiii WWWW 0123</div>`, "", { width: 480, height: 80 }); return sha(await page.screenshot()); };
const chromiumMissing = await chromiumLine("No Such Family");
const chromiumFindsSystemFont: string[] = [];
for (const family of systemFamilies) if (await chromiumLine(family) !== chromiumMissing) chromiumFindsSystemFont.push(family);

// === CSS THAT DIFFERS ===

const probeSize = { width: 320, height: 160 };
const probes: { feature: string; matches_chromium: boolean; warns: boolean }[] = [];
const probeTiles: Uint8Array[] = [], probeDetail: Record<string, unknown> = {};
for (const [feature, { html, css }] of Object.entries(PROBES)) {
  const mine = await collected(() => render(html, { ...probeSize, css: [css], fonts, emoji: false }));
  await open(page, html, css, probeSize);
  const theirs = await page.screenshot();
  const [a, b] = await Promise.all([mine.value, theirs].map((png) => sharp(png).flatten({ background: "#fff" }).greyscale().raw().toBuffer()));
  let different = 0;
  for (let index = 0; index < a!.length; index += 1) if (Math.abs(a![index]! - b![index]!) > 64) different += 1;
  probes.push({ feature, matches_chromium: different <= 20, warns: mine.warnings.length > 0 });
  probeDetail[feature] = { different, warnings: mine.warnings };
  probeTiles.push(mine.value, theirs);
}

// === SHEET AND RESULT ===

const pick = [0, 6, 12, 22];
await sharp({ create: { width: 1300, height: 1310, channels: 3, background: "#888" } }).composite([
  { input: await sharp(cardPng.value).resize(645).png().toBuffer(), left: 0, top: 0 },
  { input: await sharp(cardChromium).resize(645).png().toBuffer(), left: 655, top: 0 },
  ...await Promise.all(pick.map(async (index, slot) => ({ input: await sharp(frames[index]!.png).resize(320).png().toBuffer(), left: slot * 326, top: 375 }))),
  ...probeTiles.map((input, index) => ({ input: Buffer.from(input), left: (index % 4) * 326, top: 510 + Math.floor(index / 4) * 170 })),
]).png().toFile(output("sheet.png"));
const chromiumVersion = browser.version();
await browser.close();

const wordCount = Object.keys(takumi.words).length;
const result = {
  version: (JSON.parse(readFileSync(join(here, "node_modules/takumi-js/package.json"), "utf8")) as { version: string }).version,
  card: {
    boxes: BOXES.length, boxes_within_1px_of_dom: boxOff <= TOLERANCE_PX,
    words: wordCount, words_within_1px_of_chromium_ink: wordOff(takumi.words) <= TOLERANCE_PX,
    lines_match_chromium_dom: same(takumi.lines, domLines), html_string_same_bytes: sha(cardFromHtml) === sha(cardPng.value), lines: takumi.lines, warnings: cardPng.warnings.length,
  },
  wrong_input_is_caught: {
    letter_spacing: { lines_match: same(spaced.lines, domLines), words_within_1px: wordOff(spaced.words) <= TOLERANCE_PX },
    inter_not_supplied: { lines_match: same(noInter.value.lines, domLines), words_within_1px: wordOff(noInter.value.words) <= TOLERANCE_PX, warns: noInter.warnings.some((text) => text.includes("Fixture Inter")) },
    frame_7_at_frame_8_position: Math.abs(positions[7]!.linear - positions[8]!.formula) <= TOLERANCE_PX,
  },
  frames: {
    count: frames.length, distinct: new Set(frames.map((frame) => frame.hash)).size,
    linear_within_1px_of_formula: linearOff <= TOLERANCE_PX, eased_within_1px_of_chromium: easedOff <= TOLERANCE_PX,
    time_66_67_ms_same_as_67_ms: fraction.at === fraction.up, time_66_67_ms_same_as_66_ms: fraction.at === fraction.down,
    shuffled_matches_sequential: same(outOfOrder, frames.map((frame) => frame.hash)),
  },
  second_process: { card_same_bytes: other.card === sha(cardPng.value), frames_same_bytes: same(other.frames, frames.map((frame) => frame.hash)) },
  render_animation: { pages, pages_equal_single_frames: pageMatches.filter(Boolean).length, pages_equal_frames_at_whole_ms: wholeMsMatches.filter(Boolean).length },
  fonts: {
    system_family_same_as_missing_family: system.every((row) => row.same),
    missing_family_warns: missing.warnings.some((text) => text.includes("No Such Family")),
    arabic_without_a_font_warns: noArabic.warnings.some((text) => text.includes("No font draws")),
  },
  css: probes,
};
writeFileSync(output("result.json"), `${JSON.stringify(result, null, 2)}\n`);
writeFileSync(output("measured.json"), JSON.stringify({
  chromium: chromiumVersion, paintDifference, boxOff, wordOff: wordOff(takumi.words), wordOffLetterSpaced: wordOff(spaced.words), wordOffNoInter: wordOff(noInter.value.words),
  linearOff, easedOff, spacedLines: spaced.lines, noInterLines: noInter.value.lines, noInterWarnings: [...new Set(noInter.warnings)],
  cardHash: sha(cardPng.value), pageMatches, positions, system, chromiumFindsSystemFont, missingWarnings: missing.warnings, arabicWarnings: noArabic.warnings, probeDetail, domLines, boxes: takumi.boxes, dom,
}, null, 2));
const { card: c, frames: f, second_process: s, fonts: t, render_animation: r, wrong_input_is_caught: w } = result;
const passed = c.boxes_within_1px_of_dom && c.words_within_1px_of_chromium_ink && c.lines_match_chromium_dom && c.html_string_same_bytes
  && !w.letter_spacing.lines_match && !w.letter_spacing.words_within_1px && !w.inter_not_supplied.words_within_1px && !w.frame_7_at_frame_8_position
  && f.linear_within_1px_of_formula && f.eased_within_1px_of_chromium && f.shuffled_matches_sequential && s.card_same_bytes && s.frames_same_bytes
  && r.pages === f.count && r.pages_equal_frames_at_whole_ms === r.pages && t.system_family_same_as_missing_family && t.arabic_without_a_font_warns;
if (r.pages_equal_single_frames !== r.pages) console.log(`KNOWN FAIL: ${r.pages_equal_single_frames} of ${r.pages} renderAnimation pages equal the frame rendered alone at its exact time`);
if (!passed) { console.error(JSON.stringify(result, null, 1)); process.exit(1); }
