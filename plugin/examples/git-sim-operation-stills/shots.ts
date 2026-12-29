/** Draw the stills in Chromium at 1920x1080 and compare the after stills with git-sim's own PNG. */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";

const WIDTH = 1920;
const HEIGHT = 1080;
const CLEARLY_DIFFERENT = 64; // of 255, in any channel
const OPERATIONS = ["merge", "cherry-pick", "rebase", "reset"];
const STATES = ["before", "after"];
const FINDINGS = ["cherry-pick-conflict-after", "rebase-applied-after", "merge-long-after", "delete-branch"];

const pixels = (source: string | Buffer) => sharp(source).flatten({ background: "#fff" }).removeAlpha().raw().toBuffer();

interface Box { left: number; top: number; right: number; bottom: number }

/** Share of the frame that clearly differs, and the same count of pixels outside every text box. */
async function compare(left: string | Buffer, right: string | Buffer, texts: Box[]): Promise<{ share: number; shapePixels: number }> {
  const [a, b] = [await pixels(left), await pixels(right)];
  if (a.length !== WIDTH * HEIGHT * 3 || b.length !== a.length) throw new Error(`unexpected size: ${a.length} and ${b.length}`);
  let different = 0;
  let shapePixels = 0;
  for (let i = 0; i < a.length; i += 3) {
    const [red, green, blue] = [a[i]! - b[i]!, a[i + 1]! - b[i + 1]!, a[i + 2]! - b[i + 2]!];
    if (Math.max(Math.abs(red), Math.abs(green), Math.abs(blue)) <= CLEARLY_DIFFERENT) continue;
    different += 1;
    const [x, y] = [(i / 3) % WIDTH, Math.floor(i / 3 / WIDTH)];
    if (!texts.some((box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)) shapePixels += 1;
  }
  return { share: different / (WIDTH * HEIGHT), shapePixels };
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  const shoot = async (name: string): Promise<Buffer> => {
    // git-sim crops its SVG to the content; the full camera frame lines up with its PNG and never jumps between stills.
    const svg = readFileSync(`output/stills/${name}.svg`, "utf8")
      .replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, `viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}"`);
    await page.setContent(`<style>body{margin:0;background:#F6F8FA}svg{display:block}</style>${svg}`);
    const shot = await page.screenshot();
    writeFileSync(`output/stills/${name}.chromium.png`, shot);
    return shot;
  };
  const textBoxes = (): Promise<Box[]> => page.evaluate(() => [...document.querySelectorAll("text")].map((text) => {
    const box = text.getBoundingClientRect();
    return { left: box.left - 6, top: box.top - 6, right: box.right + 6, bottom: box.bottom + 6 };
  }));
  const shots = new Map<string, Buffer>();
  const texts = new Map<string, Box[]>();
  for (const name of [...OPERATIONS.flatMap((op) => STATES.map((state) => `${op}-${state}`)), ...FINDINGS]) {
    shots.set(name, await shoot(name));
    texts.set(name, await textBoxes());
  }

  const against: Record<string, Record<string, { share: number; shapePixels: number }>> = {};
  for (const op of OPERATIONS) {
    against[op] = {};
    for (const state of STATES) {
      const name = `${op}-${state}`;
      against[op][state] = await compare(`output/stills/${op}.png`, shots.get(name)!, texts.get(name)!);
    }
  }
  writeFileSync("output/pixels.json", JSON.stringify({ chromium: browser.version(), against }, null, 2) + "\n");

  const tile = { width: 640, height: 360 };
  const tiles = await Promise.all([...shots.values()].map((shot) => sharp(shot).resize(tile.width - 6, tile.height - 6).toBuffer()));
  await sharp({ create: { width: tile.width * 4, height: tile.height * 3, channels: 3, background: "#444" } })
    .composite(tiles.map((input, i) => ({ input, left: (i % 4) * tile.width + 3, top: Math.floor(i / 4) * tile.height + 3 })))
    .png().toFile("output/sheet.png");
} finally {
  await browser.close();
}
