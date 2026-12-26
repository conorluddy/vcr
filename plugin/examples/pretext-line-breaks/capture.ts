// Compares Pretext's line breaks with the browser's own, then captures a box that reflows as it narrows.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, openScenePage } from "@vcr/capture";
const here = dirname(fileURLToPath(import.meta.url));
const scene = { sceneFile: join(here, "scene.html"), width: 1280, height: 720 };
const open = await openScenePage(scene);
const facts = await open.page.evaluate(() => { const p = (window as any).__probe; return { rows: p.widths.map((width: number) => ({ width, ...p.compare(width) })), around: p.aroundBlock(), text: p.text }; });
const chromium = open.page.context().browser()!.version();
await open.close();
const report = await captureFrames({ ...scene, fps: 15, outputDirectory: join(here, "output/frames"), verifyDeterminism: true });
const result = {
  version: JSON.parse(readFileSync(join(here, "node_modules/@chenglou/pretext/package.json"), "utf8")).version,
  widths: facts.rows.map((row: any) => ({ width: row.width, lines: row.pretext.length, same_breaks_as_dom: JSON.stringify(row.pretext) === JSON.stringify(row.dom), fits: row.widest <= row.width })),
  around_block: { lines: facts.around.length, every_line_fits_its_own_width: facts.around.every((line: any) => line.width <= line.limit), text_kept: facts.around.map((line: any) => line.text).join(" ") === facts.text },
  frames: report.frames, shuffled_matches_sequential: report.shuffled_matches_sequential, frames_change: new Set(report.hashes).size > 10,
};
writeFileSync(join(here, "output/measured.json"), JSON.stringify({ chromium, ...facts }, null, 2));
writeFileSync(join(here, "output/result.json"), `${JSON.stringify(result, null, 2)}\n`);
const passed = result.widths.every((row: any) => row.same_breaks_as_dom && row.fits) && result.around_block.every_line_fits_its_own_width && result.around_block.text_kept && result.shuffled_matches_sequential && result.frames_change;
if (!passed) { console.error(JSON.stringify(result, null, 1)); process.exit(1); }
