// Browser side: the relief scene (`window.__scene`) and the per-file comparison (`window.__verify`).
import { fromUrl, Pool, type RemoteSourceOptions } from "geotiff";
import { type Case, type Manifest, rejection, readBands, workerJobs, wrongSamples } from "./compare.js";

const query = new URLSearchParams(location.search);
const data = "/ranges/output/data";
const bytes = async (name: string): Promise<ArrayBuffer> => (await fetch(`${data}/${name}`)).arrayBuffer();
const manifest = await (await fetch(`${data}/manifest.json`)).json() as Manifest;

const canvas = document.querySelector("canvas")!;
const context = canvas.getContext("2d")!;
const tiff = await fromUrl(`${data}/relief-cog.tif`, { blockSize: 65536 } as RemoteSourceOptions); // read by the library, missing from its types
const image = await tiff.getImage();
const nodata = image.getGDALNoData();
const heights = (await image.readRasters())[0] as Int16Array;
const [width, height] = [image.getWidth(), image.getHeight()];
const [originX, originY] = image.getOrigin() as [number, number];
const [stepX, stepY] = image.getResolution() as [number, number];
const cell = canvas.width / width;

const RAMP: Array<[number, number, number, number]> = [
  [0, 74, 112, 86], [200, 118, 142, 92], [450, 176, 160, 104], [750, 150, 112, 84], [1000, 168, 156, 150], [1210, 250, 250, 250],
];
function tint(metres: number): [number, number, number] {
  const upper = Math.max(1, RAMP.findIndex((stop) => stop[0] >= metres));
  const [low, high] = [RAMP[upper - 1]!, RAMP[upper]!];
  const mix = Math.min(1, Math.max(0, (metres - low[0]) / (high[0] - low[0])));
  return [1, 2, 3].map((i) => low[i]! + (high[i]! - low[i]!) * mix) as [number, number, number];
}
const at = (column: number, row: number): number => {
  const value = heights[Math.min(height - 1, Math.max(0, row)) * width + Math.min(width - 1, Math.max(0, column))]!;
  return value === nodata ? 0 : value;
};

function draw(): void {
  const packed = query.has("heights"); // red and green carry the height, for the check; blue marks land
  const pixels = context.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y += 1) {
    const drawnRow = Math.floor(y / cell);
    const row = query.has("flip") ? height - 1 - drawnRow : drawnRow; // `flip` is the wrong-input control
    for (let x = 0; x < canvas.width; x += 1) {
      const column = Math.floor(x / cell);
      const value = heights[row * width + column]!;
      let colour: [number, number, number] = packed ? [0, 0, 0] : [34, 58, 84];
      if (value !== nodata && packed) colour = [(value & 0xffff) >> 8, value & 255, 255];
      else if (value !== nodata) {
        const slopeX = (at(column + 1, row) - at(column - 1, row)) / 40;
        const slopeY = (at(column, row + 1) - at(column, row - 1)) / 40;
        const light = (0.9 + 0.55 * slopeX + 0.55 * slopeY) / Math.hypot(1, slopeX, slopeY); // from the north-west
        colour = tint(value).map((c) => c * (0.35 + 0.75 * Math.min(1.1, Math.max(0, light)))) as [number, number, number];
      }
      pixels.data.set([...colour, 255], (y * canvas.width + x) * 4);
    }
  }
  context.putImageData(pixels, 0, 0);
  if (packed) return;
  context.font = "600 20px sans-serif";
  for (const peak of manifest.peaks) {
    // Longitude and latitude to canvas pixels, using only what geotiff.js reports.
    const x = ((peak.lon - originX) / stepX) * cell;
    const y = ((peak.lat - originY) / stepY) * cell;
    context.strokeStyle = "rgb(255,0,200)";
    context.lineWidth = 3;
    context.strokeRect(x - 11, y - 11, 22, 22);
    const label = `${peak.name} ${at(Math.floor(x / cell), Math.floor(y / cell))} m`;
    context.lineWidth = 4;
    context.strokeStyle = "rgb(20,24,30)";
    context.strokeText(label, x + 20, y + 7);
    context.fillStyle = "rgb(255,255,255)";
    context.fillText(label, x + 20, y + 7);
  }
}

async function verify() {
  const load = async (item: Case) => ({ item, file: await bytes(`${item.id}.tif`), reference: await bytes(`${item.id}.bin`) });
  const loaded = await Promise.all(manifest.cases.map(load));
  const pool = new Pool(2);
  const single: Record<string, number> = {};
  for (const { item, file, reference } of loaded) single[item.id] = await wrongSamples(item, file, reference);
  const pooled = Object.fromEntries(await Promise.all(loaded.map(async ({ item, file, reference }) =>
    [item.id, await wrongSamples(item, file, reference, pool)] as const)));
  const damaged = await bytes("damaged.tif");
  const result = {
    single, pooled, jobs: await workerJobs(pool),
    damaged: { single: await rejection(() => readBands(damaged)), pooled: await rejection(() => readBands(damaged, pool)) },
  };
  await pool.destroy();
  return result;
}
export type PageResult = Awaited<ReturnType<typeof verify>>;

Object.assign(window, { __verify: verify, __scene: { duration: 1 / 30, seek: draw } });
