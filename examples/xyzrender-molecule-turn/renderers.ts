// The same SVG files drawn by sharp (librsvg) and Chromium, for judge.py to compare with resvg-py.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 800 } });
for (const name of ["default", "blur", "labels", "vdw"]) {
  const base = `output/input/other ${name}`;
  const svg = readFileSync(`${base}.svg`);
  await sharp(svg).png().toFile(`${base} sharp.png`);
  await page.setContent(`<body style="margin:0"><img style="display:block" src="data:image/svg+xml;base64,${svg.toString("base64")}"></body>`);
  await page.locator("img").evaluate((image) => (image as HTMLImageElement).decode());
  await page.screenshot({ path: `${base} chromium.png` });
}
writeFileSync("output/chromium.txt", browser.version());
await browser.close();
