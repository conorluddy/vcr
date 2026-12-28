// Judges build.mjs output and h3-js itself with d3-geo and d3-polygon. Facts go to output/result.json, measurements to output/measured.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { geoArea, geoAzimuthalEqualArea, geoContains, geoEquirectangular, geoPath } from 'd3-geo';
import { polygonContains } from 'd3-polygon';
import * as h3 from 'h3-js';
import sharp from 'sharp';
import { CENTRE, MAP_RES, globalPoints, island, islandPoints, lagoon, onIsland, random } from './scene.mjs';

const read = (f) => readFileSync(`output/${f}`, 'utf8');
const d3Ring = (cell) => ({ type: 'Polygon', coordinates: [h3.cellToBoundary(cell, true).reverse()] });
const contains = (cell, p) => geoContains(d3Ring(cell), p);
const index = ([lng, lat], res) => h3.latLngToCell(lat, lng, res);
const allCells = (res) => h3.getRes0Cells().flatMap((c) => (res === 0 ? [c] : h3.cellToChildren(c, res)));
const tallyOf = (cells) => { const m = new Map(); for (const c of cells) m.set(c, (m.get(c) ?? 0) + 1); return m; };
const sameTally = (a, b) => a.size === b.size && [...a].every(([c, n]) => b.get(c) === n);
const sameSet = (a, b) => a.length === b.length && new Set([...a, ...b]).size === a.length;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

const points = islandPoints();
const world = globalPoints();
const result = { version: JSON.parse(readFileSync('node_modules/h3-js/package.json', 'utf8')).version };
const measured = { node: process.version, h3_js: result.version };

// 1. Membership: inside its own cell, outside every neighbour.
const inOwn = (ps, res, cellFor = index) => ps.filter((p) => contains(cellFor(p, res), p)).length;
const inNeighbour = (ps, res) => ps.filter((p) => { const c = index(p, res); return h3.gridDisk(c, 1).some((n) => n !== c && contains(n, p)); }).length;
result.membership = {
  island_points: points.length, island_inside_own_cell: inOwn(points, MAP_RES), island_inside_a_neighbour: inNeighbour(points, MAP_RES),
  global_points: world.length, global_inside_own_cell: inOwn(world, 3), global_inside_a_neighbour: inNeighbour(world, 3),
};

// 2. Tallies as drawn: an independent recount of every point against every drawn cell.
const drawn = new Map(JSON.parse(read('cells.json')));
const recount = new Map([...drawn.keys()].map((cell) => { const ring = d3Ring(cell); return [cell, points.filter((p) => geoContains(ring, p)).length]; }));
const nudged = new Map(drawn);
const [first, second] = [...drawn.keys()];
nudged.set(first, drawn.get(first) - 1).set(second, drawn.get(second) + 1);
result.tallies = {
  drawn_cells: drawn.size, sum: sum([...drawn.values()]), recount_matches: sameTally(drawn, recount),
  one_point_moved_is_rejected: !sameTally(nudged, recount),
};

