import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, captureSceneFrame, openScenePage, type OpenScenePage } from "@vcr/capture";
import sharp from "sharp";
import { DURATION, TILES } from "./tiles.js";

type Pair = [count: number, worst: number];
interface Row {
  id: string; emptyAtZero: boolean; hasSeek: boolean; notFinite: number; again: Pair[]; drawnBefore: Pair[]; reset: Pair; besideAnother: Pair[];
  texturesKept: number; statedDuration: number | null; finishedAt: number | null; visibleAtEnd: number; visible: number[]; opaque: boolean;
  oneUpdate: Pair[]; tenthSteps: Pair[]; seek: Pair[] | null; drawnTwice: Pair[]; onTheGrid: Pair; unseeded: Pair; wrongOverGrey: number; glError: number; ms: number;
}
type Lab = typeof import("./lab-types.js").lab;

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, "output");
const [WIDTH, HEIGHT, FPS] = [720, 270, 5];
const sweepAll = process.argv.includes("--sweep");
// Each of these shows one of the behaviours the full sweep looks for; smoke-column shows none.
const SAMPLE = ["electric-magic-arrow-strike", "celestial-arrow-rain", "fireball", "impact-frame-2", "smoke-column"];
const errors: string[] = [];

const openScene = (): Promise<OpenScenePage> => openScenePage({ sceneFile: join(here, "scene.html"), width: WIDTH, height: HEIGHT });
const hash = (png: Buffer): string => createHash("sha256").update(png).digest("hex");

/** Opens a blank page of the lab with its own WebGL stage. */
async function openLab(): Promise<OpenScenePage> {
  const lab = await openScenePage({ sceneFile: join(here, "lab.html"), width: 320, height: 180 });
  lab.page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  lab.page.on("pageerror", (error) => errors.push(error.message));
  return lab;
}

async function examineAll(ids: string[], pages: number): Promise<Row[]> {
  const rows: Row[] = [];
  const queue = [...ids];
  await Promise.all(Array.from({ length: pages }, async () => {
    const { page, close } = await openLab();
    try {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        const row = await page.evaluate((name) => { const { lab, stage } = window as unknown as Lab; return lab.examine(stage, name); }, id);
        rows.push(row as Row);
        process.stderr.write(`${row.id} ${row.ms} ms\n`);
      }
    } finally { await close(); }
  }));
  return rows.sort((a, b) => a.id.localeCompare(b.id));
}

/** The sweep as lists of effect names: what is written to expected/. */
function lists(rows: Row[]): Record<string, string[]> {
  const pick = (test: (row: Row) => boolean): string[] => rows.filter(test).map(({ id }) => id);
  const any = (pairs: Pair[] | null): boolean => (pairs ?? []).some(([count]) => count > 0);
  return {
    not_finite_or_gl_error: pick((row) => row.notFinite > 0 || row.glError !== 0),
    never_visible_in_this_view: pick((row) => row.visible.every((count) => count === 0)),
    new_instance_differs: pick((row) => any(row.again)),
    unseeded_differs: pick((row) => row.unseeded[0] > 0),
    seek_differs_from_stepping: pick((row) => any(row.seek)),
    earlier_draws_change_the_frame: pick((row) => any(row.drawnBefore)),
    reset_and_replay_differs: pick((row) => row.reset[0] > 0),
    second_draw_differs: pick((row) => any(row.drawnTwice)),
    changed_by_another_live_instance: pick((row) => any(row.besideAnother)),
    one_long_update_differs: pick((row) => any(row.oneUpdate)),
    tenth_second_steps_differ: pick((row) => any(row.tenthSteps)),
    rounding_changes_the_frame_at_2s: pick((row) => row.onTheGrid[0] > 0 && !any(row.oneUpdate)),
    always_opaque: pick((row) => row.opaque),
    wrong_when_laid_over_grey: pick((row) => !row.opaque && row.wrongOverGrey > 144),
    visible_at_zero: pick((row) => !row.emptyAtZero),
    runs_until_stopped: pick((row) => row.finishedAt === null),
    finishes_away_from_stated_duration: pick((row) => row.finishedAt !== null && row.statedDuration !== null && Math.abs(row.finishedAt - row.statedDuration) > 0.051),
    visible_after_finished: pick((row) => row.finishedAt !== null && row.visibleAtEnd > 0),
    keeps_textures_after_dispose: pick((row) => row.texturesKept >= 1),
  };
}

