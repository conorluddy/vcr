// pureimage side of the comparison: fonts, test images and raw pixels.
import { registerFont, make, Path2D } from "pureimage";
import { createRequire } from "node:module";
import { SEQUENCE, FRAMES, drawFrame } from "./cases.mjs";

const require = createRequire(import.meta.url);
export const fontFile = (weight) => require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff`);
export const kernedFontFile = require.resolve("@fontsource/noto-sans-jp/files/noto-sans-jp-latin-400-normal.woff");
registerFont(fontFile(400), "Inter").loadSync();
registerFont(kernedFontFile, "Kerned").loadSync();

/** RGBA test images as plain byte arrays, so both sides start from the same bytes. */
export function images() {
  const image = (size, pixel) => {
    const data = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.push(...pixel(x, y));
    return { size, data };
  };
  const sprite = (x, y) => ((x >> 2) + (y >> 2)) % 2 ? [x * 16, y * 16, 90] : [250, 240 - x * 8, y * 12];
  return {
    sprite: image(16, (x, y) => [...sprite(x, y), 255]),
    ghost: image(16, (x, y) => [...sprite(x, y), x * 17]),
    stripes: image(74, (x) => (x % 2 ? [0, 0, 0, 255] : [255, 255, 255, 255])),
  };
}

const resources = Object.fromEntries(Object.entries(images()).map(([name, { size, data }]) => {
  const bitmap = make(size, size);
  bitmap.data.set(data);
  return [name, bitmap];
}));
resources.Path2D = Path2D;

export function render(draw, { width, height, raw = false }) {
  const bitmap = make(width, height);
  const ctx = bitmap.getContext("2d");
  if (!raw) ctx.clearRect(0, 0, width, height); // a new pureimage bitmap is opaque black
  draw(ctx, resources);
  return bitmap;
}
/** Draws at `factor` times the size and averages each block (premultiplied): pure JavaScript antialiasing in both directions. */
export function supersample(draw, { width, height }, factor = 4) {
  const large = render((c, r) => { c.scale(factor, factor); draw(c, r); }, { width: width * factor, height: height * factor }).data;
  const small = make(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sum = [0, 0, 0, 0];
    for (let j = 0; j < factor; j++) for (let i = 0; i < factor; i++) {
      const at = ((y * factor + j) * width * factor + x * factor + i) * 4;
      for (let k = 0; k < 3; k++) sum[k] += large[at + k] * large[at + 3];
      sum[3] += large[at + 3];
    }
    const to = (y * width + x) * 4;
    for (let k = 0; k < 3; k++) small.data[to + k] = sum[3] ? Math.round(sum[k] / sum[3]) : 0;
    small.data[to + 3] = Math.round(sum[3] / factor ** 2);
  }
  return small;
}
export const renderFrame = (frame) => render((c, r) => drawFrame(c, r, frame), SEQUENCE);
export { FRAMES, SEQUENCE };
