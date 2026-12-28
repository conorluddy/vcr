// Shapes the fixture strings with harfbuzzjs in Node and writes glyph runs plus drawable outlines.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as hb from "harfbuzzjs";

const here = dirname(fileURLToPath(import.meta.url));
const wawoff2 = createRequire(import.meta.url)("wawoff2") as { decompress(data: Uint8Array): Promise<Uint8Array> };

export interface Glyph { id: number; cluster: number; x: number; y: number; advance: number }
export interface Run { width: number; glyphs: Glyph[]; path: string }
export type FontKey = "arabic" | "devanagari" | "latin";

const FONT_FILES: Record<FontKey, string> = {
  arabic: "@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff2",
  devanagari: "@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2",
  latin: "@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff2",
};
const CASES: { id: string; font: FontKey; rtl: boolean; text: string }[] = [
  { id: "arabic-marks", font: "arabic", rtl: true, text: "السَّلَامُ عَلَيْكُمْ" },
  { id: "arabic-plain", font: "arabic", rtl: true, text: "مرحبا بالعالم" },
  { id: "devanagari", font: "devanagari", rtl: false, text: "क्षत्रिय विद्यार्थी कर्म" },
  { id: "latin", font: "latin", rtl: false, text: "AVATAR office" },
];

/** Outlines are y-up font units, so each glyph is moved to its place and the caller flips y once. */
function toRun(font: hb.Font, placed: Glyph[], width: number): Run {
  const path = placed.map((g) => font.glyphToJson(g.id).map((c) => c.type + c.values.map((v, i) => v + (i % 2 ? g.y : g.x)).join(" ")).join("")).join("");
  return { width, glyphs: placed, path };
}

function shape(font: hb.Font, text: string, direction?: hb.Direction): Run {
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  if (direction !== undefined) buffer.setDirection(direction);
  hb.shape(font, buffer);
  const positions = buffer.getGlyphPositions();
  let pen = 0;
  const glyphs = buffer.getGlyphInfos().map((info, i) => {
    const p = positions[i]!;
    const glyph = { id: info.codepoint, cluster: info.cluster, x: pen + p.xOffset, y: p.yOffset, advance: p.xAdvance };
    pen += p.xAdvance;
    return glyph;
  });
  return toRun(font, glyphs, pen);
}

/** Control: one glyph per character at its own advance, no shaping. */
function naive(font: hb.Font, text: string, rtl: boolean): Run {
  const characters = [...text];
  if (rtl) characters.reverse();
  let pen = 0;
  const glyphs = characters.map((character, cluster) => {
    const id = font.nominalGlyph(character.codePointAt(0)!) ?? 0;
    const glyph = { id, cluster, x: pen, y: 0, advance: font.glyphHAdvance(id) };
    pen += glyph.advance;
    return glyph;
  });
  return toRun(font, glyphs, pen);
}

/** Control: correct glyphs and advances, but mark offsets ignored. */
function withoutOffsets(font: hb.Font, run: Run): Run {
  let pen = 0;
  const glyphs = run.glyphs.map((g) => { const glyph = { ...g, x: pen, y: 0 }; pen += g.advance; return glyph; });
  return toRun(font, glyphs, pen);
}

/** Runs already in visual order, left to right: the part harfbuzzjs leaves to the caller. */
function joinRuns(font: hb.Font, runs: Run[]): Run {
  let pen = 0;
  const glyphs = runs.flatMap((run) => { const moved = run.glyphs.map((g) => ({ ...g, x: g.x + pen })); pen += run.width; return moved; });
  return toRun(font, glyphs, pen);
}

const fonts = {} as Record<FontKey, hb.Font>;
const raw = {} as Record<FontKey, Uint8Array>;
for (const key of Object.keys(FONT_FILES) as FontKey[]) {
  raw[key] = readFileSync(join(here, "node_modules", FONT_FILES[key]));
  fonts[key] = new hb.Font(new hb.Face(new hb.Blob(await wawoff2.decompress(raw[key]))));
}

const cases = CASES.map((item) => {
  const font = fonts[item.font];
  const shaped = shape(font, item.text);
  const first = JSON.stringify(shaped);
  const repeats_identical = Array.from({ length: 50 }, () => JSON.stringify(shape(font, item.text)) === first).every(Boolean);
  return { ...item, characters: [...item.text].length, upem: font.face.upem, repeats_identical, shaped, naive: naive(font, item.text, item.rtl), no_offsets: withoutOffsets(font, shaped) };
});

const word = "سنة", number = "١٢٣";
const output = {
  version: (JSON.parse(readFileSync(join(here, "node_modules/harfbuzzjs/package.json"), "utf8")) as { version: string }).version,
  harfbuzz: hb.versionString(),
  font_files: FONT_FILES,
  cases,
  bidi: {
    text: `${word} ${number}`,
    one_buffer: shape(fonts.arabic, `${word} ${number}`),
    // Right-to-left paragraph: the number sits leftmost and reads left to right. The guess for Arabic digits is right-to-left.
    caller_split: joinRuns(fonts.arabic, [shape(fonts.arabic, number, hb.Direction.LTR), shape(fonts.arabic, `${word} `)]),
  },
  fallback_ids: shape(fonts.arabic, "VCR").glyphs.map((g) => g.id),
  newline: (() => { const run = shape(fonts.latin, "one\ntwo"); return { glyphs: run.glyphs.length, any_vertical_move: run.glyphs.some((g) => g.y !== 0) }; })(),
  raw_woff2_characters: new hb.Face(new hb.Blob(raw.arabic)).collectUnicodes().length,
};
writeFileSync(process.argv[2]!, JSON.stringify(output));
export type Shaped = typeof output;
