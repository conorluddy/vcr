// Judges every layout by the glyph pixels Chromium draws, then writes output/facts.json and output/measured.json.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, openScenePage } from "@vcr/capture";
import type { Build } from "./build.js";
import { BACKENDS } from "./backends.js";
import { WORDS, level, makeCloud, plain, seeded, turned, type Position, type Word } from "./layout.js";
import { runTraps } from "./traps.js";

interface Verdict { words: number; ink: number; shared: number; solidShared: number; outside: number; blank: number; pairs: string[]; closest: number | null }
interface JudgeOptions { svg?: boolean; scale?: number; gapLimit?: number }
interface BrowserOptions { seed: number; angle?: "level" | "turned"; padding?: number }
interface BrowserLayout { placed: Position[]; dropped: unknown[] }
interface Tools {
  judge(words: Position[], options?: JudgeOptions): Promise<Verdict>;
  inBrowser(words: Word[], options: BrowserOptions): BrowserLayout;
  layoutBeforeFontLoads(seed: number): Promise<{ before: BrowserLayout; after: BrowserLayout }>;
  drawSheet(panels: Array<{ title: string; words: Position[] }>): void;
}
declare const window: { tools: Tools; wordsAt(t: number): Position[] };

const here = dirname(fileURLToPath(import.meta.url));
const output = (name: string): string => join(here, "output", name);
const firstBytes = readFileSync(output("build-1.json"), "utf8");
const built = JSON.parse(firstBytes) as Build;
const canvas = BACKENDS.napi;
// Every frame of the move between the clouds, and every tenth of the rest: sampling the move at 4 fps hid a fault.
const SCENE_FRAMES = Array.from({ length: 90 }, (_, frame) => frame).filter((frame) => frame % 10 === 0 || (frame >= 48 && frame <= 78));
const started = Date.now();
const mark = (stage: string): void => console.error(`${stage}: ${Date.now() - started} ms`);
const traps = runTraps();
mark("traps");

const scene = await openScenePage({ sceneFile: join(here, "scene.html"), serveRoot: here, width: 1280, height: 720 });
const moving = await scene.page.evaluate(() => [1.4, 2.0, 2.1, 2.8].map((t) => ({ t, words: window.wordsAt(t) })));
await scene.close();

const { page, close } = await openScenePage({ sceneFile: join(here, "judge.html"), serveRoot: here, width: 1600, height: 1500 });
const chromium = page.context().browser()!.version();
const judge = (words: Position[], options: JudgeOptions = {}): Promise<Verdict> => page.evaluate(([w, o]) => window.tools.judge(w, o), [words, options] as const);
const inBrowser = (options: BrowserOptions): Promise<BrowserLayout> => page.evaluate(([w, o]) => window.tools.inBrowser(w, o), [WORDS, options] as const);

// === The claim: 30 layouts from three backends ===
const layouts: Array<{ backend: string; angle: string; seed: number; placed: Position[]; dropped: number }> = [...built.layouts];
for (const angle of ["level", "turned"] as const) for (const seed of [1, 2, 3, 4, 5]) {
  const { placed, dropped } = await inBrowser({ seed, angle });
  layouts.push({ backend: "browser", angle, seed, placed, dropped: dropped.length });
}
const drawn = [];
for (const layout of layouts) drawn.push({ ...layout, verdict: await judge(layout.placed), svg: layout.seed === 1 ? await judge(layout.placed, { svg: true }) : null });
const svgs = drawn.flatMap(({ svg, verdict }) => (svg ? [{ svg, verdict }] : []));
mark("layouts");
const everyWord = JSON.stringify(WORDS.map(({ text }) => text).sort());
const clean = (verdict: Verdict): boolean => verdict.shared === 0 && verdict.outside === 0 && verdict.blank === 0;
const samePlaces = (a: Position[], b: Position[]): number => a.filter((word, index) => word.x === b[index]?.x && word.y === b[index]?.y).length;
const seedOne = (backend: string, angle: string): Position[] => layouts.find((l) => l.backend === backend && l.angle === angle && l.seed === 1)!.placed;

const scaled: Record<string, Verdict> = {};
for (const scale of [0.5, 1.5, 3]) scaled[scale] = await judge(seedOne("napi", "turned"), { scale });
const padded: Record<string, Verdict> = {};
for (const padding of [0, 1, 2, 5]) {
  const cloud = makeCloud(WORDS, { canvas, padding, random: seeded(1), rotate: turned });
  padded[padding] = await judge(plain(cloud.placed), { gapLimit: 14 });
}

const defaultPadding: Array<{ angle: string; seed: number; shared: number }> = [];
for (const [angle, rotate] of [["level", level], ["turned", turned]] as const) for (const seed of [2, 3]) {
  const cloud = makeCloud(WORDS, { canvas, padding: 1, random: seeded(seed), rotate });
  defaultPadding.push({ angle, seed, shared: (await judge(plain(cloud.placed))).shared });
}
mark("padding");

