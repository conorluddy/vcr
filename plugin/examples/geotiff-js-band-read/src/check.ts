import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { captureSceneFrame, openScenePage } from "@vcr/capture";
import { build } from "esbuild";
import { type GeoTIFF, fromFile, fromUrl, Pool } from "geotiff";
import sharp from "sharp";
import { type Case, cornerOrigin, countWhere, differences, type Manifest, misread, readBands, referenceBands, rejection, type Samples, workerJobs, wrongSamples } from "./compare.js";
import type { PageResult } from "./page.js";
import { serve } from "./server.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = `${root}/output/data`;
const bytes = (name: string): ArrayBuffer => new Uint8Array(readFileSync(`${dataDir}/${name}`)).buffer;
const manifest = JSON.parse(readFileSync(`${dataDir}/manifest.json`, "utf8")) as Manifest;
const { cases } = manifest;
const caseOf = (id: string): Case => cases.find((item) => item.id === id)!;
const open = (id: string): Promise<GeoTIFF> => fromFile(`${dataDir}/${id}.tif`);
const bandsOf = (raster: unknown): Samples[] => raster as Samples[];
const int16 = (name: string): Int16Array => new Int16Array(bytes(name));
const rounded = (value: number): number => Math.round(1000 * value) / 1000;
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const observed: Record<string, unknown> = {};
const checks: Record<string, boolean> = {};

// 1, 2: every sample.
const single: Record<string, number> = {};
for (const item of cases) {
  const tiff = await open(item.id);
  const bands = bandsOf(await (await tiff.getImage()).readRasters());
  await tiff.close();
  single[item.id] = referenceBands(item, bytes(`${item.id}.bin`)).reduce((sum, band, i) => sum + differences(bands[i]!, band), 0);
}
const group = (name: string): Case[] => cases.filter((item) => item.group === name);
const isBad = (item: Case): boolean => item.group === "bigEndianPredictor";
checks["layouts"] = cases.filter((item) => !isBad(item)).every((item) => single[item.id] === 0);
checks["bigEndianPredictor"] = group("bigEndianPredictor").every((item) => single[item.id] === 0);
observed["samplesCompared"] = cases.reduce((sum, item) => sum + item.width * item.height * item.bands, 0);
observed["filesCompared"] = cases.length;
observed["wrongSamples"] = Object.fromEntries(Object.entries(single).filter(([, wrong]) => wrong !== 0)
  .map(([id, wrong]) => [id, `${Math.round(100 * wrong / (caseOf(id).width * caseOf(id).height))}% wrong`]));

// 3, 4: placement, as error in cells.
const placement: Record<string, number> = {};
for (const item of [...group("placement"), ...group("pixelIsPoint")]) {
  const box = (await (await open(item.id)).getImage()).getBoundingBox();
  placement[item.id] = rounded(Math.max(...box.map((edge, i) => Math.abs(edge - item.bounds[i]!) / 0.01)));
}
observed["boundsErrorInCells"] = placement;
checks["placement"] = group("placement").every((item) => placement[item.id]! < 0.01);
checks["pixelIsPoint"] = placement["place-pixel-is-point"]! < 0.01;

// Workarounds the guide gives, added after the first run.
{
  const flagged: string[] = [];
  for (const item of cases) {
    const tiff = await open(item.id);
    if (await misread(tiff, await tiff.getImage())) flagged.push(item.id);
    await tiff.close();
  }
  const corrected: Record<string, number> = {};
  for (const id of ["place-north-up", "place-tiepoint-at-centre", "place-pixel-is-point"]) {
    const [x, y] = cornerOrigin(await (await open(id)).getImage());
    corrected[id] = rounded(Math.max(Math.abs(x - caseOf(id).transform[2]), Math.abs(y - caseOf(id).transform[5])) / 0.01);
  }
  observed["workarounds"] = { misreadFlagsOnlyTheWrongFiles: same(flagged, Object.keys(single).filter((id) => single[id] !== 0)), cornerOriginErrorInCells: corrected };
  checks["workarounds"] = same(flagged, Object.keys(single).filter((id) => single[id] !== 0)) && Object.values(corrected).every((error) => error < 0.01);
}

// 5: nodata.
const nodata: Record<string, unknown> = {};
checks["nodata"] = true;
for (const item of group("nodata")) {
  const image = await (await open(item.id)).getImage();
  const value = image.getGDALNoData()!;
  const band = bandsOf(await image.readRasters())[0]!;
  const found = countWhere(band, (sample) => Number.isNaN(value) ? Number.isNaN(sample) : sample === value);
  nodata[item.id] = { gdalInvalidCells: item.invalidCells, equalToGetGDALNoData: found, equalToFround: countWhere(band, (sample) => Object.is(sample, Math.fround(value))) };
  checks["nodata"] &&= found === item.invalidCells;
}
observed["nodata"] = nodata;

