import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import sharp from "sharp";

export const here = import.meta.dirname;
export const out = join(here, "output");
export const pkg = join(here, "node_modules/@open-assets/open-assets");
const bin = join(pkg, "bin/open-assets.mjs");
export const executablePath = chromium.executablePath();

export const started = Date.now();
export const mark = (label: string) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${label}`);

export function cli(cwd: string, ...args: string[]) {
  const run = spawnSync(process.execPath, [bin, ...args], {
    cwd,
    encoding: "utf8",
    timeout: 90_000,
    env: { ...process.env, PUPPETEER_EXECUTABLE_PATH: executablePath },
  });
  if (run.error) throw run.error;
  return { code: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A whole-second time, so a file can be given exactly the same one again. */
export const fixedTime = new Date("2026-01-01T00:00:00Z");

/** Width, height and colour type straight from the PNG header. */
export function header(file: string) {
  const b = readFileSync(file);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colourType: b.readUInt8(25) };
}

export const rgb = (input: string | Buffer) => sharp(input).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });

/** Share of pixels with any channel off by more than `level`; 1 when the sizes differ. */
export async function differing(a: string | Buffer, b: string | Buffer, level = 0) {
  const [x, y] = await Promise.all([rgb(a), rgb(b)]);
  if (x.info.width !== y.info.width || x.info.height !== y.info.height) return 1;
  let n = 0;
  for (let i = 0; i < x.data.length; i += 3) {
    for (let c = 0; c < 3; c++) {
      if (Math.abs((x.data[i + c] ?? 0) - (y.data[i + c] ?? 0)) > level) {
        n++;
        break;
      }
    }
  }
  return n / (x.data.length / 3);
}

/** This fixture's own render of finished HTML, saved beside the templates so its relative links work. */
export async function ownRender(page: Page, dir: string, html: string, w: number, h: number, zoom: number) {
  const file = join(dir, "own.html");
  writeFileSync(file, html);
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`file://${file}`);
  await page.evaluate(async (z) => {
    document.documentElement.style.zoom = String(z);
    document.documentElement.getBoundingClientRect();
    await document.fonts.ready;
  }, zoom);
  return page.screenshot();
}

export function files(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => statSync(join(dir, f)).isFile()).sort();
}

export async function picture(path: string, hue: string) {
  const bars = [0.4, 0.7, 0.5, 0.9, 0.6].map((v, i) => `<rect x="${60 + i * 110}" y="${1000 - v * 400}" width="80" height="${v * 400}" rx="14" fill="${hue}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="660" height="1434"><rect width="660" height="1434" fill="#f8fafc"/><circle cx="330" cy="310" r="180" fill="none" stroke="${hue}" stroke-width="44"/><circle cx="330" cy="310" r="70" fill="#111827"/>${bars}<rect x="60" y="1080" width="520" height="90" rx="24" fill="#e2e8f0"/><rect x="60" y="1200" width="520" height="90" rx="24" fill="#e2e8f0"/></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path);
}
