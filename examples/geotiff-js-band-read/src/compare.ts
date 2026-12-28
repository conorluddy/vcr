// Read one GeoTIFF with geotiff.js and compare every sample with the reference bytes. Used by Node and by the page.
import { fromArrayBuffer, type GeoTIFFImage, type Pool } from "geotiff";

export interface Case {
  id: string; group: string; width: number; height: number; bands: number; dtype: string;
  transform: [number, number, number, number, number, number]; bounds: number[];
  invalidCells: number; scale: number; offset: number;
}
export interface Peak { name: string; lon: number; lat: number; col: number; row: number; height: number }
export interface Manifest {
  writers: Record<string, string>; cases: Case[]; bbox: number[]; southBbox: number[];
  overviews: Array<{ width: number; height: number }>; peaks: Peak[];
}
export type Samples = Uint8Array | Uint16Array | Int16Array | Int32Array | Float32Array | Float64Array;

const CLASSES: Record<string, new (buffer: ArrayBuffer) => Samples> = {
  uint8: Uint8Array, uint16: Uint16Array, int16: Int16Array, int32: Int32Array, float32: Float32Array, float64: Float64Array,
};

/** Samples that differ, bit for bit except that any NaN equals any NaN; -1 for a wrong length or array class. */
export function differences(actual: ArrayLike<number>, expected: Samples): number {
  if (actual.constructor !== expected.constructor || actual.length !== expected.length) return -1;
  let count = 0;
  for (let i = 0; i < expected.length; i += 1) if (!Object.is(actual[i], expected[i])) count += 1;
  return count;
}

export function countWhere(band: ArrayLike<number>, test: (sample: number) => boolean): number {
  let count = 0;
  for (let i = 0; i < band.length; i += 1) if (test(band[i]!)) count += 1;
  return count;
}

export function referenceBands(item: Pick<Case, "dtype" | "bands">, bytes: ArrayBuffer): Samples[] {
  const all = new CLASSES[item.dtype]!(bytes);
  const size = all.length / item.bands;
  return Array.from({ length: item.bands }, (_, band) => all.slice(band * size, (band + 1) * size) as Samples);
}

export async function readBands(file: ArrayBuffer, pool?: Pool): Promise<ArrayLike<number>[]> {
  const image = await (await fromArrayBuffer(file)).getImage();
  return await image.readRasters(pool ? { pool } : {}) as unknown as ArrayLike<number>[];
}

/** Wrong samples over all bands. */
export async function wrongSamples(item: Case, file: ArrayBuffer, reference: ArrayBuffer, pool?: Pool): Promise<number> {
  const bands = await readBands(file, pool);
  const expected = referenceBands(item, reference);
  if (bands.length !== expected.length) return -1;
  const counts = expected.map((band, index) => differences(bands[index]!, band));
  return counts.includes(-1) ? -1 : counts.reduce((a, b) => a + b, 0);
}

/** Jobs each worker has taken: geotiff.js has no public counter, so this reads the pool's own. */
export async function workerJobs(pool: Pool): Promise<number[]> {
  const wrappers = await (pool as unknown as { workerWrappers: Promise<Array<{ jobIdCounter: number }>> }).workerWrappers;
  return wrappers.map((wrapper) => wrapper.jobIdCounter);
}

/** Outcome of a read that should reject. */
export async function rejection(read: () => Promise<unknown>): Promise<string> {
  try { await read(); } catch (error) { return `rejects: ${error instanceof Error ? error.message : String(error)}`; }
  return "returned values";
}

/** Outer corner of the first cell as GDAL reports it: allows for PixelIsPoint and a tiepoint away from cell 0,0. Unrotated files only. */
export function cornerOrigin(image: GeoTIFFImage): [number, number] {
  const [i, j, , x, y] = image.fileDirectory.getValue("ModelTiepoint") as unknown as [number, number, number, number, number];
  const [stepX, stepY] = image.getResolution() as [number, number];
  const half = image.getGeoKeys()?.["GTRasterTypeGeoKey"] === 2 ? 0.5 : 0;
  return [x - (i + half) * stepX, y - (j + half) * stepY];
}

/** Files whose samples geotiff.js 3.0.5 decodes wrongly without an error. */
export async function misread(tiff: { littleEndian: boolean }, image: GeoTIFFImage): Promise<boolean> {
  return !tiff.littleEndian && Number(await image.fileDirectory.loadValue("Predictor") ?? 1) !== 1;
}