// 6: scale and offset.
{
  const item = caseOf("scale-i16");
  const image = await (await open(item.id)).getImage();
  const forBand = await image.getGDALMetadata(0);
  observed["scaleOffset"] = { readRastersAppliesIt: single[item.id] !== 0, metadataForBand0: forBand, metadataWithoutBand: await image.getGDALMetadata() };
  checks["scaleOffset"] = Number(forBand?.["SCALE"]) === item.scale && Number(forBand?.["OFFSET"]) === item.offset;
}

// 7 and the traps on one north-up file.
const plain = await open("place-north-up");
const plainImage = await plain.getImage();
const plainBand = int16("place-north-up.bin");
const { width: W, height: H } = caseOf("place-north-up");
const read = async (options: Parameters<typeof plainImage.readRasters>[0]) => bandsOf(await plainImage.readRasters(options))[0]!;
const viaBbox = async (tiff: GeoTIFF, options: Parameters<GeoTIFF["readRasters"]>[0]) => await tiff.readRasters(options) as unknown as Samples[] & { width: number; height: number };
checks["windows"] = differences(await read({ window: [50, 30, 140, 100] }), int16("window.bin")) === 0
  && differences((await viaBbox(plain, { bbox: manifest.bbox }))[0]!, int16("window-bbox.bin")) === 0;

const traps: Record<string, unknown> = {};
{
  const both = await read({ width: 50, height: 39 });
  const pick = (index: (out: number, ratio: number, size: number) => number): Int16Array => Int16Array.from({ length: 50 * 39 }, (_, i) =>
    plainBand[index(Math.floor(i / 50), H / 39, H) * W + index(i % 50, W / 50, W)]!);
  traps["widthAndHeight"] = {
    equalsGdalNearest: differences(both, int16("resampled.bin")) === 0,
    gdalPicksCellCentres: differences(int16("resampled.bin"), pick((out, ratio) => Math.floor((out + 0.5) * ratio))) === 0,
    geotiffPicksRoundedTopLeft: differences(both, pick((out, ratio, size) => Math.min(Math.round(out * ratio), size - 1))) === 0,
  };
  const one = await plainImage.readRasters({ width: 50 }) as unknown as Samples[] & { width: number; height: number };
  traps["widthOnly"] = { samplesReturned: one[0]!.length, reports: [one.width, one.height] };
  const ignored = await plainImage.readRasters({ bbox: manifest.bbox } as never) as unknown as { width: number; height: number };
  traps["bboxOnImage"] = { reports: [ignored.width, ignored.height], fullSize: [W, H] };
  const rowFirst = await plainImage.readRasters({ window: [30, 50, 100, 140] }) as unknown as Samples[] & { width: number; height: number };
  traps["rowFirstWindow"] = { accepted: true, asked: [90, 70], got: [rowFirst.width, rowFirst.height] };

  const holed = await open("nodata-i16");
  const [west, , , north] = caseOf("nodata-i16").bounds as [number, number, number, number];
  const beyond = { bbox: [west - 0.1, north - 0.1, west + 0.1, north + 0.1] };
  const zeros = (await viaBbox(holed, beyond))[0]!;
  const filled = (await viaBbox(holed, { ...beyond, fillValue: -32768 }))[0]!;
  traps["bboxPastTheEdge"] = { cellsRead: zeros.length, outsideFile: 300, nodataCells: countWhere(zeros, (sample) => sample === -32768), nodataCellsWithFillValue: countWhere(filled, (sample) => sample === -32768) };
  const smooth = bandsOf(await (await holed.getImage()).readRasters({ width: W * 2, height: H * 2, resampleMethod: "bilinear" }))[0]!;
  const lowest = Math.min(...int16("nodata-i16.bin").filter((sample) => sample !== -32768));
  traps["bilinearOverNodata"] = { inventedCells: countWhere(smooth, (sample) => sample > -32768 && sample < lowest - 1) > 0 };

  const south = await open("place-south-up");
  const southRead = await viaBbox(south, { bbox: manifest.southBbox });
  traps["southUpBbox"] = { equalsGdal: differences(southRead[0]!, int16("window-south.bin")) === 0, size: [southRead.width, southRead.height], allZero: southRead[0]!.every((sample) => sample === 0) };
}

