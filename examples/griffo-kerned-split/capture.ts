// Measures how far each letter moves when a title is split, then captures a seeked letter-by-letter reveal.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, openScenePage } from "@vcr/capture";
const here = dirname(fileURLToPath(import.meta.url));
const scene = { sceneFile: join(here, "scene.html"), width: 1280, height: 720 };
const open = await openScenePage(scene);
const probe = await open.page.evaluate(() => (window as any).__probe);
const chromium = open.page.context().browser()!.version();
await open.close();
const worst = (positions: number[]) => Math.max(...positions.map((left, index) => Math.abs(left - probe.reference[index])));
const measured = { chromium, naive_worst_px: worst(probe.naiveLeft), griffo_worst_px: worst(probe.splitLeft), ...probe };
const report = await captureFrames({ ...scene, fps: 15, outputDirectory: join(here, "output/frames"), verifyDeterminism: true });
const result = {
  version: JSON.parse(readFileSync(join(here, "node_modules/griffo/package.json"), "utf8")).version, letters: probe.chars,
  naive_split_moves_a_letter_over_5_px: measured.naive_worst_px > 5,
  griffo_keeps_every_letter_within_1_px: measured.griffo_worst_px <= 1,
  frames: report.frames, shuffled_matches_sequential: report.shuffled_matches_sequential, frames_change: new Set(report.hashes).size > 10,
};
writeFileSync(join(here, "output/measured.json"), JSON.stringify(measured, null, 2));
writeFileSync(join(here, "output/result.json"), `${JSON.stringify(result, null, 2)}\n`);
if (Object.values(result).includes(false)) { console.error(JSON.stringify({ result, measured }, null, 1)); process.exit(1); }
