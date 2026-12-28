// Reveals the finished SVG step by step and compares it with redrawing each step, then measures label ink against the canvas.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureFrames, openScenePage, settleFrame } from "@vcr/capture";

type Spot = { x: number; y: number; width: number };
type Overflow = { left: number; top: number; right: number; bottom: number };
type SceneWindow = { __show: (path: string, asImage: boolean) => Promise<Spot | null>; __overflow: (path: string) => Promise<Overflow> };

const here = dirname(fileURLToPath(import.meta.url));
const scene = { sceneFile: join(here, "scene.html"), width: 1280, height: 720 };
const report = await captureFrames({ ...scene, fps: 4, outputDirectory: join(here, "output/frames"), verifyDeterminism: true });

const { page, close } = await openScenePage(scene);
const chromium = page.context().browser()!.version();
const show = async (path: string, shot?: string, asImage = false): Promise<{ spot: Spot | null; hash: string }> => {
  const spot = await page.evaluate(([file, image]) => (window as unknown as SceneWindow).__show(file, image), [path, asImage] as const);
  await settleFrame(page);
  const png = await page.screenshot({ type: "png", ...(shot ? { path: join(here, "output", shot) } : {}) });
  return { spot, hash: createHash("sha256").update(png).digest("hex") };
};
const overflow = (path: string): Promise<Overflow> => page.evaluate((file) => (window as unknown as SceneWindow).__overflow(file), path);
const largest = (o: Overflow): number => Math.max(...Object.values(o));

const own: Spot[] = [], final: Spot[] = [], finalHashes: string[] = [];
for (let step = 0; step < report.frames; step++) {
  const file = `${String(step).padStart(2, "0")}.svg`;
  own.push((await show(`output/own-canvas/${file}`, `own-${file.replace("svg", "png")}`)).spot!);
  const reused = await show(`output/final-canvas/${file}`);
  final.push(reused.spot!);
  finalHashes.push(reused.hash);
}
const inline = await show("output/circuit.svg");
const image = await show("output/circuit.svg", "standalone.png", true);
const withoutFace = await show("output/circuit-no-font-face.svg", "no-font-face.png", true);
const defaultFont = await show("output/circuit-default-font.svg", "default-font.png", true);
const spread = (spots: Spot[]): number => Math.max(...spots.map((spot) => Math.hypot(spot.x - spots[0]!.x, spot.y - spots[0]!.y)));

const probes = JSON.parse(readFileSync(join(here, "output/probes.json"), "utf8")) as string[];
const measured = { chromium, own, final, circuit: await overflow("output/circuit.svg"), circuit_default_font: await overflow("output/circuit-default-font.svg"), circuit_no_font_face: await overflow("output/circuit-no-font-face.svg"), default_font_looks_like: { inter: defaultFont.hash === image.hash, browser_fallback: defaultFont.hash === withoutFace.hash }, probes: {} as Record<string, { inter: Overflow; default_font: Overflow }> };
for (const [i, text] of probes.entries()) {
  const file = `output/probes/${String(i).padStart(2, "0")}`;
  measured.probes[text] = { inter: await overflow(`${file}-inter.svg`), default_font: await overflow(`${file}-default.svg`) };
}
await close();

const result = {
  frames: report.frames,
  distinct_frames: new Set(report.hashes).size,
  shuffled_matches_sequential: report.shuffled_matches_sequential,
  source_moves_over_100_px_when_each_step_is_refitted: spread(own) > 100,
  source_moves_px_with_final_viewbox: spread(final),
  redrawn_steps_equal_revealed_steps: finalHashes.every((hash, i) => hash === report.hashes[i]),
  standalone_image_equals_inline: inline.hash === image.hash,
  embedded_font_changes_the_image: image.hash !== withoutFace.hash,
  circuit_labels_inside_canvas: largest(measured.circuit) === 0,
  probe_labels_past_the_canvas_by_over_2_units: probes.filter((text) => largest(measured.probes[text]!.inter) > 2),
};
writeFileSync(join(here, "output/measured.json"), `${JSON.stringify(measured, null, 2)}\n`);
writeFileSync(join(here, "output/browser.json"), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ chromium, own_canvas_worst_px: spread(own), circuit: measured.circuit, no_face: measured.circuit_no_font_face, sans: measured.default_font_looks_like, probes: measured.probes }));
if (Object.values(result).includes(false) || result.source_moves_px_with_final_viewbox !== 0 || result.distinct_frames !== result.frames) {
  console.error(JSON.stringify(result, null, 1));
  process.exit(1);
}
