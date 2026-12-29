// Check 10, second half: the slide as captured pixels, and the contact sheet.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { captureFrames, openScenePage } from "@vcr/capture";
import sharp from "sharp";
import { here, out } from "./cli.js";

type Size = { text: string; px: number; fill: string };
type SceneWindow = { __sizes: (cropped: boolean) => Size[] };
const { splits } = JSON.parse(readFileSync(out("frames.json"), "utf8")) as { splits: number[] };
const scene = { sceneFile: join(here, "scene.html"), width: 1920, height: 1080 };
const report = await captureFrames({ ...scene, fps: 24, outputDirectory: out("frames"), verifyDeterminism: true });
const files = readdirSync(out("frames")).filter((file) => file.endsWith(".png")).sort().map((file) => out(`frames/${file}`));

// Row at plan y = 1800 mm: between x = 1000 and 6800 mm only the partition's two faces are dark.
const perMm = 1080 / 9000, column = (mm: number): number => (mm + 3500) * perMm;
const offsets: number[] = [];
for (const [i, file] of files.entries()) {
  const row = await sharp(file).extract({ left: 0, top: Math.round((1800 + 1000) * perMm), width: 1920, height: 1 }).flatten({ background: "#fff" }).greyscale().raw().toBuffer();
  const dark = [...row.keys()].filter((x) => x > column(1000) && x < column(6800) && row[x]! < 128);
  offsets.push((dark[0]! + dark.at(-1)! + 1) / 2 - column(splits[i]!));
}

const { page, close } = await openScenePage(scene);
const chromium = page.context().browser()!.version();
const sizes = (cropped: boolean): Promise<Size[]> => page.evaluate((flag) => (window as unknown as SceneWindow).__sizes(flag), cropped);
const bare = await sizes(false);
await page.screenshot({ path: out("bare-page.png") });
const cropped = await sizes(true);
await close();
const luminance = (hex: string): number => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string): number => Math.round(((Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)) * 100) / 100;
const smallest = (list: Size[]): Record<string, number> => {
  const of = (test: RegExp): number => Math.min(...list.filter((item) => test.test(item.text)).map((item) => item.px));
  return { room_name: of(/^(Living|Bedroom|Bath)$/), area: of(/m²$/), dimension: of(/^\d{3,}$/) };
};
const worst = Math.max(...offsets.map(Math.abs));
const facts = {
  frames: files.length,
  shuffled_matches_sequential: report.shuffled_matches_sequential,
  partition_within_1_px_in_every_frame: worst <= 1,
  label_px_bare_a3_page: smallest(bare),
  label_px_cropped: smallest(cropped),
  area_label_contrast: contrast(cropped.find((item) => /m²$/.test(item.text))!.fill, "#fbfaf7"),
};
writeFileSync(out("browser.json"), `${JSON.stringify(facts, null, 2)}\n`);
writeFileSync(out("measured.json"), `${JSON.stringify({ chromium, worst_px: worst, distinct_frames: new Set(report.hashes).size, offsets }, null, 2)}\n`);

// Contact sheet: four frames of the slide, the CLI's own PNG, the bare page, and two faulty plans that exit 0.
const cells = [files[0]!, files[20]!, files[24]!, files[47]!, out("a.png"), out("bare-page.png"), out("look-window.png"), out("look-door.png")];
const tiles = await Promise.all(cells.map((file) => sharp(file).flatten({ background: "#fff" }).resize(952, 536, { fit: "contain", background: "#fff" }).png().toBuffer()));
await sharp({ create: { width: 1920, height: 540 * 4 + 4, channels: 3, background: "#c33" } }).composite(tiles.map((input, i) => ({ input, left: 4 + (i % 2) * 956, top: 4 + Math.floor(i / 2) * 540 }))).png().toFile(out("contact.png"));
console.log(JSON.stringify({ ...facts, chromium, worst }, null, 1));
