// Top-down plots: whole paths, the no-boxes wrong input, and four baked frames.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { AGENTS, FPS } from './crowd.js';
import { BOXES, FLOOR, RADIUS, shortestRoute, type Rect, type Vec2 } from './geometry.js';

type Frames = number[][][];
const { frames } = JSON.parse(readFileSync('output/bake.json', 'utf8')) as { frames: Frames };
const { noBoxes } = JSON.parse(readFileSync('output/variants.json', 'utf8')) as { noBoxes: Frames };

const SCALE = 40;
const W = (FLOOR.x1 - FLOOR.x0) * SCALE;
const H = (FLOOR.z1 - FLOOR.z0) * SCALE;
const CAPTION = 34;
const px = (p: Vec2): string => `${((p[0] - FLOOR.x0) * SCALE).toFixed(1)},${((p[1] - FLOOR.z0) * SCALE).toFixed(1)}`;
const colour = (i: number): string => (i < 6 ? '#0b62b8' : '#c2410c');
const rect = (r: Rect): string =>
  `<rect x="${(r.x0 - FLOOR.x0) * SCALE}" y="${(r.z0 - FLOOR.z0) * SCALE}" width="${(r.x1 - r.x0) * SCALE}" height="${(r.z1 - r.z0) * SCALE}" fill="#444b55"/>`;
const line = (points: Vec2[], style: string): string => `<polyline points="${points.map(px).join(' ')}" fill="none" ${style}/>`;
const disc = (p: Vec2, fill: string): string => {
  const [cx, cy] = px(p).split(',');
  return `<circle cx="${cx}" cy="${cy}" r="${RADIUS * SCALE}" fill="${fill}"/>`;
};
const at = (set: Frames, f: number, i: number): Vec2 => [set[f]![i]![0]!, set[f]![i]![2]!];
const panel = (caption: string, body: string): Buffer => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + CAPTION}"><rect width="100%" height="100%" fill="#fff"/>` +
  `<text x="6" y="24" font-family="sans-serif" font-size="20" fill="#111">${caption}</text>` +
  `<g transform="translate(0 ${CAPTION})"><rect width="${W}" height="${H}" fill="#eef1f4"/>${BOXES.map(rect).join('')}${body}</g></svg>`,
);
const paths = (set: Frames): string => AGENTS.map((_, i) => line(set.map((_f, f) => at(set, f, i)), `stroke="${colour(i)}" stroke-width="3"`)).join('');
const shortest = AGENTS.map((a) => line(shortestRoute(a.start, a.goal, RADIUS).points, 'stroke="#111" stroke-width="1.5" stroke-dasharray="6 5"')).join('');
const moment = (seconds: number): Buffer => {
  const now = seconds * FPS;
  const body = AGENTS.map((_, i) => {
    const trail = Array.from({ length: Math.min(now, FPS) + 1 }, (_v, k) => at(frames, now - k, i));
    return line(trail, `stroke="${colour(i)}" stroke-width="3" stroke-opacity="0.45"`) + disc(at(frames, now, i), colour(i));
  }).join('');
  return panel(`Baked frame ${now} (${seconds} s)`, body);
};
const panels = [
  panel('Baked paths; dashed: independent shortest routes', shortest + paths(frames)),
  panel('Wrong input: navmesh built without the boxes', paths(noBoxes)),
  moment(0), moment(5), moment(8), moment(24),
];
const cell = { w: W + 16, h: H + CAPTION + 16 };
await sharp({ create: { width: cell.w * 2, height: cell.h * 3, channels: 3, background: '#ffffff' } })
  .composite(panels.map((input, i) => ({ input, left: (i % 2) * cell.w + 8, top: Math.floor(i / 2) * cell.h + 8 })))
  .png()
  .toFile('output/contact.png');
