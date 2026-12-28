// Checks the harfbuzzjs runs against fontkit (its own shaper) and Chromium (its own loader and rasteriser).
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openScenePage } from "@vcr/capture";
import type { Run, Shaped } from "./shape.js";

interface FontkitFont { layout(text: string): { glyphs: { id: number }[]; positions: { xAdvance: number; xOffset: number; yOffset: number }[] } }
interface Probe { width(font: string, text: string, rtl: boolean): number; mismatch(font: string, text: string, rtl: boolean, path: string): number }
type ProbeWindow = Window & { __probe: Probe; __sheet(rows: unknown): void };

const here = dirname(fileURLToPath(import.meta.url));
const fontkit = createRequire(import.meta.url)("fontkit") as { create(data: Uint8Array): FontkitFont };
const shaped = JSON.parse(readFileSync(join(here, "output/shaped.json"), "utf8")) as Shaped;
const WIDTH_LIMIT_PX = 0.5, PIXEL_LIMIT = 0.01;

const placement = (glyphs: { id: number; x: number; y: number }[]): string => glyphs.map((g) => `${g.id}@${g.x},${g.y}`).sort().join(" ");
function fontkitRun(file: string, text: string): { width: number; placed: string } {
  const run = fontkit.create(readFileSync(join(here, "node_modules", file))).layout(text);
  let pen = 0;
  const glyphs = run.glyphs.map((g, i) => { const p = run.positions[i]!; const glyph = { id: g.id, x: pen + p.xOffset, y: p.yOffset }; pen += p.xAdvance; return glyph; });
  return { width: pen, placed: placement(glyphs) };
}

const open = await openScenePage({ sceneFile: join(here, "scene.html"), width: 1800, height: 900 });
const chromium = open.page.context().browser()!.version();
const inBrowser = (font: string, text: string, rtl: boolean, path: string) =>
  open.page.evaluate(([f, t, r, p]) => { const probe = (window as unknown as ProbeWindow).__probe; return { width: probe.width(f, t, r), mismatch: probe.mismatch(f, t, r, p) }; }, [font, text, rtl, path] as const);

const measured: Record<string, unknown> = {};
const rows = [];
for (const item of shaped.cases) {
  const reference = fontkitRun(shaped.font_files[item.font], item.text);
  const judge = async (run: Run, label: string) => {
    const browser = await inBrowser(item.font, item.text, item.rtl, run.path);
    measured[`${item.id}/${label}`] = { width: run.width, fontkit_width: reference.width, chromium_width: browser.width, pixel_mismatch: browser.mismatch };
    return {
      equals_fontkit: placement(run.glyphs) === reference.placed && run.width === reference.width,
      width_equals_chromium: Math.abs((run.width / item.upem) * 1000 - browser.width) <= WIDTH_LIMIT_PX,
      pixels_equal_chromium: browser.mismatch <= PIXEL_LIMIT,
    };
  };
  rows.push({ id: item.id, characters: item.characters, glyph_ids: item.shaped.glyphs.map((g) => g.id).join(" "), width_units: item.shaped.width, unshaped_width_units: item.naive.width, repeats_identical: item.repeats_identical, shaped: await judge(item.shaped, "shaped"), control_unshaped: await judge(item.naive, "unshaped"), control_no_offsets: await judge(item.no_offsets, "no_offsets") });
}
const bidi = { one: await inBrowser("arabic", shaped.bidi.text, true, shaped.bidi.one_buffer.path), split: await inBrowser("arabic", shaped.bidi.text, true, shaped.bidi.caller_split.path) };
measured["bidi"] = { ...bidi, one_width: shaped.bidi.one_buffer.width, split_width: shaped.bidi.caller_split.width };

await open.page.evaluate((data) => (window as unknown as ProbeWindow).__sheet(data), [
  ...shaped.cases.map((c) => ({ font: c.font, rtl: c.rtl, text: c.text, paths: [c.shaped.path, c.naive.path] })),
  { font: "arabic", rtl: true, text: shaped.bidi.text, paths: [shaped.bidi.caller_split.path, shaped.bidi.one_buffer.path] },
]);
await open.page.screenshot({ path: join(here, "output/sheet.png") });
await open.close();

const result = {
  harfbuzzjs: shaped.version, harfbuzz: shaped.harfbuzz, cases: rows,
  caller_must_do: {
    bidi_one_buffer_matches_chromium: bidi.one.mismatch <= PIXEL_LIMIT,
    bidi_one_buffer_width_matches: Math.abs(shaped.bidi.one_buffer.width - bidi.one.width) <= WIDTH_LIMIT_PX,
    bidi_caller_split_matches_chromium: bidi.split.mismatch <= PIXEL_LIMIT,
    missing_letters_glyph_ids: shaped.fallback_ids, newline: shaped.newline, raw_woff2_characters: shaped.raw_woff2_characters,
  },
};
writeFileSync(join(here, "output/measured.json"), JSON.stringify({ chromium, node: process.version, ...measured }, null, 2));
writeFileSync(join(here, "output/result.json"), `${JSON.stringify(result, null, 2)}\n`);

const failures: string[] = [];
const need = (ok: boolean, what: string): void => { if (!ok) failures.push(what); };
for (const row of rows) {
  need(Object.values(row.shaped).every(Boolean) && row.repeats_identical, `${row.id}: shaped run`);
  need(!Object.values(row.control_unshaped).some(Boolean), `${row.id}: unshaped control should fail every check`);
}
const marks = rows.find((row) => row.id === "arabic-marks")!.control_no_offsets;
need(marks.width_equals_chromium && !marks.pixels_equal_chromium, "dropped offsets should keep the width and fail on pixels");
const left = result.caller_must_do;
need(!left.bidi_one_buffer_matches_chromium && left.bidi_caller_split_matches_chromium, "bidi");
need(left.missing_letters_glyph_ids.every((id) => id === 0) && left.newline.glyphs === 7 && !left.newline.any_vertical_move && left.raw_woff2_characters === 0, "fallback, newline or raw WOFF2");
if (failures.length > 0) { console.error(failures.join("\n"), JSON.stringify({ result, measured }, null, 1)); process.exit(1); }
