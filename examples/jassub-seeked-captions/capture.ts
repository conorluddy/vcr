// Captures the caption scene, awaiting JASSUB before each screenshot, and checks it against the script and native libass.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureSceneFrame, frameFilename, openScenePage, settleFrame, shuffle } from "@vcr/capture";
import sharp from "sharp";
import type {} from "./scene.js";

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, "output");
const WIDTH = 640;
const HEIGHT = 360;
const FPS = 25;
const FRAMES = 75;
const FRAME_BYTES = WIDTH * HEIGHT * 4;
const STALL_MS = 400;

// === WHAT THE SCRIPT SAYS, in whole centiseconds ===

type Cue = "white" | "yellow" | "cyan" | "red";
const CUES: Array<{ cue: Cue; start: number; end: number }> = [
  { cue: "white", start: 20, end: 100 },
  { cue: "yellow", start: 60, end: 140 },
  { cue: "cyan", start: 160, end: 240 },
  { cue: "red", start: 240, end: 300 },
  { cue: "yellow", start: 804, end: 824 },
];
/** Cues on screen at a frame. The rectangle fades from nothing, so its first frame is empty. */
function expectedCues(frame: number): string {
  const time = (frame * 100) / FPS;
  return CUES.filter(({ cue, start, end }) => time >= start && time < end && !(cue === "red" && time === start)).map(({ cue }) => cue).sort().join("+");
}

// === READING FRAMES ===

interface Box { left: number; top: number; right: number; bottom: number }

/** Bounding box of pixels at least `threshold` opaque; right and bottom are exclusive. */
function inkBox(rgba: Buffer, threshold: number): Box | null {
  const box: Box = { left: WIDTH, top: HEIGHT, right: 0, bottom: 0 };
  for (let index = 0; index < WIDTH * HEIGHT; index += 1) {
    if (rgba[index * 4 + 3]! < threshold) continue;
    const x = index % WIDTH;
    const y = Math.floor(index / WIDTH);
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x + 1);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y + 1);
  }
  return box.right === 0 ? null : box;
}

/** Which cues are drawn, told apart by the exact fill colour each has in the script. */
function visibleCues(rgba: Buffer): string {
  const seen = new Set<string>();
  for (let offset = 0; offset < rgba.length; offset += 4) {
    const alpha = rgba[offset + 3]!;
    if (alpha === 0) continue;
    const key = [rgba[offset]!, rgba[offset + 1]!, rgba[offset + 2]!].join();
    if (key === "255,0,0") seen.add("red");
    if (alpha < 255) continue;
    if (key === "255,255,255") seen.add("white");
    else if (key === "255,255,0") seen.add("yellow");
    else if (key === "0,255,255") seen.add("cyan");
    else if (key !== "255,0,0") seen.add(`unexpected ${key}`);
  }
  return [...seen].sort().join("+");
}

const decode = (png: Buffer): Promise<Buffer> => sharp(png).ensureAlpha().raw().toBuffer();

// === CAPTURE ===

const scene = await openScenePage({ sceneFile: join(here, "scene.html"), width: WIDTH, height: HEIGHT });
const { page } = scene;

/** Seek, wait for JASSUB's worker to finish this frame, let it reach the compositor, then capture. */
async function captureSettled(frame: number): Promise<Buffer> {
  await page.evaluate(async (seconds) => {
    window.__scene.seek(seconds);
    await window.__scene.whenSettled();
  }, frame / FPS);
  await settleFrame(page);
  return page.screenshot({ type: "png" });
}

await page.evaluate(() => window.__load());
const chromium = page.context().browser()!.version();
const isolated = await page.evaluate(() => self.crossOriginIsolated);
const frames = Array.from({ length: FRAMES }, (_, frame) => frame);
mkdirSync(join(output, "frames"), { recursive: true });
const pngs: Buffer[] = [];
for (const frame of frames) {
  pngs[frame] = await captureSettled(frame);
  writeFileSync(join(output, "frames", frameFilename(frame)), pngs[frame]!);
}
const outOfOrder = [];
for (const frame of shuffle(frames, 0x5eed)) if (!(await captureSettled(frame)).equals(pngs[frame]!)) outOfOrder.push(frame);
const pixels = new Map<number, Buffer>();
for (const frame of frames) pixels.set(frame, await decode(pngs[frame]!));
for (const frame of [200, 201]) pixels.set(frame, await decode(await captureSettled(frame)));

