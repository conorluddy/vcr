// Draws real words in role pairs, then reads the text and surface colours back from the PNG.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";
import { exampleDirectory, loadLibrary, wcagContrast } from "./library.mjs";

const SEEDS = [["Cobalt", "#0057b8"], ["Signal yellow", "#ffd400"], ["Red", "#e4002b"], ["Mid grey", "#808080"], ["Green", "#00a651"]];
const m = await loadLibrary();
const COLUMNS = [["TonalSpot light", m.SchemeTonalSpot, false], ["TonalSpot dark", m.SchemeTonalSpot, true],
  ["Content light", m.SchemeContent, false], ["Content dark", m.SchemeContent, true]];

const pairs = [];
const block = (scheme, text, surface, words, className) => {
  const [textHex, surfaceHex] = [text, surface].map((role) => m.hexFromArgb(scheme[role]));
  pairs.push({ text, surface, textHex, surfaceHex });
  const ratio = wcagContrast(textHex, surfaceHex).toFixed(1);
  return `<div class="pair ${className}" style="color:${textHex};background:${surfaceHex}"><b>${words}</b><i>${ratio}</i></div>`;
};
const card = (seed, Scheme, isDark) => {
  const scheme = new Scheme(m.Hct.fromInt(m.argbFromHex(seed)), isDark, 0);
  return `<div class="card" style="background:${m.hexFromArgb(scheme.surface)}">
    ${block(scheme, "onSurface", "surface", "Harbour lights", "title")}
    ${block(scheme, "onSurfaceVariant", "surface", "Doors open at half past seven", "body")}
    ${block(scheme, "primary", "surface", "Read the programme", "body")}
    <div class="row">${block(scheme, "onPrimary", "primary", "Book now", "chip")}${block(scheme, "onPrimaryContainer", "primaryContainer", "Seat 14", "chip")}</div>
    <div class="row">${block(scheme, "onSecondaryContainer", "secondaryContainer", "Stalls", "chip")}${block(scheme, "onTertiaryContainer", "tertiaryContainer", "Matinee", "chip")}</div>
  </div>`;
};
const font = (weight) => {
  const file = path.join(exampleDirectory, `node_modules/@fontsource/inter/files/inter-latin-${weight}-normal.woff2`);
  return `@font-face{font-family:Inter;font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(file, "base64")})}`;
};
const html = `<!doctype html><meta charset="utf-8"><style>${font(400)}${font(600)}
  *{box-sizing:border-box;margin:0} body{width:1600px;padding:20px;background:#fff;font:400 15px Inter;color:#111}
  .grid{display:grid;grid-template-columns:150px repeat(4,1fr);gap:12px} h2{font:600 15px Inter}
  .seed{height:90px;margin-bottom:6px} .card{padding:12px} .row{display:flex;gap:8px;margin-top:8px}
  .pair{display:flex;justify-content:space-between;align-items:center;padding:4px 8px} .pair b{font-weight:600} .pair i{font:400 12px Inter}
  .title{font-size:26px} .body{font-size:16px} .chip{flex:1;padding:10px;font-size:17px}</style>
  <div class="grid"><h2>Seed</h2>${COLUMNS.map(([name]) => `<h2>${name}</h2>`).join("")}
  ${SEEDS.map(([name, seed]) => `<div><div class="seed" style="background:${seed}"></div>${name}<br>${seed}</div>${COLUMNS.map(([, Scheme, isDark]) => card(seed, Scheme, isDark)).join("")}`).join("")}</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
assert.ok(await page.evaluate(() => document.fonts.check("600 17px Inter")));
const file = path.join(exampleDirectory, "output/contact-sheet.png");
await page.screenshot({ path: file, fullPage: true });
const boxes = await page.$$eval(".pair", (nodes) => nodes.map((node) => {
  const { x, y, width, height } = node.getBoundingClientRect();
  return [x, y, x + width, y + height];
}));
const version = browser.version();
await browser.close();

const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
assert.equal(boxes.length, pairs.length);
boxes.forEach(([left, top, right, bottom], index) => {
  const seen = new Map();
  for (let y = Math.ceil(top) + 1; y < Math.floor(bottom) - 1; y += 1) for (let x = Math.ceil(left) + 1; x < Math.floor(right) - 1; x += 1) {
    const hex = `#${data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3).toString("hex")}`;
    seen.set(hex, (seen.get(hex) ?? 0) + 1);
  }
  const { textHex, surfaceHex, text, surface } = pairs[index];
  const commonest = [...seen].sort((a, b) => b[1] - a[1])[0][0];
  assert.equal(commonest, surfaceHex, `${surface} was drawn as ${commonest}`);
  assert.ok((seen.get(textHex) ?? 0) >= 20, `${text} ${textHex} not found in the pixels of pair ${index}`);
});
console.log(`contact sheet: ${pairs.length} pairs read back from the PNG, Chromium ${version}`);
