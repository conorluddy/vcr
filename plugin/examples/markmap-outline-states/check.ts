// Runs the markmap command on outline states and probes, then checks its files in Chromium, from pixels and in two more renderers.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { DETERMINISTIC_CHROMIUM_ARGS } from "@vcr/capture";
import { chromium, type Page } from "playwright";
import sharp from "sharp";
import { STATES, outline, parseOutline } from "./outline.js";
import { PROBES } from "./probes.js";

// === TYPES ===

interface Box { left: number; top: number; right: number; bottom: number }
interface Point { x: number; y: number }
interface Label { text: string; id: string; colour: string; box: Box; line: Box }
interface Link { from: Point; middle: Point; to: Point; box: Box }
interface Map { width: number; height: number; labels: Label[]; links: Link[]; looseTexts: number; images: number; formulas: number }
interface Raster { data: Buffer; width: number; height: number }
interface Run { code: number; stdout: Buffer; report: string[] }

// === SETUP ===

const here = dirname(fileURLToPath(import.meta.url));
const output = (name: string) => join(here, "output", name);
const cli = join(here, "node_modules/@markmap/cli/dist/cli.js");
const networkLog = output("network.log");
const SCALE = 2; // the PNG export's own scale
const TOLERANCE_PX = 1;
const version = (name: string) => (JSON.parse(readFileSync(join(here, "node_modules", name, "package.json"), "utf8")) as { version: string }).version;

function node(args: string[], { cwd = here, input = "" } = {}): Promise<Run> {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, NETWORK_LOG: networkLog, NODE_OPTIONS: "" };
    const child = spawn(process.execPath, ["--import", join(here, "block-network.mjs"), ...args], { cwd, env });
    const out: Buffer[] = [], err: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => err.push(chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? -1, stdout: Buffer.concat(out), report: Buffer.concat(err).toString().split("\n").filter((line) => line && !line.startsWith("Wrote ")) }));
    child.stdin.end(input);
  });
}
/** Export one Markdown file and return the bytes written. */
async function exported(format: "svg" | "png", input: string, to: string): Promise<Buffer> {
  const run = await node([cli, `--${format}`, input, "-o", to]);
  if (run.code !== 0 || run.report.length) throw new Error(`${input}: exit ${run.code} ${run.report.join(" ")}`);
  return readFileSync(to);
}

// === READING A MAP ===

const page$ = (async () => {
  const browser = await chromium.launch({ args: DETERMINISTIC_CHROMIUM_ARGS });
  const context = await browser.newContext({ deviceScaleFactor: SCALE, viewport: { width: 1400, height: 700 } });
  await context.setOffline(true);
  await context.addInitScript({ content: "globalThis.__name = (value) => value;" }); // tsx names inner functions through this helper
  return { browser, page: await context.newPage() };
})();

/** Labels, their lines and links from what Chromium lays out. Which label a line belongs to comes from position only. */
async function readMap(page: Page, file: string): Promise<Map> {
  await page.goto(pathToFileURL(file).href);
  return page.evaluate(() => {
    const svg = document.documentElement as unknown as SVGSVGElement;
    const boxOf = (element: Element) => { const { left, top, right, bottom } = element.getBoundingClientRect(); return { left, top, right, bottom }; };
    const paths = [...document.querySelectorAll("path")].filter((path) => !path.closest("svg svg"));
    const at = (path: SVGPathElement, part: number) => { const p = path.getPointAtLength(path.getTotalLength() * part).matrixTransform(path.getScreenCTM()!); return { x: p.x, y: p.y }; };
    const lines = paths.filter((path) => /^M0,[\d.]+H[\d.]+$/.test(path.getAttribute("d")!)).map((path) => {
      const a = at(path, 0), b = at(path, 1);
      return { text: "", id: path.parentElement!.dataset.nodeId ?? "", colour: getComputedStyle(path).stroke, box: { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }, line: { left: a.x, top: a.y, right: b.x, bottom: b.y } };
    });
    let looseTexts = 0;
    for (const text of document.querySelectorAll("text")) {
      const box = boxOf(text), middle = (box.left + box.right) / 2, centre = (box.top + box.bottom) / 2;
      const under = lines.filter(({ line }) => line.left <= middle && middle <= line.right && line.top > centre).sort((a, b) => a.line.top - b.line.top)[0];
      if (!under) { looseTexts += 1; continue; }
      under.text += text.textContent;
      under.box = { left: Math.min(under.box.left, box.left), top: Math.min(under.box.top, box.top), right: Math.max(under.box.right, box.right), bottom: Math.max(under.box.bottom, box.bottom) };
    }
    const links = paths.filter((path) => path.getAttribute("d")!.includes("C")).map((path) => ({ from: at(path, 0), middle: at(path, 0.5), to: at(path, 1), box: boxOf(path) }));
    return { width: svg.width.baseVal.value, height: svg.height.baseVal.value, labels: lines, links, looseTexts, images: document.querySelectorAll("image").length, formulas: document.querySelectorAll("svg svg").length };
  });
}

