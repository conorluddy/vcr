/** Sets real words in each palette on its own background, with the ratio we measured, and photographs the page. */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { palette, paletteAtLeast } from "./palette.js";
import { contrastRatio } from "./wcag.js";

const font = readFileSync("node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2").toString("base64");
const KEYS = ["#2f6bff", "#e5484d", "#30a46c", "#ffb224"];
const cards = ["#16181d", "#3b0d2a", "#f4f1ea", "#ffffff", "#777777"].flatMap((background) => KEYS.map((key) => {
  const reach = background !== "#777777";
  const { swatches } = reach ? paletteAtLeast(key, background, [3, 4.5, 7]) : palette(key, background, [3, 4.5, 7]);
  const lines = swatches.map((s, i) => `<p style="color:${s.value}"><b>Glacier melt, 1984 to 2024</b><span>asked ${[3, 4.5, 7][i]}, got ${contrastRatio(s.value, background).toFixed(2)} ${s.value}</span></p>`).join("");
  return `<section style="background:${background}"><i style="background:${key}"></i>${lines}</section>`;
}));
const html = `<style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font})}*{margin:0;box-sizing:border-box}
body{width:1600px;display:grid;grid-template-columns:repeat(4,1fr);font:500 24px Inter}section{padding:20px;height:250px;position:relative}
i{position:absolute;right:16px;top:16px;width:28px;height:28px;border-radius:50%}p{margin-bottom:14px}b{display:block;font-weight:500}span{font-size:16px}</style>${cards.join("")}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1250 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready.then(() => undefined));
writeFileSync("output/sheet.png", await page.screenshot());
console.log("Chromium", browser.version());
await browser.close();
