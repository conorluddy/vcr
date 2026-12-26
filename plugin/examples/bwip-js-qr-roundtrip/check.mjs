// Encodes a QR code with bwip-js, as PNG and SVG, and decodes the PNG with a separate library.
import { readFileSync, writeFileSync } from "node:fs";
import bwipjs from "bwip-js/node";
import jsQR from "jsqr";
import { PNG } from "pngjs";
const text = "https://example.com/watch?v=vcr-fixture";
// bwip-js changes the object it is given (padding is scaled in place), so every call gets a fresh one.
const options = () => ({ bcid: "qrcode", text, eclevel: "M", scale: 8, padding: 8, backgroundcolor: "FFFFFF", barcolor: "111111" });
const png = await bwipjs.toBuffer(options());
const svg = bwipjs.toSVG(options());
writeFileSync("output/code.png", png);
writeFileSync("output/code.svg", svg);
const { width, height, data } = PNG.sync.read(png);
const decoded = jsQR(new Uint8ClampedArray(data), width, height)?.data ?? null;
// Quiet zone in modules: the finder pattern in the corner is 7 modules wide.
const dark = (x, y) => data[(y * width + x) * 4] < 128;
let border = 0;
while (!dark(border, border)) border++;
let finder = 0;
while (dark(border + finder, border)) finder++;
const quietModules = border / (finder / 7);
const reused = options();
bwipjs.toSVG(reused);
const result = {
  version: JSON.parse(readFileSync("node_modules/bwip-js/package.json", "utf8")).version,
  png: { width, height },
  svg_view_box: svg.match(/viewBox="([^"]+)"/)?.[1] ?? null,
  quiet_zone_modules: quietModules,
  decoded_equals_input: decoded === text,
  repeat_png_pixels_identical: PNG.sync.read(await bwipjs.toBuffer(options())).data.equals(data),
  call_changes_its_options: JSON.stringify(reused) !== JSON.stringify(options()),
  repeat_svg_identical: bwipjs.toSVG(options()) === svg,
};
if (quietModules < 4 || !result.decoded_equals_input || !result.repeat_png_pixels_identical || !result.repeat_svg_identical) { console.error(result, decoded); process.exit(1); }
writeFileSync("output/result.json", `${JSON.stringify(result, null, 2)}\n`);
