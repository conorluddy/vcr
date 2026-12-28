// Chromium's own answers for the same path strings and the same file, and a picture of the contact sheet.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

interface ToolCase { length: number; distances: number[] }
const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string): string => readFileSync(join(here, name), "utf8");
const cases = JSON.parse(read("cases.json")) as Record<string, { d: string }>;
const tool = JSON.parse(read("output/tool.json")) as { cases: Record<string, ToolCase> };
const SCALE = 100;

/** Multiplies the coordinates of a path string, leaving arc rotation and flags alone. */
function enlarge(d: string): string {
  return d.replace(/([a-df-z])([^a-df-z]*)/gi, (_match, command: string, body: string) => {
    if (command.toLowerCase() !== "a") return command + (body.match(/[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/gi) ?? []).map((n) => Number(n) * SCALE).join(" ");
    const arc = /^\s*(\S+?)[\s,]+(\S+?)[\s,]+(\S+?)[\s,]+([01])[\s,]*([01])[\s,]*(\S+?)[\s,]+(\S+)\s*$/.exec(body);
    if (!arc) throw new Error(`cannot read arc: ${body}`);
    const [rx, ry, turn, large, sweep, x, y] = arc.slice(1).map(Number);
    return `${command}${rx! * SCALE} ${ry! * SCALE} ${turn} ${large} ${sweep} ${x! * SCALE} ${y! * SCALE}`;
  });
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2800, height: 680 } });
await page.setContent(`<body style="margin:0">${read("artwork.svg")}</body>`);
await page.evaluate("globalThis.__name = (f) => f"); // tsx wraps named functions in this helper
const inputs = Object.entries(cases).map(([name, { d }]) => ({ name, d, large: enlarge(d), fractions: tool.cases[name]!.distances.map((s) => s / tool.cases[name]!.length) }));
const answers = await page.evaluate(({ inputs, scale }) => {
  const make = (d: string): SVGPathElement => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    return path;
  };
  const measured = inputs.map(({ name, d, large, fractions }) => {
    const plain = make(d);
    const big = make(large);
    const total = big.getTotalLength();
    const at = (s: number): number[] => { const p = big.getPointAtLength(s); return [p.x / scale, p.y / scale]; };
    return [name, {
      length: total / scale, length_at_original_size: plain.getTotalLength(),
      points: fractions.map((f) => at(f * total)),
      around: fractions.map((f) => [at(f * total - 0.5 * scale), at(f * total + 0.5 * scale)]),
      points_at_original_size: fractions.map((f) => { const p = plain.getPointAtLength(f * plain.getTotalLength()); return [p.x, p.y]; }),
    }];
  });
  // Outline of every drawn element, mapped to the root's user space: getCTM without the root's viewBox scale.
  const root = document.querySelector("svg")!;
  const undo = root.getCTM()!.inverse();
  const file: Record<string, { points: number[][]; ctm_scale: number }> = {};
  for (const element of root.querySelectorAll<SVGGeometryElement>("path,rect,circle,ellipse,line,polyline,polygon")) {
    if (element.closest("defs")) continue;
    const ctm = element.getCTM()!;
    const total = element.getTotalLength();
    const points = Array.from({ length: 2001 }, (_, i) => {
      const p = element.getPointAtLength((total * i) / 2000).matrixTransform(undo.multiply(ctm));
      return [p.x, p.y];
    });
    file[element.id] = { points, ctm_scale: root.getCTM()!.a };
  }
  return { cases: Object.fromEntries(measured) as Record<string, unknown>, file };
}, { inputs, scale: SCALE });
await page.setContent(`<body style="margin:0">${read("output/sheet.svg")}</body>`);
await page.screenshot({ path: join(here, "output/contact.png") });
writeFileSync(join(here, "output/chromium.json"), JSON.stringify({ chromium: browser.version(), ...answers }, null, 1));
await browser.close();
