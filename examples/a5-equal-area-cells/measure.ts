// Measures a5-js against its headline claim: every cell at a resolution has the same area.
// Areas are computed here from each cell's outline, as solid angles on the unit sphere, not read from the library.
// Writes output/result.json (deterministic facts and named checks) and output/cells.svg (a picture to inspect).
import { mkdirSync, writeFileSync } from "node:fs";
import {
  cellArea, cellEdgeLengthAvg, cellToBoundary, cellToChildren, cellToLonLat, cellToParent, getNumCells, getNumChildren,
  getRes0Cells, getResolution, hexToU64, isValidCell, lonLatToCell, u64ToHex,
} from "a5-js";

// a5-js brands its angles (Degrees); a plain pair is the same data.
type LonLat = [number, number];
type A5LonLat = Parameters<typeof lonLatToCell>[0];
const toA5 = (point: LonLat): A5LonLat => point as unknown as A5LonLat;
const fromA5 = (point: A5LonLat): LonLat => [Number(point[0]), Number(point[1])];
type Vector3 = [number, number, number];

// === PREDECLARED (README "Plan, before running") ===

const SAMPLE_RESOLUTION = 5;
const SAMPLE_POINTS = 2000;
const SAMPLE_SEED = 7;
const FINE_SEGMENTS = 32;
const COARSE_SEGMENTS = 8;
const AREA_TOLERANCE = 0.001; // each cell within 0.1% of the sphere's area divided by the cell count
const SPREAD_TOLERANCE = 0.002; // (largest - smallest) / mean
const AUTHALIC_RADIUS_M = 6371007.2;
const DUBLIN: LonLat = [-6.26, 53.35];
const PICTURE_RESOLUTION = 2;
// Measurement constant, not a threshold: WGS84 first eccentricity, for the geodetic to authalic latitude conversion.
const WGS84_ECCENTRICITY = Math.sqrt(0.00669437999014);

// === MAIN ===

const sampledCells = uniqueCells(samplePoints(SAMPLE_POINTS, SAMPLE_SEED).map((point) => lonLatToCell(toA5(point), SAMPLE_RESOLUTION)));
const cellCount = getNumCells(SAMPLE_RESOLUTION);
const expectedSteradians = (4 * Math.PI) / cellCount;
const fineAreas = sampledCells.map((cell) => outlineSteradians(cell, FINE_SEGMENTS, toAuthalicVector));
const coarseAreas = sampledCells.map((cell) => outlineSteradians(cell, COARSE_SEGMENTS, toAuthalicVector));
// The same outlines with the returned latitude read as a latitude on a sphere: recorded, not a check.
const sphericalReadingAreas = sampledCells.map((cell) => outlineSteradians(cell, FINE_SEGMENTS, toVector));
const relativeErrors = fineAreas.map((area) => Math.abs(area - expectedSteradians) / expectedSteradians);
const mean = fineAreas.reduce((sum, area) => sum + area, 0) / fineAreas.length;
const spread = (Math.max(...fineAreas) - Math.min(...fineAreas)) / mean;

const sphereAreasM2 = Array.from({ length: 11 }, (_, resolution) => cellArea(resolution) * getNumCells(resolution));
const sphereAreaM2 = 4 * Math.PI * AUTHALIC_RADIUS_M ** 2;

const resolutionThree = getRes0Cells().flatMap((cell) => cellToChildren(cell, 3));
const dublinCell = lonLatToCell(toA5(DUBLIN), 7);
const swappedCell = lonLatToCell(toA5([DUBLIN[1], DUBLIN[0]]), 7);
const dublinOffsetM = greatCircleRadians(toVector(DUBLIN), toVector(fromA5(cellToLonLat(dublinCell)))) * AUTHALIC_RADIUS_M;

const checks = {
  sampled_cells_are_valid_at_resolution_5: sampledCells.every((cell) => isValidCell(cell) && getResolution(cell) === SAMPLE_RESOLUTION),
  at_least_1500_distinct_cells_sampled: sampledCells.length >= 1500,
  every_outline_area_within_0_1pct_of_equal_share: Math.max(...relativeErrors) <= AREA_TOLERANCE,
  area_spread_at_most_0_2pct: spread <= SPREAD_TOLERANCE,
  cell_area_times_count_is_constant_res_0_to_10: sphereAreasM2.every((area) => Math.abs(area - sphereAreasM2[0]!) / sphereAreasM2[0]! <= 1e-9),
  cell_area_times_count_is_earth_within_0_1pct: Math.abs(sphereAreasM2[0]! - sphereAreaM2) / sphereAreaM2 <= 0.001,
  centre_maps_back_to_its_cell: sampledCells.every((cell) => lonLatToCell(cellToLonLat(cell), SAMPLE_RESOLUTION) === cell),
  parent_lists_the_cell_among_its_children: sampledCells.every((cell) => {
    const parent = cellToParent(cell);
    const children = cellToChildren(parent);
    return getResolution(parent) === SAMPLE_RESOLUTION - 1 && children.includes(cell) && children.length === getNumChildren(SAMPLE_RESOLUTION - 1, SAMPLE_RESOLUTION);
  }),
  resolution_3_children_cover_every_cell_once: resolutionThree.length === getNumCells(3) && new Set(resolutionThree).size === resolutionThree.length,
  hex_ids_round_trip: sampledCells.every((cell) => hexToU64(u64ToHex(cell)) === cell),
  bigint_ids_are_rejected_by_json_stringify: throwsTypeError(() => JSON.stringify({ cell: dublinCell })),
  lon_lat_order_dublin_cell_is_near_dublin: dublinOffsetM <= 2 * cellEdgeLengthAvg(7),
  swapped_lat_lon_gives_a_different_cell: swappedCell !== dublinCell,
};