/** Follow links from line to line and spell out every label's ancestors. Throws when a link hangs loose. */
function pathsOf({ labels, links }: Map): string[] {
  const touching = ({ x, y }: Point) => {
    const hits = labels.filter(({ line }) => Math.abs(line.top - y) <= 1 && (Math.abs(line.left - x) <= 1 || Math.abs(line.right - x) <= 1));
    if (hits.length !== 1) throw new Error(`a link end touches ${hits.length} labels`);
    return hits[0]!;
  };
  const parents = new Map<Label, Label>();
  for (const link of links) {
    const child = touching(link.to);
    if (parents.has(child)) throw new Error(`${child.text} has two parents`);
    parents.set(child, touching(link.from));
  }
  const spell = (label: Label): string => { const parent = parents.get(label); return parent ? `${spell(parent)} > ${label.text}` : label.text; };
  return labels.map(spell);
}
const sameTree = (map: Map, markdown: string) => JSON.stringify(pathsOf(map).sort()) === JSON.stringify(parseOutline(markdown).sort());

const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const overlaps = ({ labels }: Map) => labels.flatMap((a, i) => labels.slice(i + 1).filter((b) => overlap(a.box, b.box))).length;
const inside = ({ width, height, labels, links }: Map) => [...labels.map(({ box }) => box), ...labels.map(({ line }) => line), ...links.map(({ box }) => box)].every((box) => box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height);
/** How far the text Chromium draws runs past the padded space above its line. */
const overrun = ({ labels }: Map) => Math.max(...labels.map(({ box, line }) => (box.right - box.left) - (line.right - line.left - 16)));

// === PIXELS ===