// === CHECKS AGAINST THE SCRIPT ===

const wrongFrames = (read: (frame: number) => Buffer): number[] => [...pixels.keys()].filter((frame) => visibleCues(read(frame)) !== expectedCues(frame));
const wrongCueFrames = wrongFrames((frame) => pixels.get(frame)!);
// Half covered: libass leaves a 1% halo one pixel outside a vertical edge.
const rectangle = inkBox(pixels.get(74)!, 128);
const slide = Array.from({ length: 20 }, (_, index) => 40 + index).map((frame) => {
  const box = inkBox(pixels.get(frame)!, 128)!;
  return { frame, centre: (box.left + box.right) / 2, expected: 160 + (320 * (frame - 40)) / 20 };
});
const slideOffset = slide.map(({ centre, expected }) => centre - expected);
const fade = Array.from({ length: 14 }, (_, index) => 61 + index).map((frame) => ({
  frame,
  alpha: pixels.get(frame)![(225 * WIDTH + 470) * 4 + 3]!,
  expected: 255 * Math.min(1, ((frame - 60) * 40) / 400),
}));

// === CHECKS AGAINST NATIVE LIBASS ===

const native = readFileSync(join(output, "native.rgba"));
const nativeFrame = (frame: number): Buffer => {
  const position = frame < FRAMES ? frame : FRAMES + frame - 200;
  // Drawn over opaque black in colours whose brightest channel is 255, so that channel is the coverage.
  const rgba = Buffer.from(native.subarray(position * FRAME_BYTES, (position + 1) * FRAME_BYTES));
  for (let offset = 0; offset < FRAME_BYTES; offset += 4) rgba[offset + 3] = Math.max(rgba[offset]!, rgba[offset + 1]!, rgba[offset + 2]!);
  return rgba;
};
const comparisons = [...pixels].map(([frame, rgba]) => {
  const reference = nativeFrame(frame);
  // 32 of 255: low enough to see faint edges, high enough to skip rounding noise.
  const ours = inkBox(rgba, 32);
  const theirs = inkBox(reference, 32);
  const edge = ours && theirs ? Math.max(...(["left", "top", "right", "bottom"] as const).map((side) => Math.abs(ours[side] - theirs[side]))) : null;
  let largestAlphaDifference = 0;
  for (let offset = 3; offset < FRAME_BYTES; offset += 4) largestAlphaDifference = Math.max(largestAlphaDifference, Math.abs(rgba[offset]! - reference[offset]!));
  return { frame, ours, theirs, same_presence: (ours === null) === (theirs === null), edge, largestAlphaDifference };
});

// === WRONG INPUTS AND TRAPS ===

// One cue a frame late: check 1 must notice, and only at that cue's edges.
const track = readFileSync(join(here, "captions.ass"), "utf8");
const lateTrack = track.replace("0:00:00.60,0:00:01.40", "0:00:00.64,0:00:01.44");
if (lateTrack === track) throw new Error("the deliberately wrong track is identical to the right one");
await page.evaluate((late) => window.__load({ track: late }), lateTrack);
const latePixels = new Map<number, Buffer>();
for (const frame of frames) latePixels.set(frame, await decode(await captureSettled(frame)));
const lateFrames = frames.filter((frame) => visibleCues(latePixels.get(frame)!) !== expectedCues(frame));

// The font withheld: nothing may be drawn, or some other font is standing in.
await page.evaluate(() => window.__load({ withFont: false }));
const withoutFont = await decode(await captureSettled(10));

// No warm-up draw: is the first caption on the page in time? Depends on the machine, so it is measured, not expected.
await page.evaluate(() => window.__load({ warmUp: false }));
await captureSettled(4);
const firstCaptionWithoutWarmUp = visibleCues(await decode(await captureSettled(5)));

// A slow worker. captureSceneFrame is the harness's own step, which does not await the scene.
await page.evaluate((stallMs) => window.__load({ stallMs }), STALL_MS);
await captureSettled(10);
const notAwaited = visibleCues(await decode(await captureSceneFrame(scene, 45, FPS)));
await page.evaluate(() => window.__scene.whenSettled());
const awaited = await captureSettled(45);

