// Inputs the library accepts and may get wrong. Facts only; nothing here is a pass or a fail.
import { writeFileSync } from 'node:fs';
import { geoArea, geoContains } from 'd3-geo';
import { geoVoronoi, type LonLat } from 'd3-geo-voronoi';
import { CITIES } from './cities.js';

const cities = CITIES.map((c) => c.at);
const attempt = (f: () => unknown): unknown => { try { return f() ?? 'undefined'; } catch (e) { return `throws ${(e as Error).name}: ${(e as Error).message}`; } };
const describe = (points: unknown[]): unknown => attempt(() => {
  const v = geoVoronoi<unknown>(points);
  const features = v.polygons().features;
  return { sites: points.length, cells: features.length, nullCells: features.filter((f) => !f.geometry).length,
    sphereAreas: Number((features.reduce((s, f) => s + (f.geometry ? geoArea(f.geometry) : 0), 0) / (4 * Math.PI)).toFixed(6)) };
});
const inserted = (bad: unknown): unknown[] => [cities[0], bad, ...cities.slice(1)];
const tokyo = CITIES.findIndex((c) => c.name === 'Tokyo');
const near: LonLat = [139, 36];
const named = (i: number | undefined): string => (i === undefined ? 'undefined' : CITIES[i]?.name ?? `index ${i}`);

const bad: Record<string, unknown> = {
  nan: [NaN, 10], null: [null, null], strings: ['12.5', '41.9'], empty: [], infinite: [Infinity, 0], latitude140: [35.7, 140], longitude540: [540, 10],
};
const invalid = Object.fromEntries(Object.entries(bad).map(([name, point]) => {
  const v = geoVoronoi<unknown>(inserted(point));
  const i = v.find(...near)!;
  return [name, { kept: v.valid.includes(point), findIndex: i, readFromInput: named(inserted(point).indexOf(inserted(point)[i]) - (i > 1 ? 1 : 0)),
    readFromValid: named(cities.indexOf(v.valid[i] as LonLat)) }];
}));

const v = geoVoronoi<LonLat>(cities);
const first = v.polygons().features[0]!.geometry as { type: 'Polygon'; coordinates: LonLat[][] };
const planarSigned = first.coordinates[0]!.reduce((s, p, i, r) => { const q = r[(i + 1) % r.length]!; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0);
const reversed = { type: 'Polygon' as const, coordinates: [first.coordinates[0]!.slice().reverse()] };

const reused = geoVoronoi<LonLat>(cities);
reused.find(0, -89);
const duplicateFirst = geoVoronoi<LonLat>([[...cities[0]!] as LonLat, ...cities]);

writeFileSync('output/traps.json', JSON.stringify({
  empty: describe([]),
  duplicateOfFirst: describe([...cities, [...cities[0]!]]),
  duplicateOfFirstFind: attempt(() => duplicateFirst.find(...near)),
  twiceAndAnother: attempt(() => geoVoronoi<LonLat>([cities[0]!, cities[0]!, cities[1]!]).find(...near)),
  threeCopies: describe([cities[0], cities[0], cities[0]]),
  invalid,
  radius: {
    nearestIs: named(v.find(...near)),
    none: named(v.find(...near)), zero: named(v.find(...near, 0)),
    fiveRadiansFromFarAway: named(v.find(-30, 0, 5)),
    fiveDegreesInRadiansFromFarAway: named(v.find(-30, 0, (5 * Math.PI) / 180)),
    fiveDegreesInRadiansNearTokyo: named(v.find(...near, (5 * Math.PI) / 180)),
    nanCoordinates: attempt(() => named(v.find(NaN, NaN))), tokyoIndex: tokyo,
  },
  findAfterSmallerData: attempt(() => reused(cities.slice(0, 5)).find(...near)),
  findAfterFreshInstance: named(geoVoronoi<LonLat>(cities.slice(0, 5)).find(...near)),
  winding: {
    firstCellRing: planarSigned < 0 ? 'clockwise' : 'counterclockwise',
    cellShareOfSphere: Number((geoArea(first) / (4 * Math.PI)).toFixed(3)), reversedShareOfSphere: Number((geoArea(reversed) / (4 * Math.PI)).toFixed(3)),
    reversedContainsItsCity: geoContains(reversed, cities[0]!),
  },
}, null, 2) + '\n');