// === Wrong inputs ===
const good = seedOne("napi", "level");
const collided = good.map((word, index) => (index === 1 ? { ...word, x: good[0]!.x, y: good[0]!.y } : word));
const pushed = good.map((word) => ({ ...word, x: word.x + 640 }));
const misspelt = plain(makeCloud(WORDS, { canvas, random: seeded(1), font: '"VCR Clowd"' }).placed);
const late = await page.evaluate(() => window.tools.layoutBeforeFontLoads(1));
const untruncated = plain(makeCloud(WORDS.map((word) => ({ ...word, size: word.size + 0.9 })), { canvas, random: seeded(1), padding: 1 }).placed).map((word) => ({ ...word, size: word.size + 0.9 }));
const wrong = {
  one_word_moved: await judge(collided), pushed_sideways: await judge(pushed),
  misspelt_family: await judge(misspelt), font_loaded_late: await judge(late.before.placed),
  size_drawn_unrounded: await judge(untruncated),
};

const clouds: Record<string, Verdict> = {};
for (const [name, words] of Object.entries(traps.clouds)) clouds[name] = await judge(words);
const sceneVerdicts: Array<{ t: number; verdict: Verdict }> = [];
for (const { t, words } of moving) sceneVerdicts.push({ t, verdict: await judge(words, { svg: true }) });

mark("clouds");
const panels = [
  { title: "Good: level words, seed 1", words: good },
  { title: "Good: turned words, seed 1", words: seedOne("napi", "turned") },
  { title: "Failure: web font loaded after the layout", words: late.before.placed },
  { title: "Failure: overflow left at its default", words: traps.clouds.spill },
  { title: "Failure: smallest first, biggest words dropped", words: traps.clouds.smallestFirst },
  { title: "Scene halfway between two clouds", words: moving.find(({ t }) => t === 2.1)!.words },
];
await page.evaluate((p) => window.tools.drawSheet(p), panels);
await page.locator("#sheet").screenshot({ path: output("contact.png") });
await close();

mark("sheet");
const capture = await captureFrames({ sceneFile: join(here, "scene.html"), serveRoot: here, width: 1280, height: 720, fps: 30, frames: SCENE_FRAMES, outputDirectory: output("frames"), verifyDeterminism: true });

mark("capture");
const resting = sceneVerdicts.filter(({ t }) => t === 1.4 || t === 2.8);
const checks: Record<string, boolean> = {
  placed: layouts.length === 30 && layouts.every(({ placed, dropped }) => dropped === 0 && JSON.stringify(placed.map(({ text }) => text).sort()) === everyWord),
  "no-overlap": drawn.every(({ verdict }) => verdict.shared === 0 && verdict.blank === 0),
  inside: [...drawn.map(({ verdict }) => verdict), clouds["crowded"]!, clouds["fitted"]!].every(({ outside }) => outside === 0),
  svg: svgs.length === 6 && svgs.every(({ svg, verdict }) => clean(svg) && Math.abs(svg.ink / verdict.ink - 1) < 0.02),
  scaled: Object.values(scaled).every(clean),
  padding: [1, 2, 5].every((padding) => (padded[padding]!.closest ?? 0) >= 2 * padding),
  repeat: firstBytes === readFileSync(output("build-2.json"), "utf8") && built.clockReads === 0,
  growing: traps.facts.place_moves_other_words === 0 && traps.facts.added_and_enlarged_words_placed && clean(clouds["afterGrowing"]!),
  scene: capture.shuffled_matches_sequential === true && resting.length === 2 && resting.every(({ verdict }) => clean(verdict)),
};
const wrongInputs = {
  one_word_moved_overlaps: wrong.one_word_moved.solidShared > 0, pushed_sideways_leaves_box: wrong.pushed_sideways.outside > 0,
  misspelt_family_overlaps: wrong.misspelt_family.solidShared > 0, font_loaded_late_overlaps: wrong.font_loaded_late.solidShared > 0,
};
const facts = {
  words: WORDS.length, layouts: layouts.length, checks: Object.fromEntries(Object.entries(checks).map(([name, ok]) => [name, ok ? "pass" : "KNOWN FAIL"])),
  wrong_inputs: wrongInputs, traps: traps.facts,
  drawn_traps: {
    overflow_default_leaves_box: clouds["spill"]!.outside > 0, fitted_cloud_is_clean: clean(clouds["fitted"]!), crowded_cloud_is_clean: clean(clouds["crowded"]!),
    words_overlap_while_moving_between_clouds: sceneVerdicts.some(({ verdict }) => verdict.solidShared > 0),
  },
  scene_frames: capture.frames,
};
const measured = {
  chromium, node: process.version, traps: traps.measured,
  ink: drawn.map(({ backend, angle, seed, verdict, svg }) => ({ backend, angle, seed, ink: verdict.ink, shared: verdict.shared, solidShared: verdict.solidShared, outside: verdict.outside, svgInk: svg?.ink, svgShared: svg?.shared })),
  same_places_as_browser_of_65: Object.fromEntries(["napi", "skia"].flatMap((backend) => ["level", "turned"].map((angle) => [`${backend}-${angle}`, samePlaces(seedOne(backend, angle), seedOne("browser", angle))]))),
  scaled, padded, default_padding: defaultPadding, wrong, late_words_in_same_place: samePlaces(late.before.placed, late.after.placed), clouds,
  moving: sceneVerdicts, capture: { frames: capture.frames, wall_ms: capture.wall_ms },
};
writeFileSync(output("facts.json"), `${JSON.stringify(facts, null, 2)}\n`);
writeFileSync(output("measured.json"), `${JSON.stringify(measured, null, 2)}\n`);
for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? "pass" : "KNOWN FAIL"} ${name}`);