// 3. The SVG itself: paths read back from the file, points projected separately.
const paths = new Map([...read('map.svg').matchAll(/data-cell="(\w+)" d="M([^"Z]+)Z"/g)].map(([, c, d]) => [c, d.split('L').map((xy) => xy.split(',').map(Number))]));
const project = geoAzimuthalEqualArea().rotate([-CENTRE[0], -CENTRE[1]]).scale(4100).translate([420, 370]);
result.svg = { paths: paths.size, points_inside_drawn_path: points.filter((p) => paths.has(index(p, MAP_RES)) && polygonContains(paths.get(index(p, MAP_RES)), project(p))).length };

// 4. Areas against d3-geo, over the whole globe at res 2.
const res2 = allCells(2);
const d3Areas = res2.map((c) => geoArea(d3Ring(c)));
const worst = Math.max(...res2.map((c, i) => Math.abs(h3.cellArea(c, 'rads2') / d3Areas[i] - 1)));
const globeError = Math.abs(sum(d3Areas) / (4 * Math.PI) - 1);
const hexAreas = d3Areas.filter((_, i) => !h3.isPentagon(res2[i]));
Object.assign(measured, { res2_largest_over_smallest_hexagon: Math.max(...hexAreas) / Math.min(...hexAreas), worst_relative_area_difference: worst, globe_area_relative_error: globeError, res2_largest_over_smallest_cell: Math.max(...d3Areas) / Math.min(...d3Areas) });
result.areas = { res2_cells: res2.length, agree_with_d3_to_1e_6: worst < 1e-6, sum_is_whole_globe_to_1e_9: globeError < 1e-9 };

// 5. Polygon fill against a planar centre-in-polygon test over every cell on the globe.
const centre = (c) => { const [lat, lng] = h3.cellToLatLng(c); return [lng, lat]; };
const res4 = allCells(4);
const byCentre = res4.filter((c) => onIsland(centre(c)));
const fill = h3.polygonToCells([island, lagoon], 4, true);
const noHole = h3.polygonToCells([island], 4, true);
const outline = h3.cellsToMultiPolygon(fill, true);
const outlineArea = geoArea({ type: 'MultiPolygon', coordinates: outline.map((poly) => poly.map((r) => r.slice().reverse())) });
const fillArea = sum(fill.map((c) => geoArea(d3Ring(c))));
const inFill = new Set(fill);
result.fill = {
  cells: fill.length, equals_centre_test: sameSet(fill, byCentre), without_lagoon_is_rejected: !sameSet(noHole, byCentre),
  outline_polygons: outline.length, outline_rings: sum(outline.map((p) => p.length)), outline_area_is_sum_of_cells: Math.abs(outlineArea / fillArea - 1) < 1e-6,
  points_on_island_in_cells_outside_fill: points.filter((p) => !inFill.has(index(p, 4))).length,
};
// The same rule on a wide box: straight lng/lat edges, not great circles.
const box = [[-60, 40], [0, 40], [0, 60], [-60, 60]];
const wide = h3.polygonToCells([box], 3, true);
const res3 = allCells(3);
result.wide_box = {
  cells: wide.length, equals_planar_test: sameSet(wide, res3.filter((c) => polygonContains(box, centre(c)))),
  cells_by_great_circle_edges: res3.filter((c) => geoContains({ type: 'Polygon', coordinates: [[...box, box[0]].reverse()] }, centre(c))).length,
};

// 6. Repeatability.
const rnd = random(99);
const shuffled = points.map((p) => [rnd(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
result.repeat = {
  second_process_identical: read('map.svg') === read('map-repeat.svg') && read('cells.json') === read('cells-repeat.json'),
  shuffled_points_same_tallies: sameTally(tallyOf(shuffled.map((p) => index(p, MAP_RES))), drawn),
};

// Trap: axis order. The wrong call must not throw, and check 1 must reject it.
const swapped = ([lng, lat], res) => h3.latLngToCell(lng, lat, res);
let outOfRange = 'accepted';
try { h3.latLngToCell(-140, 12, 4); } catch { outOfRange = 'throws'; }
result.trap_axis_order = { swapped_points_inside_own_cell: inOwn(points, MAP_RES, swapped), latitude_minus_140: outOfRange };

// Trap: winding.
const sample = index(CENTRE, MAP_RES);
const raw = geoArea({ type: 'Polygon', coordinates: [h3.cellToBoundary(sample, true)] });
result.trap_winding = { unreversed_ring_is_globe_minus_cell: Math.abs(raw + geoArea(d3Ring(sample)) - 4 * Math.PI) < 1e-9 };

// Trap: antimeridian.
const lngSpan = (c) => { const xs = h3.cellToBoundary(c, true).map(([x]) => x); return Math.max(...xs) - Math.min(...xs); };
const crossing = h3.gridDisk(h3.latLngToCell(10, 180, 3), 3).filter((c) => lngSpan(c) > 180);
const flat = geoPath(geoEquirectangular());
const acrossBox = [[170, -10], [-170, -10], [-170, 10], [170, 10]];
const unwrap = ([x, y]) => [x < 0 ? x + 360 : x, y];
const across = h3.polygonToCells([acrossBox], 3, true);
result.trap_antimeridian = {
  crossing_cells: crossing.length,
  areas_agree_with_d3: crossing.every((c) => Math.abs(h3.cellArea(c, 'rads2') / geoArea(d3Ring(c)) - 1) < 1e-6),
  d3_path_pieces_each: [...new Set(crossing.map((c) => flat(d3Ring(c)).split('M').length - 1))],
  box_cells: across.length,
  box_equals_unwrapped_planar_test: sameSet(across, res3.filter((c) => polygonContains(acrossBox.map(unwrap), unwrap(centre(c))))),
};

// Trap: pentagons, at an even and an odd resolution.
const jitter = random(5);
result.trap_pentagons = [3, 4].map((res) => {
  const pentagons = h3.getPentagons(res);
  const near = pentagons.flatMap((c) => Array.from({ length: 200 }, () => { const [x, y] = centre(c); return [x + (jitter() - 0.5) * 0.4, y + (jitter() - 0.5) * 0.4]; }));
  return {
    res, count: pentagons.length,
    by_scan: (res === 3 ? res3 : res4).filter((c) => h3.isPentagon(c)).length,
    neighbours: [...new Set(pentagons.map((c) => h3.gridDisk(c, 1).length - 1))],
    boundary_vertices: [...new Set(pentagons.map((c) => h3.cellToBoundary(c).length))],
    points: near.length, points_filed_in_a_pentagon: near.filter((p) => h3.isPentagon(index(p, res))).length, inside_own_cell: inOwn(near, res),
  };
});

// Trap: parent and child.
const direct = points.map((p) => index(p, 3));
const rolled = points.map((p) => h3.cellToParent(index(p, 4), 3));
const moved = points.filter((_, i) => direct[i] !== rolled[i]);
const [tDirect, tRolled] = [tallyOf(direct), tallyOf(rolled)];
const parent = h3.latLngToCell(CENTRE[1], CENTRE[0], 3);
const kids = h3.cellToChildren(parent, 4);
measured.children_area_over_parent = sum(kids.map((c) => geoArea(d3Ring(c)))) / geoArea(d3Ring(parent));
result.trap_parent_child = {
  points: points.length, filed_under_a_different_parent: moved.length,
  all_of_those_are_outside_the_drawn_parent: moved.every((p) => !contains(h3.cellToParent(index(p, 4), 3), p)),
  totals_equal: sum([...tDirect.values()]) === sum([...tRolled.values()]),
  coarse_cells_with_a_different_tally: [...new Set([...tDirect.keys(), ...tRolled.keys()])].filter((c) => tDirect.get(c) !== tRolled.get(c)).length,
  coarse_cells: new Set([...tDirect.keys(), ...tRolled.keys()]).size,
  children: kids.length, children_with_a_corner_outside_parent: kids.filter((c) => h3.cellToBoundary(c, true).some((v) => !contains(parent, v))).length,
};

writeFileSync('output/result.json', JSON.stringify(result, null, 2) + '\n');
writeFileSync('output/measured.json', JSON.stringify(measured, null, 2) + '\n');
await sharp('output/map.svg').png().toFile('output/map.png');

const failed = Object.entries({
  membership: result.membership.island_inside_own_cell === 3000 && result.membership.global_inside_own_cell === 2000 && result.membership.island_inside_a_neighbour + result.membership.global_inside_a_neighbour === 0,
  tallies: result.tallies.sum === 3000 && result.tallies.recount_matches && result.tallies.one_point_moved_is_rejected,
  svg: result.svg.paths === result.tallies.drawn_cells && result.svg.points_inside_drawn_path === 3000,
  areas: result.areas.res2_cells === 5882 && result.areas.agree_with_d3_to_1e_6 && result.areas.sum_is_whole_globe_to_1e_9,
  fill: result.fill.equals_centre_test && result.fill.without_lagoon_is_rejected && result.fill.outline_rings === 2 && result.fill.outline_area_is_sum_of_cells && result.wide_box.equals_planar_test,
  repeat: result.repeat.second_process_identical && result.repeat.shuffled_points_same_tallies,
  axis_order: result.trap_axis_order.swapped_points_inside_own_cell === 0,
  winding: result.trap_winding.unreversed_ring_is_globe_minus_cell,
  antimeridian: crossing.length > 0 && result.trap_antimeridian.areas_agree_with_d3 && result.trap_antimeridian.d3_path_pieces_each.join() === '2' && result.trap_antimeridian.box_equals_unwrapped_planar_test,
  pentagons: result.trap_pentagons.every((p) => p.count === 12 && p.by_scan === 12 && p.neighbours.join() === '5' && p.inside_own_cell === p.points),
  parent_child: moved.length > 0 && result.trap_parent_child.all_of_those_are_outside_the_drawn_parent && result.trap_parent_child.totals_equal,
}).filter(([, ok]) => !ok).map(([name]) => name);
if (failed.length) { console.error(JSON.stringify(result, null, 2)); console.error(`FAIL: ${failed.join(', ')}`); process.exit(1); }
