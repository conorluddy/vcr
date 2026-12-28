// Fill cells with one exact colour per city for judge.py, then draw the contact sheet.
import { readFileSync, writeFileSync } from 'node:fs';
import { geoEquirectangular, geoGraticule10, geoOrthographic, geoPath, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo';
import { geoVoronoi, type LonLat } from 'd3-geo-voronoi';
import sharp from 'sharp';
import { CITIES } from './cities.js';

type Ring = LonLat[];
interface Data { sets: { cities: { cells: { site: number; ring: Ring }[] } } }
const { cells } = (JSON.parse(readFileSync('output/build.json', 'utf8')) as Data).sets.cities;
const W = 1200, H = 600, R = 290;
interface View { name: string; projection: () => GeoProjection; width: number; rotate: [number, number] }
const globe = (name: string, rotate: [number, number]): View => ({
  name, width: H, rotate, projection: () => geoOrthographic().rotate(rotate).scale(R).translate([H / 2, H / 2]),
});
const views: View[] = [
  { name: 'flat', width: W, rotate: [0, 0], projection: () => geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]) },
  globe('pacific', [180, 10]), globe('south', [-60, 75]), globe('north', [40, -75]), globe('atlantic', [30, -25]),
];
const polygon = (ring: Ring): GeoPermissibleObjects => ({ type: 'Polygon', coordinates: [ring] });
const svg = (w: number, h: number, body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// Colour codes: city i is rgb(i + 1, 0, 200); white is nothing drawn.
const coded = (view: View, reverse: boolean): string => {
  const path = geoPath(view.projection());
  return svg(view.width, H, `<rect width="100%" height="100%" fill="#fff"/><g shape-rendering="crispEdges">${cells
    .map(({ site, ring }) => `<path d="${path(polygon(reverse ? ring.slice().reverse() : ring)) ?? ''}" fill="rgb(${site + 1},0,200)"/>`).join('')}</g>`);
};
const raw: { file: string; name: string; width: number; height: number; rotate: [number, number]; scale: number }[] = [];
for (const view of views) {
  for (const reverse of view.name === 'flat' ? [false, true] : [false]) {
    const file = `output/coded-${view.name}${reverse ? '-reversed' : ''}.rgb`;
    writeFileSync(file, await sharp(Buffer.from(coded(view, reverse))).removeAlpha().raw().toBuffer());
    raw.push({ file, name: view.name + (reverse ? '-reversed' : ''), width: view.width, height: H, rotate: view.rotate, scale: R });
  }
}
writeFileSync('output/coded.json', JSON.stringify(raw));

// Contact sheet: neighbours never share a colour.
const PALETTE = ['#4e79a7', '#f2a65a', '#76b7b2', '#e58b88', '#8cbf6f', '#b8a1cf', '#e6cf6b'];
const neighbours = geoVoronoi<LonLat>(CITIES.map((c) => c.at)).polygons().features.map((f) => f.properties.neighbours);
const tint: number[] = [];
neighbours.forEach((list, i) => { tint[i] = PALETTE.findIndex((_, c) => !list.some((j) => tint[j] === c)); });
const picture = (view: View, caption: string, reverse = false): string => {
  const projection = view.projection();
  const path = geoPath(projection).pointRadius(4);
  const seen = (p: LonLat): boolean => view.name === 'flat' || geoPath(projection)({ type: 'Point', coordinates: p }) !== null;
  const dots = CITIES.filter((c) => seen(c.at)).map((c) => {
    const [x, y] = projection(c.at)!;
    const left = x > view.width - 90;
    return `<path d="${path({ type: 'Point', coordinates: c.at })}" fill="#111" stroke="#fff"/><text x="${left ? x - 7 : x + 7}" y="${Math.min(H - 6, y + 4)}" text-anchor="${left ? 'end' : 'start'}" font-size="12" font-family="sans-serif" fill="#111">${c.name}</text>`;
  }).join('');
  return `<rect width="${view.width}" height="${H + 34}" fill="#fff"/><text x="8" y="23" font-size="18" font-family="sans-serif" fill="#111">${caption}</text><g transform="translate(0 34)">${cells
    .map(({ site, ring }) => `<path d="${path(polygon(reverse ? ring.slice().reverse() : ring)) ?? ''}" fill="${PALETTE[tint[site]!]}" stroke="#fff" stroke-width="1.5"/>`).join('')}<path d="${path(geoGraticule10())}" fill="none" stroke="#000" stroke-opacity="0.15"/>${dots}</g>`;
};
const captions: Record<string, string> = {
  pacific: 'Globe: antimeridian down the middle', south: 'Globe: South Pole', north: 'Globe: North Pole', atlantic: 'Globe: Atlantic',
};
const tile = (body: string, x: number, y: number): string => `<svg x="${x}" y="${y}" width="${W}" height="${H + 34}">${body}</svg>`;
const row = H + 44;
await sharp(Buffer.from(svg(W, row * 4, '<rect width="100%" height="100%" fill="#fff"/>' +
  tile(picture(views[0]!, 'Nearest-city cells, equirectangular'), 0, 0) +
  views.slice(1).map((v, i) => tile(picture(v, captions[v.name]!), (i % 2) * H, row * (1 + Math.floor(i / 2)))).join('') +
  tile(picture(views[0]!, 'Wrong input: the same rings reversed, so each fill covers everything but its cell', true), 0, row * 3))))
  .png().toFile('output/contact.png');