// Two overlapping manualRender calls: does the second promise wait for its own frame?
await captureSettled(37);
const overlapping = await page.evaluate(async () => {
  const first = window.__rawRender(10 / 25);
  const startedAt = performance.now();
  await window.__rawRender(45 / 25);
  const secondMs = performance.now() - startedAt;
  await first;
  return { secondMs, bothMs: performance.now() - startedAt };
});
await scene.close();

// === REPORT ===

const version = (name: string): string => (JSON.parse(readFileSync(join(here, "node_modules", name, "package.json"), "utf8")) as { version: string }).version;
const nativeLog = readFileSync(join(output, "native.log"), "utf8");
const native_libass = /libass source: .*?([\d.]+)$/m.exec(nativeLog)?.[1];
const nativeFonts = nativeLog.split(/\r?\n/).filter((line) => line.includes("fontselect:"));
const result = {
  jassub: version("jassub"),
  frames: FRAMES,
  frames_checked_against_script: pixels.size,
  frames_with_wrong_cues: wrongCueFrames,
  cue_at_frame_200: visibleCues(pixels.get(200)!),
  cue_at_frame_201: visibleCues(pixels.get(201)!),
  rectangle,
  slide_follows_move_within_1px: slideOffset.every((offset) => Math.abs(offset) <= 1),
  fade_within_2_of_255: fade.every(({ alpha, expected }) => Math.abs(alpha - expected) <= 2),
  native_libass_same_presence: comparisons.every((row) => row.same_presence),
  native_libass_ink_boxes_within_1px: comparisons.every((row) => row.edge === null || row.edge <= 1),
  ink_without_the_pinned_font: inkBox(withoutFont, 1),
  native_libass_used_the_pinned_font: nativeFonts.length > 0 && nativeFonts.every((line) => line.endsWith("-> ArchivoBlack-Regular, 0, ArchivoBlack-Regular")),
  shuffled_matches_sequential: outOfOrder.length === 0,
  slow_worker: { frame: 45, expected: expectedCues(45), captured_without_waiting: notAwaited, captured_after_waiting_is_identical: awaited.equals(pngs[45]!) },
  overlapping_render_promise_waits_for_its_frame: overlapping.secondMs >= STALL_MS,
  wrong_frames_when_one_cue_is_a_frame_late: lateFrames,
};
writeFileSync(join(output, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
writeFileSync(join(output, "measured.json"), `${JSON.stringify({ chromium, native_libass, isolated, firstCaptionWithoutWarmUp, overlapping, nativeFonts, outOfOrder, slide, fade, comparisons }, null, 2)}\n`);

const labelled = [4, 5, 14, 15, 24, 25, 34, 35, 40, 50, 59, 60, 61, 65, 70, 74];
const tiles = await Promise.all(labelled.map(async (frame, index) => ({
  input: await sharp(pngs[frame]!).flatten({ background: "#303030" }).resize(316).composite([{ input: Buffer.from(`<svg width="316" height="178"><text x="270" y="16" font-size="13" fill="#aaa">f${frame}</text></svg>`) }]).png().toBuffer(),
  left: (index % 4) * 320,
  top: Math.floor(index / 4) * 182,
})));
await sharp({ create: { width: 1280, height: 728, channels: 3, background: "#000" } }).composite(tiles).png().toFile(join(output, "sheet.png"));

const passed = wrongCueFrames.length === 0 && result.cue_at_frame_200 === "" && result.cue_at_frame_201 === "yellow"
  && JSON.stringify(rectangle) === JSON.stringify({ left: 420, top: 200, right: 520, bottom: 250 })
  && result.slide_follows_move_within_1px && result.fade_within_2_of_255 && result.native_libass_same_presence && result.native_libass_ink_boxes_within_1px
  && result.ink_without_the_pinned_font === null && result.native_libass_used_the_pinned_font && result.shuffled_matches_sequential
  && notAwaited !== expectedCues(45) && result.slow_worker.captured_after_waiting_is_identical && JSON.stringify(lateFrames) === "[15,35]";
if (!passed) { console.error(JSON.stringify(result, null, 1)); process.exit(1); }
