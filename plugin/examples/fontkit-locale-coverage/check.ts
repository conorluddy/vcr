// Compares fontkit with fontTools (oracle.json), HarfBuzz and FreeType (freetype.png).
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";
import type { Font, Glyph } from "fontkit";
import * as hb from "harfbuzzjs";
import sharp, { type OverlayOptions } from "sharp";
import { missingGraphemes, openFont } from "./coverage.js";

type Family = "inter" | "arabic" | "devanagari" | "japanese";
type Axes = Record<string, number>;
interface FileFacts { cmap: [number, number][]; variants: [number, number, number][]; units: number; ascent: number; descent: number; advances: number[]; outlines: string[] }
interface Oracle { fonttools: string; pillow: string; files: Record<string, FileFacts>; unions: Record<Family, number[]>; instances: Record<string, { advances: number[]; outlines: string[]; composite: boolean[] }> }
interface Plan {
  families: Record<Family, { dir: string; main: string }>;
  variable: { file: string; instances: Record<string, Axes>; wrong: Axes };
  strings: { id: string; locale: string; text: string }[];
  sheet: { family: Family; characters: string[] }[];
}

const here = dirname(fileURLToPath(import.meta.url));
const at = (...parts: string[]): string => join(here, ...parts);
const wawoff2 = createRequire(import.meta.url)("wawoff2") as { decompress(data: Uint8Array): Promise<Uint8Array> };
const plan = JSON.parse(readFileSync(at("plan.json"), "utf8")) as Plan;
const oracle = JSON.parse(readFileSync(at("output/oracle.json"), "utf8")) as Oracle;
const FAMILIES = Object.keys(plan.families) as Family[];
const FILE_TOLERANCE = 0.01, INSTANCE_TOLERANCE = 1, PIXEL_LIMIT = 0.02;
const failures: string[] = [];
const need = (ok: boolean, what: string): void => { if (!ok) failures.push(what); };