const result = {
  version: "1.0.0",
  sample: { resolution: SAMPLE_RESOLUTION, points: SAMPLE_POINTS, seed: SAMPLE_SEED, distinct_cells: sampledCells.length, cells_at_resolution: cellCount },
  outline_area: {
    expected_steradians: round(expectedSteradians, 12),
    max_relative_error_32_segments: round(Math.max(...relativeErrors), 9),
    spread_32_segments: round(spread, 9),
    max_relative_error_8_segments: round(Math.max(...coarseAreas.map((area) => Math.abs(area - expectedSteradians) / expectedSteradians)), 9),
    max_relative_error_if_latitude_read_as_spherical: round(Math.max(...sphericalReadingAreas.map((area) => Math.abs(area - expectedSteradians) / expectedSteradians)), 9),
  },
  library_area: { cell_area_m2_resolution_5: cellArea(SAMPLE_RESOLUTION), sphere_area_m2: sphereAreasM2[0], authalic_sphere_area_m2: sphereAreaM2 },
  cells_per_resolution: Array.from({ length: 6 }, (_, resolution) => getNumCells(resolution)),
  dublin: { cell_hex: u64ToHex(dublinCell), centre_offset_m: round(dublinOffsetM, 1), edge_length_avg_m: round(cellEdgeLengthAvg(7), 1), swapped_cell_hex: u64ToHex(swappedCell) },
  checks,
};

mkdirSync("output", { recursive: true });
writeFileSync("output/result.json", `${JSON.stringify(result, null, 2)}\n`);
writeFileSync("output/cells.svg", drawCells(PICTURE_RESOLUTION));
for (const [name, holds] of Object.entries(checks)) if (!holds) console.log(`KNOWN FAIL: ${name}`);

// === GEOMETRY ===

/** Solid angle of the cell's outline: a fan of spherical triangles from the cell centre (Van Oosterom and Strackee). */
function outlineSteradians(cell: bigint, segments: number, vectorOf: (point: LonLat) => Vector3): number {
  const centre = vectorOf(fromA5(cellToLonLat(cell)));
  const ring = cellToBoundary(cell, { closedRing: false, segments }).map((point) => vectorOf(fromA5(point)));
  let total = 0;
  for (let index = 0; index < ring.length; index++) {
    const from = ring[index]!;
    const to = ring[(index + 1) % ring.length]!;
    const numerator = dot(centre, cross(from, to));
    const denominator = 1 + dot(centre, from) + dot(from, to) + dot(to, centre);
    total += 2 * Math.atan2(numerator, denominator);
  }
  return Math.abs(total);
}

function toVector([lon, lat]: LonLat): Vector3 {
  const lambda = (lon * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
}

// a5-js returns WGS84 geodetic latitude; its cells are equal-area on the authalic sphere, the sphere with the
// ellipsoid's surface area. Closed form (Snyder 1987, eq. 3-11 and 3-12), written here independently of the library's series.
function authalicQ(sinPhi: number): number {
  const e = WGS84_ECCENTRICITY;
  return (1 - e * e) * (sinPhi / (1 - e * e * sinPhi * sinPhi) - (1 / (2 * e)) * Math.log((1 - e * sinPhi) / (1 + e * sinPhi)));
}
function toAuthalicVector([lon, lat]: LonLat): Vector3 {
  const sinBeta = Math.min(1, Math.max(-1, authalicQ(Math.sin((lat * Math.PI) / 180)) / authalicQ(1)));
  return toVector([lon, (Math.asin(sinBeta) * 180) / Math.PI]);
}

function greatCircleRadians(a: Vector3, b: Vector3): number {
  const [x, y, z] = cross(a, b);
  return Math.atan2(Math.hypot(x, y, z), dot(a, b));
}

function dot(a: Vector3, b: Vector3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vector3, b: Vector3): Vector3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

// === SAMPLING ===

/** Points uniform on the sphere from a seeded generator (mulberry32). */
function samplePoints(count: number, seed: number): LonLat[] {
  let state = seed >>> 0;
  const random = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: count }, (): LonLat => [360 * random() - 180, (Math.asin(2 * random() - 1) * 180) / Math.PI]);
}

function uniqueCells(cells: bigint[]): bigint[] {
  return [...new Set(cells)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function throwsTypeError(action: () => unknown): boolean {
  try {
    action();
    return false;
  } catch (error) {
    return error instanceof TypeError;
  }
}

function round(value: number, places: number): number {
  return Number(value.toFixed(places));
}

// === PICTURE ===

/** Every cell at one resolution on a plate carrée map, 4 px per degree. Cells that cross the antimeridian are left out. */
function drawCells(resolution: number): string {
  const cells = getRes0Cells().flatMap((cell) => cellToChildren(cell, resolution));
  const paths: string[] = [];
  let skipped = 0;
  for (const cell of cells) {
    const ring = cellToBoundary(cell, { closedRing: false, segments: 12 }).map(fromA5);
    const longitudes = ring.map(([lon]) => lon);
    if (Math.max(...longitudes) - Math.min(...longitudes) > 180) {
      skipped++;
      continue;
    }
    paths.push(`<path d="M ${ring.map(([lon, lat]) => `${((lon + 180) * 4).toFixed(1)} ${((90 - lat) * 4).toFixed(1)}`).join(" L ")} Z"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 720" width="1440" height="720"><rect width="1440" height="720" fill="#101828"/><g fill="#2a6bff" fill-opacity="0.25" stroke="#ffffff" stroke-width="1">${paths.join("")}</g><!-- ${cells.length} cells, ${skipped} crossing the antimeridian not drawn --></svg>\n`;
}
