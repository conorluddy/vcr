// Writes a title on with Tegaki and checks it against Chromium's own setting of the same text.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, openScenePage, settleFrame, shuffle } from "@vcr/capture";
import sharp from "sharp";

interface Letter { char: string; index: number; left: number; right: number }
interface Drawn { hash: number; ink: number; hasStrokes: boolean[] }
type Probe = Record<string, (...args: unknown[]) => unknown>;

const WIDTH = 1280, HEIGHT = 720, FPS = 15, WRITE_END = 3.4;
const MIN_OVERLAP = 0.9, MAX_OUTSIDE = 0.01, MAX_ALPHA_DROP = 16;
const here = dirname(fileURLToPath(import.meta.url));
const output = (name: string): string => join(here, "output", name);
const scene = { sceneFile: join(here, "scene.html"), width: WIDTH, height: HEIGHT };

// === Measurements on alpha planes ===
const alphaOf = async (png: Buffer | string): Promise<Uint8Array> => new Uint8Array(await sharp(png).ensureAlpha().extractChannel(3).raw().toBuffer());
const inked = (plane: Uint8Array, index: number): boolean => (plane[index] ?? 0) >= 128;

/** Overlap of two planes, and the share of `drawn` further than 1 px from `reference`. */
function compare(drawn: Uint8Array, reference: Uint8Array): { overlap: number; outside: number; passes: boolean } {
  let both = 0, either = 0, total = 0, stray = 0;
  for (let i = 0; i < drawn.length; i += 1) {
    const a = inked(drawn, i), b = inked(reference, i);
    if (a && b) both += 1;
    if (a || b) either += 1;
    if (!a) continue;
    total += 1;
    let near = false;
    for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) near ||= inked(reference, i + dy * WIDTH + dx);
    if (!near) stray += 1;
  }
  const overlap = both / either, outside = stray / total;
  return { overlap, outside, passes: overlap >= MIN_OVERLAP && outside <= MAX_OUTSIDE };
}

function largestDrop(planes: Uint8Array[]): number {
  let drop = 0;
  for (let f = 1; f < planes.length; f += 1) for (let i = 0; i < WIDTH * HEIGHT; i += 1) drop = Math.max(drop, planes[f - 1]![i]! - planes[f]![i]!);
  return drop;
}

/** First frame in which at least `share` of the reference ink inside a region is drawn. */
function arrival(planes: Uint8Array[], reference: Uint8Array, left: number, right: number, top: number, bottom: number, share: number): number {
  const region: number[] = [];
  for (let y = Math.round(top); y < bottom; y += 1) for (let x = Math.round(left); x < right; x += 1) if (inked(reference, y * WIDTH + x)) region.push(y * WIDTH + x);
  if (region.length === 0) throw new Error("Empty region: the check would measure nothing");
  return planes.findIndex((plane) => region.filter((i) => inked(plane, i)).length >= region.length * share);
}
const neverGoesBack = (values: number[]): boolean => values.every((value, i) => value >= 0 && (i === 0 || value >= values[i - 1]!));
const round = (value: number): number => Number(value.toFixed(4));

// === Capture ===
const report = await captureFrames({ ...scene, fps: FPS, outputDirectory: output("frames"), verifyDeterminism: true });
const planes: Uint8Array[] = [];
for (let f = 0; f < report.frames; f += 1) planes.push(await alphaOf(output(`frames/frame-${String(f).padStart(4, "0")}.png`)));
const last = planes.at(-1)!;

const open = await openScenePage(scene);
const { page } = open;
const probe = <T>(name: string, ...args: unknown[]): Promise<T> => page.evaluate(([key, rest]) => (window as unknown as { __probe: Probe }).__probe[key as string]!(...(rest as unknown[])), [name, args] as const) as Promise<T>;
const shot = async (file?: string): Promise<Buffer> => { await settleFrame(page); return page.screenshot({ type: "png", ...(file ? { path: output(file) } : {}) }); };
const digest = (png: Buffer): string => createHash("sha256").update(png).digest("hex");

const chromium = page.context().browser()!.version();
const naturalSeconds = await probe<number>("duration");
const synchronous = await probe<boolean>("synchronous", 1.7);
const letters = await probe<Letter[]>("letters");
const metrics = await probe<{ baseline: number; xHeight: number }>("metrics");
const seeds = await probe<Record<string, boolean>>("seeds");
const missing = await probe<{ before: Drawn; after: Drawn }>("missingCharacter", "Ж");
const present = await probe<{ before: Drawn; after: Drawn }>("missingCharacter", "A");
const unknownFamily = await probe<string>("unknownFamily");

