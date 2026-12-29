// One frame per case, drawn in order and again shuffled.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
import { captureFrames, openScenePage } from "@vcr/capture";

const here = dirname(fileURLToPath(import.meta.url));
const options = { sceneFile: join(here, "scene.html"), width: 480, height: 160 };
const report = await captureFrames({ ...options, fps: 1, outputDirectory: join(here, "output/frames"), verifyDeterminism: true });
const scene = await openScenePage(options);
const chromium = scene.page.context().browser()?.version();
const pixi = await scene.page.evaluate(() => (window as unknown as { PIXI: { VERSION: string } }).PIXI.VERSION);
await scene.close();
writeFileSync(join(here, "output/capture.json"), `${JSON.stringify({ frames: report.frames, shuffled_matches_sequential: report.shuffled_matches_sequential, chromium, pixi }, null, 2)}\n`);
