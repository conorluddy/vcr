// Pure functions of an element set and a time. Shared by the browser scene and the checks.
import { eciToGeodetic, gstime, propagate, type SatRec, sgp4, twoline2satrec } from 'satellite.js';

export interface Elements {
  id: string;
  name: string;
  colour: string;
  trailMinutes: number;
  line1: string;
  line2: string;
}
/** Degrees and kilometres. */
export interface GroundPoint {
  lon: number;
  lat: number;
  height: number;
}

const DEG = 180 / Math.PI;
const checksum = (line: string): number =>
  [...line.slice(0, 68)].reduce((sum, c) => sum + (c === '-' ? 1 : c >= '0' && c <= '9' ? Number(c) : 0), 0) % 10;

/** The package accepts malformed text and answers with NaN or a wrong orbit, so check it first. */
export function loadTle(line1: string, line2: string): SatRec {
  for (const [line, first] of [[line1, '1'], [line2, '2']] as const) {
    if (line.length !== 69 || line[0] !== first) throw new Error(`TLE line ${first}: need 69 characters starting with ${first}`);
    if (checksum(line) !== Number(line[68])) throw new Error(`TLE line ${first}: bad checksum`);
  }
  if (line1.slice(2, 7) !== line2.slice(2, 7)) throw new Error('TLE lines are for different satellites');
  const satrec = twoline2satrec(line1, line2);
  const start = sgp4(satrec, 0);
  if (!start || !Number.isFinite(start.position.x)) throw new Error(`TLE does not propagate (error ${satrec.error})`);
  return satrec;
}

/** Milliseconds since 1970, UTC, of the element set's epoch. */
export const epochMs = (satrec: SatRec): number => Math.round((satrec.jdsatepoch - 2440587.5) * 86_400_000);

export function groundPoint(satrec: SatRec, ms: number): GroundPoint {
  const date = new Date(ms);
  const state = propagate(satrec, date);
  if (!state || !Number.isFinite(state.position.x)) throw new Error(`no position (error ${satrec.error})`);
  const { longitude, latitude, height } = eciToGeodetic(state.position, gstime(date));
  return { lon: longitude * DEG, lat: latitude * DEG, height };
}

export function groundTrack(satrec: SatRec, fromMs: number, toMs: number, stepMs = 60_000): GroundPoint[] {
  const points: GroundPoint[] = [];
  for (let ms = fromMs; ms < toMs; ms += stepMs) points.push(groundPoint(satrec, ms));
  points.push(groundPoint(satrec, toMs));
  return points;
}

/** Break a track where it crosses 180 degrees, ending both pieces on the map edge. */
export function splitAtAntimeridian(points: readonly GroundPoint[]): GroundPoint[][] {
  const pieces: GroundPoint[][] = [];
  let piece: GroundPoint[] = [];
  points.forEach((p, i) => {
    const before = points[i - 1];
    if (before && Math.abs(p.lon - before.lon) > 180) {
      const edge = before.lon > 0 ? 180 : -180;
      const unwrapped = p.lon + 2 * edge;
      const k = (edge - before.lon) / (unwrapped - before.lon);
      const mix = (a: number, b: number): number => a + (b - a) * k;
      const cut = { lat: mix(before.lat, p.lat), height: mix(before.height, p.height) };
      pieces.push([...piece, { lon: edge, ...cut }]);
      piece = [{ lon: -edge, ...cut }];
    }
    piece.push(p);
  });
  return [...pieces, piece];
}