const TEXT = "A river in winter";
const referencePlane = async (text: string, dx: number, file?: string): Promise<Uint8Array> => { await probe("showReference", text, dx); return alphaOf(await shot(file)); };
const reference = await referencePlane(TEXT, 0, "reference.png");
const finished = compare(last, reference);
const moved = compare(await referencePlane(TEXT, 1), reference);
const otherTitle = compare(await referencePlane("A winter in river", 0), reference);
// The same title with the dots tagged as deferred.
await probe("showTitle", {});
await probe("tagDots");
const taggedPlanes: Uint8Array[] = [];
for (let f = 0; f < report.frames; f += 1) { await page.evaluate((t) => (window as unknown as { __scene: { seek: (s: number) => void } }).__scene.seek(t), f / FPS); taggedPlanes.push(await alphaOf(await shot(f === 28 ? "tagged-dots.png" : undefined))); }
await probe("showTitle", { quality: {} });
const bare = compare(await alphaOf(await shot("bare-strokes.png")), reference);

// The library's own clock, asked for the same moment twice.
await probe("useDefaultClock");
await page.waitForTimeout(300);
const clockA = digest(await shot());
await page.waitForTimeout(300);
const clockB = digest(await shot());
await probe("noShaper");
const unshaped = compare(await alphaOf(await shot("no-shaper.png")), reference);

// === Reading order ===
const quarter = (letter: Letter): [number, number] => { const inset = (letter.right - letter.left) / 4; return [letter.left + inset, letter.right - inset]; };
const letterFrames = letters.map((letter) => arrival(planes, reference, ...quarter(letter), 0, HEIGHT, 0.25));
const wordEnd = (letter: Letter): number => { const stop = TEXT.indexOf(" ", letter.index); return (stop < 0 ? TEXT.length : stop) - 1; };
interface Dot { dot: number; stem: number; word_finished: number }
const dotsIn = (frames: Uint8Array[]): Dot[] => letters.filter((letter) => letter.char === "i").map((letter) => {
  const letterFrame = (index: number): number => arrival(frames, reference, ...quarter(letters.find((other) => other.index === index)!), 0, HEIGHT, 0.25);
  // Caveat leans right, so the dot sits to the right of its stem: look from the middle of the box to half a width past it.
  const dot = arrival(frames, reference, (letter.left + letter.right) / 2, letter.right + (letter.right - letter.left) / 2, 0, metrics.baseline - metrics.xHeight * 1.15, 0.25);
  return { dot, stem: letterFrame(letter.index), word_finished: letterFrame(wordEnd(letter)) };
});
const lateDots = (found: Dot[]): boolean => found.every(({ dot, word_finished }) => dot > word_finished);
const dots = dotsIn(planes), taggedDots = dotsIn(taggedPlanes);

// Which bundled fonts write the stem of "i" before its dot, and how many Caveat glyphs carry a "defer" tag.
interface Stroke { p: number[][]; d: number; r?: number }
interface Bundle { glyphData: Record<string, { s: Stroke[] }>; glyphDataById?: Record<string, { s: Stroke[] }> }
const FONTS = ["amiri", "atma", "caveat", "ems-allure", "hershey-script", "italianno", "klee-one", "lxgw-wenkai", "nanum-pen-script", "parisienne", "suez-one", "tangerine", "tillana"];
const bundles = await Promise.all(FONTS.map(async (name) => ({ name, bundle: ((await import(`tegaki/fonts/${name}`)) as { default: Bundle }).default })));
const top = (stroke: Stroke): number => Math.min(...stroke.p.map((point) => point[1]!));
const stemFirst = bundles.filter(({ bundle }) => { const strokes = bundle.glyphData["i"]!.s; const dot = strokes.reduce((a, b) => (top(b) < top(a) ? b : a)); return strokes.length > 1 && dot.d > 0; }).map(({ name }) => name);
const caveat = bundles.find(({ name }) => name === "caveat")!.bundle;
const deferred = Object.values({ ...caveat.glyphData, ...caveat.glyphDataById }).filter((glyph) => glyph.s.some((stroke) => (stroke.r ?? 0) < 0)).length;