// 8: ranges.
const server = await serve(root);
const cog = `${server.url}/ranges/output/data/relief-cog.tif`;
const relief = int16("relief-cog.bin");
{
  const fileBytes = bytes("relief-cog.tif").byteLength;
  const tiff = await fromUrl(cog);
  const full = differences(bandsOf(await (await tiff.getImage()).readRasters())[0]!, relief);
  const whole = server.take();
  const levels: number[] = [];
  for (const [index] of manifest.overviews.entries()) {
    levels.push(differences(bandsOf(await (await tiff.getImage(index + 1)).readRasters())[0]!, int16(`relief-overview-${index}.bin`)));
  }
  server.take();
  const windowed = await fromUrl(cog);
  const part = bandsOf(await (await windowed.getImage()).readRasters({ window: [128, 128, 256, 256] }))[0]!;
  const oneTile = server.take();
  const expected = Int16Array.from({ length: 128 * 128 }, (_, i) => relief[(128 + Math.floor(i / 128)) * 640 + 128 + (i % 128)]!);
  checks["httpRange"] = full === 0 && levels.every((wrong) => wrong === 0) && differences(part, expected) === 0 && oneTile.bytes < fileBytes / 4;
  observed["httpRange"] = { imagesInFile: await tiff.getImageCount(), overviewsChecked: levels.length, oneTileUnderAQuarterOfTheFile: oneTile.bytes < fileBytes / 4 };

  const choose = async (width: number, height: number): Promise<string> => {
    const got = bandsOf(await tiff.readRasters({ width, height }))[0]!;
    const every = (step: number, source: Int16Array, sourceWidth: number): Int16Array => Int16Array.from({ length: width * height }, (_, i) =>
      source[Math.floor(i / width) * step * sourceWidth + (i % width) * step]!);
    if (differences(got, int16("relief-overview-1.bin")) === 0) return "the 160x90 overview";
    if (differences(got, every(2, int16("relief-overview-0.bin"), 320)) === 0) return "every second cell of the 320x180 overview";
    return "something else";
  };
  traps["askForExactOverviewSize"] = { asked: [160, 90], got: await choose(160, 90) };

  const plainUrl = cog.replace("/ranges/", "/plain/");
  const equalsReference = async (options: Parameters<typeof fromUrl>[1]): Promise<string> => {
    let wrong = -1;
    const outcome = await rejection(async () => { wrong = differences(bandsOf(await (await (await fromUrl(plainUrl, options)).getImage()).readRasters())[0]!, relief); });
    return outcome === "returned values" ? (wrong === 0 ? "right values" : "wrong values") : outcome;
  };
  traps["serverIgnoresRange"] = {
    default: await equalsReference({}),
    allowFullFile: await equalsReference({ allowFullFile: true }),
    allowFullFileAndBlockSize: await equalsReference({ allowFullFile: true, blockSize: 65536 } as never),
  };
  writeFileSync(`${root}/output/http.json`, JSON.stringify({ fileBytes, whole, oneTile }, null, 2));
}
observed["traps"] = traps;

// 9: worker pool in Node.
{
  const pool = new Pool(2);
  const oneByOne: Record<string, number> = {};
  for (const item of cases) oneByOne[item.id] = await wrongSamples(item, bytes(`${item.id}.tif`), bytes(`${item.id}.bin`), pool);
  const together = Object.fromEntries(await Promise.all(cases.map(async (item) =>
    [item.id, await wrongSamples(item, bytes(`${item.id}.tif`), bytes(`${item.id}.bin`), pool)] as const)));
  // Files that are read wrongly must be wrong in the same way, so compare those reads with each other as well.
  let differ = 0;
  for (const item of cases) {
    const [a, b] = [await readBands(bytes(`${item.id}.tif`)), await readBands(bytes(`${item.id}.tif`), pool)];
    differ += a.reduce((sum, band, i) => sum + Math.abs(differences(b[i]!, band as Samples)), 0);
  }
  const jobs = await workerJobs(pool);
  const damaged = { single: await rejection(() => readBands(bytes("damaged.tif"))), pooled: await rejection(() => readBands(bytes("damaged.tif"), pool)) };
  await pool.destroy();
  observed["pool"] = { samplesDifferentFromSingleThread: differ, bothWorkersUsed: jobs.length === 2 && jobs.every((count) => count > 0), damaged };
  checks["pool"] = differ === 0 && same(oneByOne, single) && same(together, single) && jobs.every((count) => count > 0)
    && damaged.single.startsWith("rejects") && damaged.pooled.startsWith("rejects");
}

// 12: no decoder, no typed array.
{
  const outcome = async (id: string): Promise<string> => rejection(async () => (await (await open(id)).getImage()).readRasters());
  const unsupported = { lzma: await outcome("unsupported-lzma"), int64: await outcome("unsupported-int64") };
  observed["unsupported"] = unsupported;
  checks["unsupported"] = Object.values(unsupported).every((text) => text.startsWith("rejects"));
}

