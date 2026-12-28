// Run the library on every site set and write what it says. judge.py decides whether it is right.
import { writeFileSync } from 'node:fs';
import { geoArea, geoContains } from 'd3-geo';
import { geoContour, geoVoronoi, type LonLat } from 'd3-geo-voronoi';
import { CITIES, EUROPE, IRELAND, type Site } from './cities.js';

const file = process.argv[2];
if (!file) throw new Error('usage: build.ts <output.json>');

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const round = (v: number): number => Math.round(v * 1e6) / 1e6;
const spread = (n: number): LonLat[] => Array.from({ length: n }, (_, i) => [
  round(((i * 137.50776405003785) % 360) - 180), round((Math.asin(1 - (2 * i + 1) / n) * 180) / Math.PI),
]);
const special = (): LonLat[] => {
  const points: LonLat[] = [];
  for (let lat = -90; lat <= 90; lat += 0.25) for (const lon of [-180, -179.999, -179.5, 179.5, 179.999, 180]) points.push([lon, lat]);
  for (let lon = -180; lon <= 180; lon += 5) for (const lat of [-90, -89.99, -89, -85, 85, 89, 89.99, 90]) points.push([lon, lat]);
  return points;
};

function run(sites: LonLat[], samples: LonLat[], fills: LonLat[]) {
  const voronoi = geoVoronoi<LonLat>(sites);
  const { features } = voronoi.polygons();
  const area = features.reduce((sum, f) => sum + (f.geometry ? geoArea(f.geometry) : 0), 0);
  return {
    sites,
    // The check the guide recommends: one cell a site, the whole sphere covered, each site inside its own cell only.
    selfCheck: features.length === sites.length && Math.abs(area - 4 * Math.PI) < 1e-6 &&
      sites.every((p, i) => features.every((f, j) => !!f.geometry && geoContains(f.geometry, p) === (i === j))),
    // Which cells d3-geo says each point is in: its fills use the same test.
    d3Cells: fills.map((p) => features.filter((f) => f.geometry && geoContains(f.geometry, p)).map((f) => sites.indexOf(f.properties.site))),
    cells: features.map((f) => ({
      site: sites.indexOf(f.properties.site),
      type: f.geometry?.type ?? null,
      ring: f.geometry?.type === 'Polygon' ? f.geometry.coordinates[0]! : null,
      d3Area: f.geometry ? geoArea(f.geometry) : null,
    })),
    triangles: voronoi.delaunay.triangles,
    found: samples.map(([lon, lat]) => voronoi.find(lon, lat) ?? null),
  };
}
const at = (sites: Site[]): LonLat[] => sites.map((s) => s.at);
const swap = (sites: LonLat[]): LonLat[] => sites.map(([lon, lat]) => [lat, lon]);

// The cities get every sample, other sets a fifth of them; d3's own containment test is slow and gets 2,000.
const next = random(20261228);
const shuffle = (n: number): number[] => {
  const list = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
};
const samples = [...spread(100_000), ...special()];
// find() starts from its last answer, so the order is shuffled to make it cross the globe between calls.
const picked = shuffle(samples.length).slice(0, samples.length / 5);
const fewer = picked.map((i) => samples[i]!);
const fills = samples.filter((_, i) => i % 50 === 0);
const cities = at(CITIES);
const dense: LonLat[] = Array.from({ length: 1000 }, () => [next() * 360 - 180, (Math.asin(next() * 2 - 1) * 180) / Math.PI]);
const order = shuffle(cities.length);
const around = (step: number, point: (a: number) => LonLat): LonLat[] => Array.from({ length: 360 / step }, (_, i) => point(i * step));

const sets: Record<string, LonLat[]> = {
  cities, dense, europe: at(EUROPE), ireland: at(IRELAND), shuffled: order.map((i) => cities[i]!), swapped: swap(cities),
  // awkward but legal inputs, recorded as traps
  one: cities.slice(0, 1), two: cities.slice(0, 2), three: cities.slice(0, 3), four: cities.slice(0, 4),
  equator: around(30, (a) => [a - 180, 0]),
  meridian: [[20, -60], [20, -10], [20, 35], [20, 80], [-160, 40], [-160, -30]],
  parallel: around(30, (a) => [a - 180, 50]),
  cubeCorners: [35.264389682754654, -35.264389682754654].flatMap((lat) => around(90, (a) => [a - 135, lat] as LonLat)),
  grid: [-60, -30, 0, 30, 60].flatMap((lat) => around(30, (a) => [a - 180, lat])),
  gridNudged: [-60, -30, 0, 30, 60].flatMap((lat, k) => around(30, (a) => [a - 180 + 0.01 * Math.sin(a + 3 * k), lat + 0.01 * Math.cos(2 * a + k)])),
  equatorNudged: around(30, (a) => [a - 180, a === 30 ? 0.01 : 0]),
  parallelNudged: around(30, (a) => [a - 180, a === 30 ? 50.01 : 50]),
  oppositePair: [[-6.3, 53.3], [173.7, -53.3]],
  townTwoKm: IRELAND.map((c) => [-6.3 + c.at[0] / 200, 53.3 + c.at[1] / 200]),
  streetTwoHundredMetres: IRELAND.map((c) => [-6.3 + c.at[0] / 2000, 53.3 + c.at[1] / 2000]),
  octahedron: [[0, 0], [90, 0], [180, 0], [-90, 0], [0, 90], [0, -90]],
  firstTwice: [...cities, [...cities[0]!] as LonLat],
  laterTwice: [...cities, [...cities[5]!] as LonLat],
  firstNearlyTwice: [...cities, [cities[0]![0] + 1e-7, cities[0]![1]]],
  firstAndTenMetresAway: [...cities, [cities[0]![0], cities[0]![1] + 1e-4]],
  antimeridianTwice: [...cities, [180, 10], [-180, 10]],
  poleTwice: [...cities, [0, 90], [90, 90]],
};
const results: Record<string, ReturnType<typeof run> | { sites: LonLat[]; error: string }> = {};
for (const [name, sites] of Object.entries(sets)) {
  try { results[name] = run(sites, name === 'cities' ? samples : fewer, name === 'dense' ? [] : fills); } catch (e) { results[name] = { sites, error: String(e) }; }
}

// A field that depends only on distance from an axis: the region above a threshold is a cap of known area.
const RAD = Math.PI / 180;
const capField = (axis: LonLat): [number, number, number][] => spread(4000).map(([lon, lat]) => [lon, lat,
  Math.sin(lat * RAD) * Math.sin(axis[1] * RAD) + Math.cos(lat * RAD) * Math.cos(axis[1] * RAD) * Math.cos((lon - axis[0]) * RAD)]);
const contours = ([['pole', [0, 90]], ['antimeridian', [180, 0]]] as [string, LonLat][]).map(([name, axis]) => {
  const shape = geoContour().contour(capField(axis), 0.8);
  return { name, axis, threshold: 0.8, d3Area: geoArea(shape), rings: shape.coordinates.length };
});

writeFileSync(file, JSON.stringify({ samples, picked, fewer, fills, order, sets: results, contours }));