// --- Outlines: closed contours of line and curve points, independent of the starting point.
interface Contour { shape: string; points: number[] }
function contours(commands: { type: string; args: number[] }[]): Contour[] {
  const found: Contour[] = [];
  let start = [0, 0], pen = [0, 0], shape = "", points: number[] = [];
  const flush = (): void => {
    if (shape === "" && points.length === 0) return;
    if (pen[0] !== start[0] || pen[1] !== start[1]) { shape += "L"; points.push(...start); }
    found.push({ shape, points });
    shape = ""; points = [];
  };
  for (const { type, args } of commands) {
    if (type === "M") { flush(); start = args; pen = args; continue; }
    if (type === "Z") { flush(); pen = start; continue; }
    const end = args.slice(-2);
    if (type === "L" && end[0] === pen[0] && end[1] === pen[1]) continue;
    shape += type; points.push(...args); pen = end;
  }
  flush();
  return found;
}
const LETTERS: Record<string, string> = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" };
const drawn = (glyph: Glyph): Contour[] => contours(glyph.path.commands.map((c) => ({ type: LETTERS[c.command]!, args: [...c.args] })));
function parse(svg: string): Contour[] {
  const commands: { type: string; args: number[] }[] = [];
  let pen = [0, 0];
  for (const [, type, rest] of svg.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
    const args = (rest!.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
    if (type === "H") args.push(pen[1]!);
    if (type === "V") args.unshift(pen[0]!);
    if (args.length > 0) pen = args.slice(-2);
    // The pen leaves out a line command straight after a move: "M0 0 5 5" is a move and a line.
    commands.push({ type: type === "H" || type === "V" ? "L" : type!, args: type === "M" ? args.slice(0, 2) : args });
    for (let i = 2; type === "M" && i < args.length; i += 2) commands.push({ type: "L", args: args.slice(i, i + 2) });
  }
  return contours(commands);
}
/** Largest coordinate difference, trying each starting point; infinite when the contours have different segments. */
function difference(a: Contour[], b: Contour[]): number {
  if (a.length !== b.length) return Infinity;
  let worst = 0;
  a.forEach((contour, index) => {
    const other = b[index]!;
    let best = Infinity, offset = 0;
    for (let turn = 0; turn < Math.max(1, contour.shape.length) && best > 0; turn++) {
      if (contour.shape.slice(turn) + contour.shape.slice(0, turn) === other.shape && contour.points.length === other.points.length) {
        const n = contour.points.length;
        let max = 0;
        for (let i = 0; i < n && max < best; i++) max = Math.max(max, Math.abs(contour.points[(i + offset) % n]! - other.points[i]!));
        best = Math.min(best, max);
      }
      offset += contour.shape[turn] === "Q" ? 4 : contour.shape[turn] === "C" ? 6 : 2;
    }
    worst = Math.max(worst, best);
  });
  return worst;
}
const outlineDifferences = (font: Font, expected: string[]): number[] => expected.map((svg, id) => difference(drawn(font.getGlyph(id)), parse(svg)));
const max = (values: number[]): number => values.reduce((a, b) => Math.max(a, b), 0);

// --- 1. Files
const cmapOf = (font: Font): string => {
  const pairs: [number, number][] = [];
  for (let code = 0; code <= 0x10ffff; code++) if (font.hasGlyphForCodePoint(code)) pairs.push([code, font.glyphForCodePoint(code).id]);
  return JSON.stringify(pairs);
};
const measured: Record<string, unknown> = {};
const files = Object.entries(oracle.files).map(([path, facts]) => {
  const font = openFont(path.startsWith("/") ? path : at(path));
  const differences = outlineDifferences(font, facts.outlines);
  const row = {
    file: basename(path), format: font.type, characters: facts.cmap.length, variant_pairs: facts.variants.length, glyphs: facts.advances.length,
    cmap_equal: cmapOf(font) === JSON.stringify(facts.cmap),
    character_set_equal: JSON.stringify([...font.characterSet].sort((a, b) => a - b)) === JSON.stringify(facts.cmap.map(([code]) => code)),
    variants_equal: facts.variants.every(([base, selector, id]) => font.glyphsForString(String.fromCodePoint(base, selector)).map((g) => g.id).join() === String(id)),
    metrics_equal: font.numGlyphs === facts.advances.length && font.unitsPerEm === facts.units && font.ascent === facts.ascent && font.descent === facts.descent,
    advances_equal: facts.advances.every((advance, id) => font.getGlyph(id).advanceWidth === advance),
    outlines_equal: max(differences) <= FILE_TOLERANCE,
    missing_glyph_draws: facts.outlines[0] === "" ? "nothing" : "a shape",
  };
  measured[row.file] = { worst_outline_difference: max(differences), glyphs_over: differences.filter((d) => d > FILE_TOLERANCE).length };
  need(Object.values(row).every((v) => v !== false), `file ${row.file}: ${JSON.stringify(row)} ${JSON.stringify(measured[row.file])}`);
  need(font.getGlyph(0).path.commands.length === 0 === (row.missing_glyph_draws === "nothing"), `glyph 0 of ${row.file}`);
  return row;
});

// --- HarfBuzz
interface Pair { file: string; kit: Font; buzz: hb.Font }
const buzzFont = async (data: Uint8Array): Promise<hb.Font> => new hb.Font(new hb.Face(new hb.Blob(await wawoff2.decompress(data))));
async function family(key: Family): Promise<Pair[]> {
  const directory = at("node_modules", plan.families[key].dir, "files");
  const names = readdirSync(directory).filter((name) => name.endsWith("-400-normal.woff2")).sort();
  const pairs: Pair[] = [];
  for (const file of names) pairs.push({ file, kit: openFont(join(directory, file)), buzz: await buzzFont(readFileSync(join(directory, file))) });
  return pairs;
}
interface Placed { ids: number[]; placed: string }
function place(glyphs: { id: number; advance: number; dx: number; dy: number }[]): Placed {
  let pen = 0;
  const spots = glyphs.map((g) => { const spot = `${g.id}@${pen + g.dx},${g.dy}`; pen += g.advance; return spot; });
  return { ids: glyphs.map((g) => g.id), placed: `${spots.sort().join(" ")} width ${pen}` };
}
function buzzLayout(font: hb.Font, text: string): Placed {
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  hb.shape(font, buffer);
  const positions = buffer.getGlyphPositions();
  return place(buffer.getGlyphInfos().map((g, i) => ({ id: g.codepoint, advance: positions[i]!.xAdvance, dx: positions[i]!.xOffset, dy: positions[i]!.yOffset })));
}
function kitLayout(font: Font, text: string): Placed {
  const run = font.layout(text);
  return place(run.glyphs.map((g, i) => { const p = run.positions[i]!; return { id: g.id, advance: p.xAdvance, dx: p.xOffset, dy: p.yOffset }; }));
}
const unshaped = (font: Font, text: string): Placed => place(font.glyphsForString(text).map((g) => ({ id: g.id, advance: g.advanceWidth, dx: 0, dy: 0 })));
const settable = (run: Placed): boolean => !run.ids.includes(0);

// --- 2 and 3. Strings, one file and whole families
const families = {} as Record<Family, Pair[]>;
for (const key of FAMILIES) families[key] = await family(key);
let comparisons = 0, layoutAgrees = 0, perCharacterAgrees = 0;
const perCharacterWrong: string[] = [], layoutDisagrees: string[] = [];
for (const key of FAMILIES) for (const pair of families[key]) for (const { id, text } of plan.strings) {
  const truth = settable(buzzLayout(pair.buzz, text));
  const perCharacter = [...text].every((c) => pair.kit.hasGlyphForCodePoint(c.codePointAt(0)!));
  comparisons++;
  if (settable(kitLayout(pair.kit, text)) === truth) layoutAgrees++;
  else layoutDisagrees.push(`${id} in ${pair.file}: fontkit ${truth ? "no" : "yes"}, HarfBuzz ${truth ? "yes" : "no"}`);
  if (perCharacter === truth) perCharacterAgrees++;
  else if (pair.file === plan.families[key].main) perCharacterWrong.push(`${id} in ${pair.file}: per character ${perCharacter ? "yes" : "no"}, shaped ${truth ? "yes" : "no"}`);
}
const strings = { comparisons, layout_agrees_with_harfbuzz: layoutAgrees, layout_disagreements: layoutDisagrees, per_character_agrees_with_harfbuzz: perCharacterAgrees, per_character_wrong_in_main_files: perCharacterWrong };
need(layoutDisagrees.length === 1 && layoutDisagrees[0]!.startsWith("vi-composed in inter-latin-400"), `strings: not the known failure ${JSON.stringify(strings)}`);
// The same disagreement for every character that Unicode can split into parts, in the Inter Latin file.
const latinPair = families.inter.find((p) => p.file === plan.families.inter.main)!;
const splittable = Array.from({ length: 0x20000 }, (_, code) => code).filter((c) => c < 0xd800 || c > 0xdfff).map((c) => String.fromCodePoint(c)).filter((c) => c.normalize("NFD") !== c);
const kitOnly = splittable.filter((c) => settable(kitLayout(latinPair.kit, c)) && !settable(buzzLayout(latinPair.buzz, c)));
measured.splittable_characters_tried = splittable.length;
const composed = {
  only_fontkit_can_set: kitOnly.join(""),
  harfbuzz_places_them_the_same_when_split: kitOnly.every((c) => buzzLayout(latinPair.buzz, c.normalize("NFD")).placed === kitLayout(latinPair.kit, c).placed),
  only_harfbuzz_can_set: splittable.filter((c) => !settable(kitLayout(latinPair.kit, c)) && settable(buzzLayout(latinPair.buzz, c))).map((c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`),
};
need(kitOnly.includes("ệ") && composed.harfbuzz_places_them_the_same_when_split, `composed ${JSON.stringify(composed)}`);

const graphemes = (text: string, locale: string): string[] => [...new Set([...new Intl.Segmenter(locale, { granularity: "grapheme" }).segment(text)].map((s) => s.segment))];
const familyRows = FAMILIES.map((key) => {
  const pairs = families[key], main = pairs.find((p) => p.file === plan.families[key].main)!;
  const kits = pairs.map((p) => p.kit);
  const union = new Set(kits.flatMap((font) => [...font.characterSet]));
  const missingFromOneFile: Record<string, number> = {}, missingFromFamily: Record<string, string> = {};
  let agrees = true;
  for (const { id, locale, text } of plan.strings) {
    const answer = missingGraphemes(kits, text, locale);
    const reference = graphemes(text, locale).filter((g) => !pairs.some((p) => settable(buzzLayout(p.buzz, g))));
    if (answer.join() !== reference.join()) { agrees = false; measured[`family ${key} ${id}`] = { answer, reference }; }
    missingFromOneFile[id] = missingGraphemes([main.kit], text, locale).length;
    if (answer.length > 0) missingFromFamily[id] = answer.join(" ");
  }
  const row = {
    family: key, files: pairs.length, characters_one_file: main.kit.characterSet.length, characters_family: union.size,
    union_equals_fonttools: JSON.stringify([...union].sort((a, b) => a - b)) === JSON.stringify(oracle.unions[key]), agrees_with_harfbuzz: agrees,
    strings_settable_one_file: Object.values(missingFromOneFile).filter((n) => n === 0).length, strings_settable_family: plan.strings.length - Object.keys(missingFromFamily).length,
    missing_from_family: missingFromFamily,
  };
  need(row.union_equals_fonttools && agrees, `family ${key}`);
  return row;
});

// --- 4. Silent cases
const main = (key: Family): Font => families[key].find((p) => p.file === plan.families[key].main)!.kit;
const inter = main("inter"), japanese = main("japanese");
const says = (font: Font, text: string) => {
  const run = font.layout(text);
  return { has_glyph: [...text].map((c) => font.hasGlyphForCodePoint(c.codePointAt(0)!)), glyph_ids: run.glyphs.map((g) => g.id), advances: run.positions.map((p) => p.xAdvance) };
};
const silent = {
  missing_letter: says(inter, "aЖb"),
  mark_with_composed_form: says(inter, "c\u0327"),
  mark_without_composed_form: { ...says(inter, "x\u0301"), mark_is_offset: inter.layout("x\u0301").positions[1]!.xOffset !== 0 },
  joiner_absent_from_font: says(inter, "a\u200db"),
  supported_variant: says(japanese, "葛\u{e0100}"),
  unsupported_variant: says(japanese, "東\u{e01ef}"),
  same_letters_without_selector: { glyph_ids: japanese.layout("葛東").glyphs.map((g) => g.id) },
  above_ffff_in_another_file: { japanese_file: says(japanese, "𠮷"), files_with_it: families.japanese.filter((p) => p.kit.hasGlyphForCodePoint(0x20bb7)).map((p) => p.file) },
  lone_surrogate: says(inter, "\ud83d"),
  newline: says(inter, "a\nb"),
};
need(silent.missing_letter.glyph_ids[1] === 0 && silent.above_ffff_in_another_file.files_with_it.length > 0, "silent cases");

// --- 5. Instances
const variable = openFont(at("node_modules", plan.variable.file));
const variableBuzz = await buzzFont(readFileSync(at("node_modules", plan.variable.file)));
const SAMPLES = ["AVATAR Type", "office agl", "To. 1234 $€", "Wavy Quilt & Jam"];
const againstInstancer = (font: Font, name: string): { outline: number; advance: number; simple: number } => {
  const expected = oracle.instances[name]!, differences = outlineDifferences(font, expected.outlines);
  return { outline: max(differences), advance: max(expected.advances.map((a, id) => Math.abs(font.getGlyph(id).advanceWidth - a))), simple: max(differences.filter((_, id) => !expected.composite[id])) };
};
const instances = Object.entries(plan.variable.instances).map(([name, axes]) => {
  const font = variable.getVariation(axes), worst = againstInstancer(font, name);
  variableBuzz.setVariations(Object.entries(axes).map(([tag, value]) => new hb.Variation(tag, value)));
  measured[`instance ${name}`] = worst;
  const row = { name, glyphs: oracle.instances[name]!.advances.length, outlines_within_one_unit: worst.outline <= INSTANCE_TOLERANCE, single_part_outlines_within_half_a_unit: worst.simple <= 0.5001, advances_within_one_unit: worst.advance <= INSTANCE_TOLERANCE, layout_equals_harfbuzz: SAMPLES.every((text) => kitLayout(font, text).placed === buzzLayout(variableBuzz, text).placed) };
  need(row.outlines_within_one_unit && row.single_part_outlines_within_half_a_unit && row.advances_within_one_unit && row.layout_equals_harfbuzz, `instance ${name} ${JSON.stringify({ row, worst })}`);
  return row;
});
const letter = (axes: Axes): string => variable.getVariation(axes).glyphForCodePoint(0x61).path.toSVG();
const axes = {
  misspelt_axis_gives_default_without_error: letter({ weight: 900 }) === variable.glyphForCodePoint(0x61).path.toSVG(),
  out_of_range_is_clamped_without_error: letter({ wght: 5000 }) === letter({ wght: 1000 }),
};

// --- 6. Shaping
const arabic: string[] = [], devanagari: string[] = [];
const range = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
const letters = [...range(0x627, 0x63a), ...range(0x641, 0x64a)], consonants = range(0x915, 0x939);
for (const a of letters) for (const b of letters) arabic.push(`ب${a}\u0651\u064e${b}`);
for (const a of consonants) for (const b of consonants) devanagari.push(`${a}\u094d${b}\u093f`, `र\u094d${a}\u094d${b}\u093f\u0902`);
const shaping = ([["arabic", arabic], ["devanagari", devanagari]] as const).map(([key, texts]) => {
  const pair = families[key].find((p) => p.file === plan.families[key].main)!;
  const equal = (run: (font: Font, text: string) => Placed): number => texts.filter((text) => run(pair.kit, text).placed === buzzLayout(pair.buzz, text).placed).length;
  const row = { script: key, strings: texts.length, equal_to_harfbuzz: equal(kitLayout), unshaped_equal_to_harfbuzz: equal(unshaped) };
  need(row.equal_to_harfbuzz === texts.length && row.unshaped_equal_to_harfbuzz === 0, `shaping ${JSON.stringify(row)}`);
  return row;
});

// --- 7. Pixels: cells match oracle.py
const CELL = 256, SIZE = 160, LEFT = 20, BASELINE = 170, COLUMNS = 8;
const cell = (font: Font, character: string, x: number, y: number): string => {
  const glyph = font.glyphForCodePoint(character.codePointAt(0)!), scale = SIZE / font.unitsPerEm;
  return `<path transform="translate(${x * CELL + LEFT} ${y * CELL + BASELINE}) scale(${scale} ${-scale})" d="${glyph.path.toSVG()}"/>`;
};
const svg = (width: number, height: number, body: string): Buffer => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`);
const width = CELL * COLUMNS, height = CELL * plan.sheet.length;
const ours = svg(width, height, plan.sheet.map((row, y) => row.characters.map((c, x) => cell(main(row.family), c, x, y)).join("")).join(""));
const grey = async (input: Buffer | string): Promise<Buffer> => sharp(input).removeAlpha().greyscale().raw().toBuffer();
const kitPixels = await grey(ours), freePixels = await grey(at("output/freetype.png"));
function mismatch(ax: number, bx: number, y: number): number {
  let changed = 0, ink = 0;
  for (let row = 0; row < CELL; row++) for (let column = 0; column < CELL; column++) {
    const line = (y * CELL + row) * width + column;
    const a = 255 - kitPixels[line + ax * CELL]!, b = 255 - freePixels[line + bx * CELL]!;
    changed += Math.abs(a - b); ink += Math.max(a, b);
  }
  return ink === 0 ? 0 : changed / ink;
}
const pixels = plan.sheet.map((row, y) => {
  const own = row.characters.map((_, x) => mismatch(x, x, y));
  measured[`pixels ${row.family}`] = own;
  const covered = row.characters.map((c) => main(row.family).hasGlyphForCodePoint(c.codePointAt(0)!));
  return { family: row.family, covered: row.characters.filter((_, x) => covered[x]).join(" "), missing: row.characters.filter((_, x) => !covered[x]).join(" "), within_limit: own.every((m) => m <= PIXEL_LIMIT) };
});
need(pixels.every((row) => row.within_limit), "pixels");

// --- 8. Controls: each comparison is given something wrong and must notice
const latin = Object.keys(oracle.files).find((path) => path.endsWith(plan.families.inter.main))!, facts = oracle.files[latin]!;
const glyphA = inter.glyphForCodePoint(0x41);
const nudged = parse(facts.outlines[glyphA.id]!);
nudged[0]!.points[0]! += 1;
const controls = {
  other_subset_cmap_noticed: cmapOf(openFont(at("node_modules/@fontsource/inter/files/inter-latin-ext-400-normal.woff2"))) !== JSON.stringify(facts.cmap),
  outline_point_moved_by_one_noticed: difference(drawn(glyphA), nudged) > FILE_TOLERANCE,
  wrong_weight_noticed: againstInstancer(variable.getVariation(plan.variable.instances["half-mono"]!), "wrong").outline > INSTANCE_TOLERANCE,
  next_character_noticed: [0, 1, 2, 3].every((x) => mismatch(x, x + 1, 0) > PIXEL_LIMIT),
};
need(Object.values(controls).every(Boolean), `controls ${JSON.stringify(controls)}`);

// --- 9. Package
const run = (args: string[]) => spawnSync(process.execPath, args, { cwd: here, encoding: "utf8" });
const recorded = run(["-e", "console.log(require('fontkit/package.json').version)"]);
const installed = (JSON.parse(readFileSync(at("node_modules/fontkit/package.json"), "utf8")) as { version: string }).version;
const replacement = run(["-p", "JSON.parse(require('fs').readFileSync('node_modules/fontkit/package.json','utf8')).version"]);
const packaging = {
  recorded_check_command: recorded.status === 0 ? "works" : /ERR_\w+/.exec(recorded.stderr)?.[0] ?? "fails",
  replacement_prints: replacement.stdout.trim(),
  has_default_export: "default" in fontkit,
  exports: Object.keys(fontkit).sort(),
  open_returns_promise: fontkit.open(at("node_modules", plan.variable.file)) instanceof Promise,
};
need(packaging.replacement_prints === installed, "replacement check command");

// --- Sheet: fontkit row above FreeType row per font, then whole strings from one file and from the family
const label = (x: number, y: number, text: string): string => `<text x="${x}" y="${y}" font-family="monospace" font-size="18" fill="#b00020">${text}</text>`;
const line = (fonts: Font[], text: string, locale: string, y: number): string => {
  let x = LEFT;
  return [...new Intl.Segmenter(locale, { granularity: "grapheme" }).segment(text)].map(({ segment }) => {
    const font = fonts.find((f) => !f.layout(segment).glyphs.some((g) => g.id === 0)) ?? fonts[0]!, scale = 96 / font.unitsPerEm, laid = font.layout(segment);
    return laid.glyphs.map((g, i) => { const p = laid.positions[i]!; const path = `<path transform="translate(${x + p.xOffset * scale} ${y - p.yOffset * scale}) scale(${scale} ${-scale})" d="${g.path.toSVG()}"/>`; x += p.xAdvance * scale; return path; }).join("");
  }).join("");
};
const composites: OverlayOptions[] = [];
let labels = "";
for (let y = 0; y < plan.sheet.length; y++) {
  const crop = { left: 0, top: y * CELL, width, height: CELL };
  composites.push({ input: await sharp(ours).extract(crop).png().toBuffer(), left: 0, top: y * 2 * CELL }, { input: await sharp(at("output/freetype.png")).extract(crop).png().toBuffer(), left: 0, top: (y * 2 + 1) * CELL });
  labels += label(4, y * 2 * CELL + 18, `${plan.sheet[y]!.family}: fontkit | missing: ${pixels[y]!.missing}`) + label(4, (y * 2 + 1) * CELL + 18, "FreeType");
}
const pl = plan.strings.find((s) => s.id === "pl")!, kits = families.inter.map((p) => p.kit), bottom = height * 2;
const tail = label(4, bottom + 18, "Inter latin file alone: no error, letters gone") + line([inter], pl.text, "pl", bottom + 120) + label(4, bottom + 168, "whole Inter family, file chosen per grapheme") + line(kits, pl.text, "pl", bottom + 270);
await sharp(svg(width, bottom + 320, tail)).composite([...composites, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${bottom + 320}">${labels}</svg>`), left: 0, top: 0 }]).png().toFile(at("output/sheet.png"));

const result = { fontkit: installed, fonttools: oracle.fonttools, harfbuzz: hb.versionString(), pillow: oracle.pillow, files, strings, composed, families: familyRows, silent, instances, axes, shaping, pixels, controls, packaging };
writeFileSync(at("output/measured.json"), JSON.stringify({ node: process.version, ...measured }, null, 2));
writeFileSync(at("output/result.json"), `${JSON.stringify(result, null, 2)}\n`);
if (failures.length > 0) { console.error(failures.join("\n")); process.exit(1); }
console.log(`KNOWN FAIL: ${layoutDisagrees[0]}`);