// 10, 11: Chromium.
await build({ entryPoints: [`${root}/src/page.ts`], outfile: `${root}/output/page.js`, bundle: true, format: "esm", target: "es2022", logLevel: "error" });
mkdirSync(`${root}/output/stills`, { recursive: true });
const stills: Record<string, Buffer> = {};
let page!: PageResult;
let chromium = "";
for (const [name, query] of [["relief", ""], ["heights", "?heights"], ["flipped", "?heights&flip"]] as const) {
  const scene = await openScenePage({ sceneUrl: `${server.url}/ranges/scene.html${query}`, width: 1280, height: 720 });
  try {
    stills[name] = await captureSceneFrame(scene, 0, 30);
    writeFileSync(`${root}/output/stills/${name}.png`, stills[name]!);
    if (name === "relief") {
      chromium = scene.page.context().browser()!.version();
      page = await scene.page.evaluate(() => (window as unknown as { __verify: () => Promise<PageResult> }).__verify());
    }
  } finally { await scene.close(); }
}
server.close();
checks["chromium"] = same(page.single, single) && same(page.pooled, single) && page.jobs.every((count) => count > 0)
  && page.damaged.single.startsWith("rejects") && page.damaged.pooled.startsWith("rejects");
observed["chromium"] = { filesWithSameResultAsNode: cases.filter((item) => page.single[item.id] === single[item.id] && page.pooled[item.id] === single[item.id]).length, damaged: page.damaged };

const decode = async (png: Buffer) => (await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
/** Screenshot pixels whose packed height or land flag differs from the reference, and peaks that sit elsewhere. */
async function judge(png: Buffer): Promise<{ wrongPixels: number; peaksInPlace: number }> {
  const rgb = await decode(png);
  const drawn = (x: number, y: number): number => rgb[(y * 1280 + x) * 3 + 2] === 255 ? ((rgb[(y * 1280 + x) * 3]! * 256 + rgb[(y * 1280 + x) * 3 + 1]!) << 16) >> 16 : -32768;
  let wrongPixels = 0;
  for (let y = 0; y < 720; y += 1) for (let x = 0; x < 1280; x += 1) {
    if (drawn(x, y) !== relief[Math.floor(y / 2) * 640 + Math.floor(x / 2)]) wrongPixels += 1;
  }
  const peaksInPlace = manifest.peaks.filter((peak) => {
    let best = { value: -Infinity, x: 0, y: 0 };
    for (let y = peak.row * 2 - 28; y < peak.row * 2 + 30; y += 1) for (let x = peak.col * 2 - 28; x < peak.col * 2 + 30; x += 1) {
      if (drawn(x, y) > best.value) best = { value: drawn(x, y), x, y };
    }
    return best.value === peak.height && best.x === peak.col * 2 && best.y === peak.row * 2;
  }).length;
  return { wrongPixels, peaksInPlace };
}
const upright = await judge(stills["heights"]!);
const rgb = await decode(stills["relief"]!);
const markersInPlace = manifest.peaks.filter((peak) => {
  let [count, sumX, sumY] = [0, 0, 0];
  for (let y = peak.row * 2 - 16; y < peak.row * 2 + 18; y += 1) for (let x = peak.col * 2 - 16; x < peak.col * 2 + 18; x += 1) {
    const i = (y * 1280 + x) * 3;
    if (rgb[i] === 255 && rgb[i + 1] === 0 && rgb[i + 2] === 200) { count += 1; sumX += x; sumY += y; }
  }
  return count > 100 && Math.abs(sumX / count - (peak.col * 2 + 0.5)) <= 0.5 && Math.abs(sumY / count - (peak.row * 2 + 0.5)) <= 0.5;
}).length;
observed["still"] = { ...upright, markersInPlace, peaks: manifest.peaks.map(({ name, col, row, height }) => `${name} ${height} m at ${col * 2},${row * 2}`) };
checks["still"] = upright.wrongPixels === 0 && upright.peaksInPlace === 5 && markersInPlace === 5;

// Wrong-input controls.
const altered = bytes("tile-i16-deflate-p2.bin");
new Int16Array(altered)[12345]! += 1;
const flipped = await judge(stills["flipped"]!);
observed["controls"] = { oneSampleChanged: await wrongSamples(caseOf("tile-i16-deflate-p2"), bytes("tile-i16-deflate-p2.tif"), altered), flippedReliefPeaksInPlace: flipped.peaksInPlace };
const controlsCaught = same(observed["controls"], { oneSampleChanged: 1, flippedReliefPeaksInPlace: 0 }) && flipped.wrongPixels > 0;

const version = (JSON.parse(readFileSync(`${root}/node_modules/geotiff/package.json`, "utf8")) as { version: string }).version;
const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
writeFileSync(`${root}/output/environment.json`, JSON.stringify({ chromium, node: process.version, ...manifest.writers, flipped }, null, 2));
writeFileSync(`${root}/output/summary.json`, `${JSON.stringify({ geotiff: version, checks, failed, controlsCaught, observed }, null, 2)}\n`);