// === CLI files ===
const cli: Record<string, unknown> = {};
const cliMeasured: Record<string, unknown> = {};
for (const mode of ["once", "loop"]) {
  const animations = await probe<{ css: number; smil: number }>("showSvg", `output/${mode}.svg`);
  const times = Array.from({ length: 10 }, (_, i) => i * 0.6);
  const sample = async (order: number[]): Promise<string[]> => { const hashes: string[] = []; for (const i of order) { await probe("seekSvg", times[i]); hashes[i] = digest(await shot(`${mode}-${i}.png`)); } return hashes; };
  const forward = await sample(times.map((_, i) => i));
  const mixed = await sample(shuffle(times.map((_, i) => i), 0x5eed));
  cli[mode] = { css_animations: animations.css > 0, smil_animations: animations.smil > 0, shuffled_matches_sequential: forward.join() === mixed.join(), times_differ: new Set(forward).size > 5 };
  cliMeasured[mode] = { animations, distinct: new Set(forward).size };
}
await open.close();

// === Contact sheet: ten moments, then static text ===
const tiles = [0, 6, 10, 16, 22, 28, 34, 42, 48, 59].map((f) => output(`frames/frame-${String(f).padStart(4, "0")}.png`)).concat(output("reference.png"), output("bare-strokes.png"));
const cells = await Promise.all(tiles.map((file) => sharp(file).extract({ left: 60, top: 240, width: 1160, height: 240 }).flatten({ background: "#f4efe4" }).resize(700).toBuffer()));
const cellHeight = (await sharp(cells[0]!).metadata()).height! + 6;
await sharp({ create: { width: 1406, height: cellHeight * 6, channels: 3, background: "#888" } }).composite(cells.map((input, i) => ({ input, left: (i % 2) * 706, top: Math.floor(i / 2) * cellHeight }))).png().toFile(output("contact-sheet.png"));

// === Results ===
const inkOf = (plane: Uint8Array): number => plane.reduce((sum, value) => sum + value, 0);
const drop = largestDrop(planes), reversedDrop = largestDrop([...planes].reverse());
const held = report.hashes.slice(Math.ceil(WRITE_END * FPS));
const versionOf = (name: string): string => (JSON.parse(readFileSync(join(here, "node_modules", name, "package.json"), "utf8")) as { version: string }).version;
const result = {
  versions: { tegaki: versionOf("tegaki"), harfbuzzjs: versionOf("harfbuzzjs") },
  frames: report.frames,
  shuffled_matches_sequential: report.shuffled_matches_sequential,
  render_done_when_update_returns: synchronous,
  first_frame_empty: inkOf(planes[0]!) === 0,
  held_frames_identical: held.length > 1 && new Set(held).size === 1,
  ink_only_grows: drop <= MAX_ALPHA_DROP,
  finished_matches_static_text: finished.passes,
  letters_in_reading_order: neverGoesBack(letterFrames),
  letters_checked: letters.length,
  bare_strokes_match_static_text: bare.passes,
  without_shaper_matches_static_text: unshaped.passes,
  dots_after_their_word: lateDots(dots),
  dots: { checked: dots.length, before_their_own_stem: dots.every(({ dot, stem }) => dot < stem), after_their_word_once_tagged: lateDots(taggedDots), caveat_glyphs_tagged_as_deferred: deferred, bundled_fonts_with_stem_first: stemFirst },
  family_without_bundle: unknownFamily,
  missing_character: { has_strokes: missing.after.hasStrokes[0], blank_until_the_end: missing.before.ink === 0 && missing.after.ink > 0, written_character_is_not: present.before.ink > 0 },
  seeds,
  cli,
  wrong_inputs_fail: { text_moved_1px: !moved.passes, other_title: !otherTitle.passes, frames_reversed: reversedDrop > MAX_ALPHA_DROP, letters_backwards: !neverGoesBack([...letterFrames].reverse()), default_clock: clockA !== clockB },
};
const measured = {
  chromium, node: process.version, natural_seconds: naturalSeconds, largest_alpha_drop: drop, largest_alpha_drop_reversed: reversedDrop,
  overlap: Object.fromEntries(Object.entries({ finished, bare, unshaped, moved, otherTitle }).map(([key, value]) => [key, { overlap: round(value.overlap), outside: round(value.outside), passes: value.passes }])),
  letter_frames: letters.map((letter, i) => `${letter.char}:${letterFrames[i]}`).join(" "), dots, taggedDots, metrics, cli: cliMeasured, capture_fps: report.frames_per_second,
};
writeFileSync(output("measured.json"), `${JSON.stringify(measured, null, 2)}\n`);
writeFileSync(output("result.json"), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(measured));
