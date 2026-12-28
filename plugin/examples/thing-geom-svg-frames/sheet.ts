// output/sheet.png: six captured frames, then three failures drawn from the tool's own output.
import { join } from "node:path";
import { css, mix, oklch } from "@thi.ng/color";
import sharp from "sharp";
import { concaveClip, offsetPicture, splitSubject } from "./geometry.js";

const W = 426;
const H = 240;
const points = (ring: readonly ArrayLike<number>[], x: number, y: number, k: number): string => ring.map((p) => `${(x + p[0]! * k).toFixed(2)},${(y + p[1]! * k).toFixed(2)}`).join(" ");
const label = (value: string, y = 24): string => `<text x="12" y="${y}" font-family="sans-serif" font-size="14" fill="#111">${value}</text>`;
const panel = (body: string): Buffer => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#f4f4f1"/>${body}</svg>`);

export async function writeSheet(output: string, frames: number[]): Promise<void> {
  const offset = offsetPicture();
  const clip = (c: ReturnType<typeof concaveClip>, x: number): string =>
    `<polygon points="${points(c.clip, x, 60, 1.4)}" fill="#ddd"/><polygon points="${points(c.subject, x, 60, 1.4)}" fill="none" stroke="#777" stroke-dasharray="4 3"/>${c.clipper2.map((r) => `<polygon points="${points(r, x, 60, 1.4)}" fill="none" stroke="#1a7f37" stroke-width="6"/>`).join("")}${c.thing.map((r) => `<polygon points="${points(r, x, 60, 1.4)}" fill="#cf222e" fill-opacity=".45" stroke="#cf222e" stroke-width="2"/>`).join("")}`;
  const swatches = (pick: (t: number) => string, y: number): string => Array.from({ length: 13 }, (_, i) => `<rect x="${12 + i * 31}" y="${y}" width="31" height="50" fill="${pick(i / 12)}"/>`).join("");
  const failures = [
    panel(`${label("offset(square, 10): red is thi.ng, green is Clipper2")}<polygon points="${points(offset.clipper2, 140, 60, 1.4)}" fill="none" stroke="#1a7f37" stroke-width="2"/><polygon points="${points([[0, 0], [100, 0], [100, 100], [0, 100]], 140, 60, 1.4)}" fill="#ccc"/><polygon points="${points(offset.thing, 140, 60, 1.4)}" fill="none" stroke="#cf222e" stroke-width="2"/>`),
    panel(`${label("clipConvex: L-shaped clip; U cut in two (dashed input)")}${clip(concaveClip(), 25)}${clip(splitSubject(), 245)}`),
    panel(`${label("mix(oklch 350 to 20 degrees): goes the long way")}${swatches((t) => css(mix(oklch(), oklch(0.7, 0.12, 350 / 360), oklch(0.7, 0.12, 20 / 360), t)), 40)}${label("the same mix by CSS shorter hue", 134)}${swatches((t) => css(oklch(0.7, 0.12, ((350 + 30 * t) % 360) / 360)), 148)}`),
  ];
  const tiles = [
    ...(await Promise.all(frames.map((i) => sharp(join(output, "frames", `frame-${String(i).padStart(4, "0")}.png`)).resize(W, H).png().toBuffer()))),
    ...failures,
  ];
  await sharp({ create: { width: W * 3 + 8, height: H * 3 + 8, channels: 3, background: "#888" } })
    .composite(tiles.map((input, i) => ({ input, left: (i % 3) * (W + 4), top: Math.floor(i / 3) * (H + 4) })))
    .png().toFile(join(output, "sheet.png"));
}
