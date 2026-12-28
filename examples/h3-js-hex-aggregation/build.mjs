// Points -> H3 tallies -> SVG. Usage: node build.mjs <map.svg> <cells.json>
import { writeFileSync } from 'node:fs';
import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
import * as h3 from 'h3-js';
import { CENTRE, MAP_RES, island, islandPoints, lagoon } from './scene.mjs';

const [svgFile, cellsFile] = process.argv.slice(2);
const points = islandPoints();
const tally = new Map();
for (const [lng, lat] of points) {
  const cell = h3.latLngToCell(lat, lng, MAP_RES);
  tally.set(cell, (tally.get(cell) ?? 0) + 1);
}
const cells = [...tally].sort(([a], [b]) => (a < b ? -1 : 1));

// GeoJSON rings from H3 are counterclockwise; d3-geo wants them clockwise.
const forD3 = (rings) => ({ type: 'Polygon', coordinates: rings.map((r) => r.slice().reverse()) });
const hexagon = (cell) => forD3([h3.cellToBoundary(cell, true)]);
const projection = (x, y, scale) => geoAzimuthalEqualArea().rotate([-CENTRE[0], -CENTRE[1]]).scale(scale).translate([x, y]);

const main = geoPath(projection(420, 370, 4100)).digits(6);
const ramp = ['#17324d', '#1f5673', '#2f8191', '#5fb0a0', '#b5d99c', '#f9f3a9'];
const breaks = [1, 3, 6, 12, 24, 48];
const colour = (n) => ramp[breaks.findLastIndex((b) => n >= b)];
const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720" font-family="sans-serif">`,
  `<rect width="1280" height="720" fill="#0b1622"/>`,
  `<text x="40" y="44" fill="#e8eef4" font-size="24">Synthetic points per H3 cell, resolution ${MAP_RES}</text>`];
for (const cell of h3.polygonToCells([island, lagoon], MAP_RES, true).sort()) {
  if (!tally.has(cell)) out.push(`<path class="empty" d="${main(hexagon(cell))}" fill="#122435" stroke="#0b1622"/>`);
}
for (const [cell, n] of cells) out.push(`<path data-cell="${cell}" d="${main(hexagon(cell))}" fill="${colour(n)}" stroke="#0b1622"/>`);
const close = (ring) => [...ring, ring[0]];
out.push(`<path d="${main({ type: 'MultiLineString', coordinates: [close(island), close(lagoon)] })}" fill="none" stroke="#ff8a5c" stroke-width="1.5"/>`);
out.push(`<rect x="600" y="676" width="20" height="20" fill="#122435" stroke="#5a6b7c"/><text x="626" y="692" fill="#e8eef4" font-size="16">0, in the fill</text>`);
breaks.forEach((b, i) => {
  const label = i === breaks.length - 1 ? `${b}+` : `${b}–${breaks[i + 1] - 1}`;
  out.push(`<rect x="${40 + i * 90}" y="676" width="20" height="20" fill="${ramp[i]}"/><text x="${66 + i * 90}" y="692" fill="#e8eef4" font-size="16">${label}</text>`);
});

// Inset: a parent cell over its children one and two resolutions down.
const parent = h3.latLngToCell(CENTRE[1], CENTRE[0], 2);
const [plat, plng] = h3.cellToLatLng(parent);
const inset = geoPath(geoAzimuthalEqualArea().rotate([-plng, -plat]).scale(5600).translate([1035, 370])).digits(6);
out.push(`<text x="830" y="140" fill="#e8eef4" font-size="18">One parent (outline) over its grandchildren</text>`);
for (const child of h3.cellToChildren(parent, 4)) out.push(`<path d="${inset(hexagon(child))}" fill="#2f8191" stroke="#0b1622"/>`);
out.push(`<path d="${inset(hexagon(parent))}" fill="none" stroke="#ff8a5c" stroke-width="3"/>`, `</svg>`);

writeFileSync(svgFile, out.join('\n') + '\n');
writeFileSync(cellsFile, JSON.stringify(cells) + '\n');