const raster = async (png: Uint8Array): Promise<Raster> => {
  const { data, info } = await sharp(png).flatten({ background: "#fff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
const pixel = ({ data, width, height }: Raster, x: number, y: number) => {
  const at = (Math.min(height - 1, Math.max(0, Math.round(y))) * width + Math.min(width - 1, Math.max(0, Math.round(x)))) * 3;
  return [data[at]!, data[at + 1]!, data[at + 2]!] as const;
};
/** Bounding box of the near-black pixels above a label's line. Line colours are all lighter than this. */
function inkOf(image: Raster, { box, line }: Label, scale: number): Box {
  const ink: Box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (let y = Math.floor((box.top - 4) * scale); y < Math.floor((line.top - 1) * scale); y += 1) for (let x = Math.floor((box.left - 6) * scale); x < Math.ceil((box.right + 1) * scale); x += 1) {
    if (Math.max(...pixel(image, x, y)) >= 110) continue;
    ink.left = Math.min(ink.left, x / scale); ink.right = Math.max(ink.right, (x + 1) / scale);
    ink.top = Math.min(ink.top, y / scale); ink.bottom = Math.max(ink.bottom, (y + 1) / scale);
  }
  return ink;
}
const worstEdge = (a: Box, b: Box) => Math.max(...(["left", "top", "right", "bottom"] as const).map((side) => { const gap = Math.abs(a[side] - b[side]); return Number.isNaN(gap) ? Infinity : gap; }));
const inkGap = (map: Map, a: Raster, b: Raster) => Math.max(...map.labels.map((label) => worstEdge(inkOf(a, label, SCALE), inkOf(b, label, SCALE))));
/** Links whose middle pixel has the colour Chromium gives it. */
const linksDrawn = (map: Map, image: Raster, reference: Raster) => map.links.filter(({ middle }) => {
  const a = pixel(image, middle.x * SCALE, middle.y * SCALE), b = pixel(reference, middle.x * SCALE, middle.y * SCALE);
  return Math.max(...a.map((value, i) => Math.abs(value - b[i]!))) <= 60;
}).length;

async function shoot(page: Page, file: string, { width, height }: { width: number; height: number }) {
  await page.setViewportSize({ width: Math.ceil(width), height: Math.ceil(height) });
  await page.goto(pathToFileURL(file).href);
  return raster(await page.screenshot());
}

/** The documented CSS variables replaced by their values, for renderers that do not read them. */
function inlineColours(svg: string): string {
  const tokens = new Map([...svg.matchAll(/(--[\w-]+):([^;}]+)/g)].map(([, name, value]) => [name!, value!]));
  return svg.replace(/var\((--[\w-]+)\)/g, (whole, name: string) => tokens.get(name) ?? whole);
}
const MEASURED_FONT = "Helvetica, Arial, sans-serif"; // what the exporter's own stack comes down to on this Linux machine
/** One named family instead of the exported stack, so that every renderer draws the font the layout was measured in. */
const withFont = (svg: string, family: string) => svg.replaceAll(/font-family:-apple-system.*?;font-size/g, `font-family:${family};font-size`);
/** The same drawing in another viewBox, background included. */
function reframe(svg: string, [x, y, width, height]: number[]): string {
  return svg.replace(/width="[^"]+" height="[^"]+" viewBox="[^"]+"/, `width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}"`)
    .replace(/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="[^"]+" style="fill:var\(--mm-bg\)"/, `<rect x="${x}" y="${y}" width="${width}" height="${height}" style="fill:var(--mm-bg)"`);
}
const viewBoxOf = (svg: string) => /viewBox="([^"]+)"/.exec(svg)![1]!.split(" ").map(Number);
const withResvg = async (svg: string) => raster(new Resvg(svg, { fitTo: { mode: "zoom", value: SCALE } }).render().asPng());
const withSharp = async (svg: string) => raster(await sharp(Buffer.from(svg), { density: 72 * SCALE }).png().toBuffer());

// === STATES ===

const { browser, page } = await page$;
const states = Array.from({ length: STATES }, (_, index) => index);
const file = (index: number, extension: string) => output(`state-${index}.${extension}`);
const maps: Map[] = [], unprepared: Map[] = [], svgs: string[] = [], pngs: Buffer[] = [], shots: Raster[] = [];
for (const index of states) {
  writeFileSync(file(index, "md"), outline(index));
  svgs.push((await exported("svg", file(index, "md"), file(index, "svg"))).toString());
  pngs.push(await exported("png", file(index, "md"), file(index, "png")));
  unprepared.push(await readMap(page, file(index, "svg")));
  writeFileSync(file(index, "font.svg"), withFont(svgs[index]!, MEASURED_FONT));
  const map = await readMap(page, file(index, "font.svg"));
  maps.push(map);
  shots.push(await shoot(page, file(index, "font.svg"), map));
}
const rasters = await Promise.all(pngs.map(raster));
const last = STATES - 1, final = maps[last]!;
const pngGaps = states.map((index) => inkGap(maps[index]!, rasters[index]!, shots[index]!));

// Wrong inputs: one item under another parent, and two labels swapped.
const moved = outline(last).replace("- Wireframes\n- Review\n", "- Wireframes\n  - Review\n");
const swapped = outline(last).replace("- Review\n- Announcement", "- Announcement\n- Review");
if (moved === outline(last) || swapped === outline(last)) throw new Error("a wrong input is not wrong");
writeFileSync(output("moved.md"), moved);
writeFileSync(output("swapped.md"), swapped);
await exported("svg", output("moved.md"), output("moved.svg"));
const movedMap = await readMap(page, output("moved.svg"));
const swappedGap = inkGap(final, await raster(await exported("png", output("swapped.md"), output("swapped.png"))), shots[last]!);

// Repeats: reverse order, another working directory, stdin.
mkdirSync(output("again"));
let repeats = 0;
for (const index of [...states].reverse()) for (const format of ["svg", "png"] as const) {
  const run = await node([cli, `--${format}`, "-", "-o", "-"], { cwd: output("again"), input: outline(index) });
  if (run.stdout.equals(readFileSync(file(index, format)))) repeats += 1;
}

// === FRAMES ===

const box = svgs.map(viewBoxOf);
const x0 = Math.min(...box.map(([x]) => x!)), y0 = Math.min(...box.map(([, y]) => y!));
const x1 = Math.max(...box.map(([x, , w]) => x! + w!)), y1 = Math.max(...box.map(([, y, , h]) => y! + h!));
const shared = [x0, y0, x1 - x0, y1 - y0].map((value) => Math.round(value * 100) / 100);
const framed: Map[] = [];
for (const index of states) {
  writeFileSync(file(index, "framed.svg"), withFont(reframe(svgs[index]!, shared), MEASURED_FONT));
  framed.push(await readMap(page, file(index, "framed.svg")));
}
/** Every label kept from one state to the next, as [before, after] pairs. */
const keptPairs = (list: Map[]) => list.slice(1).flatMap((map, i) => {
  const before = list[i]!, names = pathsOf(before), next = pathsOf(map);
  return names.map((name, at) => ({ name, before: before.labels[at]!, after: map.labels[next.indexOf(name)]! }));
});
const shift = (pairs: ReturnType<typeof keptPairs>, axis: "left" | "top") => pairs.map(({ before, after }) => Math.abs(after.line[axis] - before.line[axis]));
const asExported = keptPairs(maps), inShared = keptPairs(framed);
const stillLabels = (pairs: ReturnType<typeof keptPairs>) => pairs.filter((_, i) => shift(pairs, "left")[i]! <= TOLERANCE_PX && shift(pairs, "top")[i]! <= TOLERANCE_PX).length;
const roots = inShared.filter(({ name }) => !name.includes(" > "));

// === OFFLINE AND SELF-CONTAINED ===

const attempts = existsSync(networkLog) ? readFileSync(networkLog, "utf8").trim().split("\n").length : 0;
const control = await node(["-e", "fetch('http://example.com').then(() => process.exit(0), () => process.exit(7))"]);
const controlCaught = control.code === 7 && existsSync(networkLog);
const outside = (text: string) => [...text.matchAll(/(?:href|src)="([^"]*)"|url\(([^)]*)\)|@import/g)].filter(([, ref]) => !ref?.startsWith("data:")).length;
const html = await node([cli, "--no-open", file(last, "md"), "-o", output("page.html")]);
const requests: string[] = [];
page.on("request", (request) => requests.push(request.url()));
await page.setViewportSize({ width: 1400, height: 700 });
await page.goto(pathToFileURL(output("page.html")).href);
const pageTexts = page.locator("svg text"); // inside the page's web component
await pageTexts.nth(final.labels.length - 1).waitFor({ state: "attached", timeout: 10_000 });
const htmlLabels = (await pageTexts.allTextContents()).sort();
const htmlSameLabels = JSON.stringify(htmlLabels) === JSON.stringify(final.labels.map(({ text }) => text).sort());
await page.screenshot({ path: output("page.png") });
const htmlRequests = requests.filter((url) => !url.startsWith("data:") && !url.startsWith("blob:")).length - 1;
// The same file drawn in another font, from a package so that the result does not depend on this machine.
const inter = readFileSync(join(here, "node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2")).toString("base64");
writeFileSync(output("other-font.svg"), withFont(svgs[last]!, "Fixture Inter").replace("<style>", `<style>@font-face{font-family:"Fixture Inter";src:url(data:font/woff2;base64,${inter})}`));
await page.goto(pathToFileURL(output("other-font.svg")).href);
await page.evaluate(() => document.fonts.ready.then(() => undefined));
const otherFont = await readMap(page, output("other-font.svg"));
const overrunHere = Math.max(...unprepared.map(overrun));

// === OTHER RENDERERS ===

const renderers = { resvg: withResvg, sharp: withSharp };
const drawn: Record<string, { labels: number; links: number; blackShare: number; inkGapPx: number }> = {};
for (const [name, draw] of Object.entries(renderers)) for (const [kind, svg] of [["as_exported", svgs[last]!], ["prepared", withFont(inlineColours(svgs[last]!), MEASURED_FONT)]] as const) {
  const image = await draw(svg);
  const gaps = final.labels.map((label) => worstEdge(inkOf(image, label, SCALE), inkOf(shots[last]!, label, SCALE)));
  let black = 0;
  for (let i = 0; i < image.data.length; i += 3) if (image.data[i]! + image.data[i + 1]! + image.data[i + 2]! === 0) black += 1;
  drawn[`${name}_${kind}`] = { labels: gaps.filter((gap) => gap <= TOLERANCE_PX).length, links: linksDrawn(final, image, shots[last]!), blackShare: black / (image.width * image.height), inkGapPx: Math.max(...gaps) };
}

// === PROBES ===

mkdirSync(output("probes"));
await sharp({ create: { width: 24, height: 24, channels: 3, background: "#d62728" } }).png().toFile(output("probes/dot.png"));
writeFileSync(output("probes/vector.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24"/></svg>');
const probes: Record<string, object> = {};
const probeMaps: Record<string, Map> = {};
for (const [name, markdown] of Object.entries(PROBES)) {
  const at = output(`probes/${name}`);
  writeFileSync(`${at}.md`, markdown);
  const svg = await node([cli, "--svg", `${at}.md`, "-o", `${at}.svg`]);
  const png = await node([cli, "--png", `${at}.md`, "-o", `${at}.png`]);
  const map = probeMaps[name] = await readMap(page, `${at}.svg`);
  probes[name] = { labels: map.labels.map(({ text }) => name === "long_wrapped" ? text.replaceAll(" ", "") : text), images: map.images, formulas: map.formulas, loose_texts: map.looseTexts, overlaps: overlaps(map), exit: [svg.code, png.code], svg_reports: svg.report.sort(), png_reports: png.report.sort() };
}
const probeImages = await raster(readFileSync(output("probes/images.png")));
let squarePixels = 0; // vector.svg is the only pure black thing in that picture
for (let i = 0; i < probeImages.data.length; i += 3) if (probeImages.data[i]! + probeImages.data[i + 1]! + probeImages.data[i + 2]! === 0) squarePixels += 1;
const widest = (name: string) => Math.max(...probeMaps[name]!.labels.map(({ line }) => line.right - line.left));
const chromiumVersion = browser.version();
await browser.close();

// === RESULT ===

const all = maps.reduce((sum, { labels }) => sum + labels.length, 0);
const complete = ({ labels, links }: { labels: number; links: number }) => labels === final.labels.length && links === final.links.length;
const result = {
  version: version("@markmap/cli"),
  tree: { states: STATES, labels: maps.map(({ labels }) => labels.length), links: maps.map(({ links }) => links.length), equals_line_parser: unprepared.map((map, index) => sameTree(map, outline(index))) },
  geometry: { overlapping_labels: maps.map(overlaps), everything_inside: maps.every(inside), labels_fit_their_lines_in_the_measured_font: maps.every((map) => overrun(map) <= TOLERANCE_PX) },
  png: { twice_the_svg: rasters.every(({ width, height }, i) => Math.abs(width - maps[i]!.width * SCALE) <= 1 && Math.abs(height - maps[i]!.height * SCALE) <= 1), ink_within_1px_of_chromium: pngGaps.every((gap) => gap <= TOLERANCE_PX) },
  wrong_input_is_caught: { moved_item: !sameTree(movedMap, outline(last)), moved_item_against_its_own_outline: sameTree(movedMap, moved), swapped_labels: swappedGap > TOLERANCE_PX },
  repeat: { files: STATES * 2, same_bytes: repeats },
  frames: {
    sizes_differ: new Set(maps.map(({ width, height }) => `${width}x${height}`)).size > 1,
    kept_labels: asExported.length,
    still_as_exported: stillLabels(asExported),
    same_node_id: asExported.filter(({ before, after }) => before.id === after.id).length,
    same_colour: asExported.filter(({ before, after }) => before.colour === after.colour).length,
    shared_viewbox: { still: stillLabels(inShared), root_within_1px: stillLabels(roots) === roots.length, columns_within_1px: shift(inShared, "left").every((value) => value <= TOLERANCE_PX) },
  },
  offline: { connection_attempts: attempts, control_caught: controlCaught, svg_outside_references: svgs.reduce((sum, svg) => sum + outside(svg), 0), html_exit: html.code, html_outside_requests: htmlRequests, html_same_labels: htmlSameLabels, embeds_a_font: /@font-face/.test(svgs[last]!), labels_overrun_in_inter: overrun(otherFont) > TOLERANCE_PX },
  other_renderers: Object.fromEntries(Object.entries(drawn).map(([name, value]) => [name, { all_labels_and_links: complete(value), all_black: value.blackShare > 0.99 }])),
  probes,
  png_draws_the_vector_image: squarePixels >= 24 * 24 * SCALE * SCALE * 0.9,
  long_label: { one_line_wider_than_900px: widest("long") > 900, wrapped_within_200px: widest("long_wrapped") <= 216.5 },
};
writeFileSync(output("result.json"), `${JSON.stringify(result, null, 2)}\n`);
const range = (values: number[]) => ({ least: Math.min(...values), most: Math.max(...values) });
writeFileSync(output("measured.json"), `${JSON.stringify({
  chromium: chromiumVersion, node: process.version, labels_checked: all, sizes: maps.map(({ width, height }) => [width, height]), shared_viewbox: shared, overrun_px: maps.map(overrun), overrun_as_exported_px: unprepared.map(overrun), png_ink_gap_px: pngGaps, swapped_gap_px: swappedGap, other_font_overrun_px: overrun(otherFont), other_font_overlaps: overlaps(otherFont),
  as_exported: { still: stillLabels(asExported), x: range(shift(asExported, "left")), y: range(shift(asExported, "top")) }, in_shared: { still: stillLabels(inShared), x: range(shift(inShared, "left")), y: range(shift(inShared, "top")) }, drawn, widest: { long: widest("long"), wrapped: widest("long_wrapped") },
}, null, 2)}\n`);

// === CONTACT SHEET ===

const TILE = { width: 720, height: 250 };
const captions = [...states.map((index) => `State ${index}, shared viewBox`), "State 5 as exported, drawn by resvg", "costs $5 and $6 / notes probe"];
const fit = (input: Buffer) => sharp(input).flatten({ background: "#fff" }).resize({ ...TILE, fit: "contain", background: "#fff" }).png().toBuffer();
const probeRow = await sharp({ create: { width: 1000, height: 330, channels: 3, background: "#fff" } }).composite([{ input: output("probes/two_prices.png"), left: 0, top: 0 }, { input: output("probes/notes.png"), left: 0, top: 170 }]).png().toBuffer();
const tiles = [...await Promise.all(states.map((index) => fit(Buffer.from(inlineColours(readFileSync(file(index, "framed.svg"), "utf8")))))), await fit(new Resvg(svgs[last]!).render().asPng()), await fit(probeRow)];
await sharp({ create: { width: TILE.width * 2 + 30, height: (TILE.height + 36) * 4 + 10, channels: 3, background: "#d8d8d8" } }).composite(tiles.flatMap((input, i) => {
  const left = 10 + (i % 2) * (TILE.width + 10), top = 28 + Math.floor(i / 2) * (TILE.height + 36);
  const caption = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${TILE.width}" height="24"><text x="0" y="18" font-family="sans-serif" font-size="16">${captions[i]}</text></svg>`);
  return [{ input, left, top }, { input: caption, left, top: top - 26 }];
})).png().toFile(output("sheet.png"));

