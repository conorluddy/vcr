// Seeded synthetic input: an invented island with a lagoon, and points clustered on it. GeoJSON order, [lng, lat].
import { polygonContains } from 'd3-polygon';

export const CENTRE = [-38, 12];
export const MAP_RES = 4;

export function random(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blob([cx, cy], radius, wobble, n) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    const r = radius * (1 + wobble * Math.sin(3 * a + 0.7) + 0.6 * wobble * Math.cos(5 * a));
    return [cx + 1.25 * r * Math.cos(a), cy + r * Math.sin(a)];
  });
}
export const island = blob(CENTRE, 3.6, 0.16, 72);
export const lagoon = blob([-37.2, 12.6], 0.9, 0.1, 36);
export const onIsland = (p) => polygonContains(island, p) && !polygonContains(lagoon, p);

export function islandPoints(count = 3000, seed = 20261228) {
  const rnd = random(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const towns = [[-40.3, 12.4, 0.7], [-36.3, 10.6, 0.9], [-36.2, 14.0, 0.5], [-38.4, 11.4, 2.2]];
  const points = [];
  while (points.length < count) {
    const [x, y, s] = towns[Math.floor(rnd() * towns.length)];
    const p = [x + s * normal(), y + s * normal()];
    if (onIsland(p)) points.push(p);
  }
  return points;
}

export function globalPoints(count = 2000, seed = 7) { // uniform on the sphere
  const rnd = random(seed);
  return Array.from({ length: count }, () => [rnd() * 360 - 180, (Math.asin(2 * rnd() - 1) * 180) / Math.PI]);
}