async function main(): Promise<void> {
  mkdirSync(join(output, "frames"), { recursive: true });
  const report = await captureFrames({ sceneFile: join(here, "scene.html"), width: WIDTH, height: HEIGHT, fps: FPS, outputDirectory: join(output, "frames"), verifyDeterminism: true });

  // Each frame alone in a browser that has drawn nothing else.
  const freshPages: boolean[] = [];
  for (const frame of [2, 6, 10]) {
    const scene = await openScene();
    freshPages.push(hash(await captureSceneFrame(scene, frame, FPS)) === report.hashes[frame]);
    await scene.close();
  }

  // The two mistakes, each of which has to break the comparison above.
  const wrong = await openScene();
  const setMode = (mode: string): Promise<void> => wrong.page.evaluate((next) => (window as unknown as { __scene: { setMode(mode: string): void } }).__scene.setMode(next), mode);
  await setMode("unseeded");
  const unseeded = hash(await captureSceneFrame(wrong, 6, FPS)) === report.hashes[6];
  await setMode("reused");
  for (const frame of [2, 6]) await captureSceneFrame(wrong, frame, FPS);
  const reused = await captureSceneFrame(wrong, 10, FPS);
  writeFileSync(join(output, "reused-0010.png"), reused);
  const chromium = wrong.page.context().browser()?.version() ?? "unknown";
  await wrong.close();

  const { effects } = JSON.parse(readFileSync(join(output, "src/catalog.json"), "utf8")) as { effects: { id: string }[] };
  // impact-frame is a post-processing pass with no group to place in a scene.
  const placeable = effects.map(({ id }) => id).filter((id) => id !== "impact-frame");
  const rows = await examineAll(sweepAll ? placeable : SAMPLE, sweepAll ? 2 : 1);

  const { page, close } = await openLab();
  const sizeSixDiffersFromTwo = await page.evaluate(() => { const { lab, stage } = window as unknown as Lab; return lab.outOfRange(stage, "smoke-column"); });
  const seedRepeats = await page.evaluate(() => { const { lab, stage } = window as unknown as Lab; return ["billowing-airburst", "electric-magic-arrow-strike"].map((id) => lab.replaysItsSeed(stage, id)); });
  const three = await page.evaluate(() => (window as unknown as Lab).lab.threeRevision);
  await close();

  const { version } = JSON.parse(readFileSync(join(output, "src/package.json"), "utf8")) as { version: string };
  writeFileSync(join(output, "measured.json"), JSON.stringify({ library: version, three, chromium, capture_fps: report.frames_per_second, rows, errors }, null, 1));

  const facts = {
    effects_in_catalogue: effects.length,
    tiles: TILES.length,
    frames: report.frames,
    frames_expected: DURATION * FPS,
    distinct_frames: new Set(report.hashes).size,
    shuffled_matches_sequential: report.shuffled_matches_sequential,
    fresh_browser_matches: freshPages,
    wrong_input_unseeded_still_matches: unseeded,
    wrong_input_reused_instance_still_matches: hash(reused) === report.hashes[10],
    variation_seed_repeats: seedRepeats,
    size_6_draws_size_2: sizeSixDiffersFromTwo[0] === 0,
    console_errors: errors.length,
  };
  writeFileSync(join(output, "result.json"), `${JSON.stringify(facts, null, 2)}\n`);
  writeFileSync(join(output, "sweep.json"), `${JSON.stringify(lists(rows), null, 1)}\n`);
  // The recorded lists cut down to the effects this run looked at, for the diff in run.sh.
  if (!process.argv.includes("--record")) {
    const recorded = JSON.parse(readFileSync(join(here, "expected/sweep.json"), "utf8")) as Record<string, string[]>;
    const looked = new Set(rows.map(({ id }) => id));
    writeFileSync(join(output, "sweep-expected.json"), `${JSON.stringify(Object.fromEntries(Object.entries(recorded).map(([name, ids]) => [name, ids.filter((id) => looked.has(id))])), null, 1)}\n`);
  }
  await contactSheet();
}

/** Three frames of the scene, then the last of them again from a reused instance. */
async function contactSheet(): Promise<void> {
  const files = [2, 6, 10].map((frame) => join(output, `frames/frame-${String(frame).padStart(4, "0")}.png`));
  files.push(join(output, "reused-0010.png"));
  await sharp({ create: { width: WIDTH, height: (HEIGHT + 8) * files.length, channels: 3, background: "#ff00ff" } })
    .composite(files.map((input, index) => ({ input, left: 0, top: index * (HEIGHT + 8) })))
    .png().toFile(join(output, "contact.png"));
}

await main();