// === VERDICT ===

const passes: Record<string, boolean> = {
  tree: result.tree.equals_line_parser.every(Boolean) && all > 0,
  geometry: result.geometry.overlapping_labels.every((count) => count === 0) && result.geometry.everything_inside && result.geometry.labels_fit_their_lines_in_the_measured_font,
  png: result.png.twice_the_svg && result.png.ink_within_1px_of_chromium,
  wrong_input: Object.values(result.wrong_input_is_caught).every(Boolean),
  repeat: repeats === STATES * 2,
  prepared_svg_in_other_renderers: complete(drawn.resvg_prepared!) && complete(drawn.sharp_prepared!),
  offline: attempts === 0 && controlCaught && result.offline.svg_outside_references === 0 && htmlRequests === 0 && htmlSameLabels,
};
for (const [name, ok] of Object.entries(passes)) console.log(`${ok ? "ok" : "FAILED"}: ${name}`);
if (result.frames.sizes_differ || result.frames.still_as_exported < result.frames.kept_labels) console.log("KNOWN FAIL: exported frames change size and labels move when an item is added");
if (result.offline.labels_overrun_in_inter) console.log("KNOWN FAIL: the exported SVG names system fonts and embeds none, so another font overruns the layout");
if (overrunHere > TOLERANCE_PX) console.log(`note: here Chromium draws the exported SVG's labels up to ${overrunHere.toFixed(1)} px wider than their lines`);
if (Object.entries(drawn).some(([name, value]) => name.endsWith("as_exported") && !complete(value))) console.log("KNOWN FAIL: resvg and sharp draw the exported SVG as a black rectangle");
if (Object.values(passes).some((ok) => !ok)) process.exitCode = 1;
