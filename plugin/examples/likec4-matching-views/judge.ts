import type { Page } from 'playwright';
import sharp from 'sharp';
import type { ExpectedView } from './expected-views.js';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Box { title: string; container: boolean; token: string; fill: string; rect: Rect; text: Rect; clipped: boolean }
export interface Arrow { points: [number, number][]; label: string; labelRect: Rect | null; startMarker: boolean; endMarker: boolean }
export interface Drawing { size: { w: number; h: number }; boxes: Box[]; arrows: Arrow[] }

/** Read what the export page draws. Coordinates are CSS pixels from the exported element's corner. */
export async function readPage(page: Page, url: string): Promise<Drawing> {
  await page.goto(url);
  await page.waitForSelector('.react-flow.initialized');
  await page.evaluate('globalThis.__name = (f) => f'); // tsx wraps named functions in a helper the page lacks
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const frame = document.querySelector('[data-testid="export-page"]')!.getBoundingClientRect();
    const rel = (r: { left: number; top: number; width: number; height: number }) => ({ x: r.left - frame.left, y: r.top - frame.top, w: r.width, h: r.height });
    const textRect = (el: Element) => { const range = document.createRange(); range.selectNodeContents(el); return rel(range.getBoundingClientRect()); };
    const boxes = [...document.querySelectorAll('.react-flow__node')].map((node) => {
      const container = node.classList.contains('react-flow__node-compound-element');
      const title = node.querySelector(container ? '.likec4-compound-title' : '[data-likec4-node-title]')!;
      const shape = node.querySelector('svg.likec4-element-shape > path:not(.likec4-shape-outline *)');
      const html = node.querySelector('.likec4-element-shape');
      return {
        title: title.textContent ?? '', container,
        token: node.firstElementChild!.getAttribute('data-likec4-color') ?? '',
        fill: shape ? getComputedStyle(shape).fill : html ? getComputedStyle(html).backgroundColor : '',
        rect: rel(node.getBoundingClientRect()), text: textRect(title),
        // Half a line of slack: a container title's line box is taller than its element, though no letter is cut.
        clipped: title.scrollWidth > title.clientWidth + 1 || title.scrollHeight > title.clientHeight + 10,
      };
    });
    const labels = [...document.querySelectorAll('.likec4-edge-label')];
    const arrows = [...document.querySelectorAll('.react-flow__edge')].map((edge) => {
      const path = edge.querySelector<SVGPathElement>('path.likec4-edge__path')!;
      const m = path.getScreenCTM()!;
      const length = path.getTotalLength();
      const points: [number, number][] = [];
      for (let i = 0; i <= Math.ceil(length); i++) {
        const p = path.getPointAtLength(Math.min(i, length));
        points.push([m.a * p.x + m.c * p.y + m.e - frame.left, m.b * p.x + m.d * p.y + m.f - frame.top]);
      }
      const label = labels.find((l) => l.getAttribute('data-edge-id') === edge.getAttribute('data-id'));
      return {
        points, label: label?.textContent ?? '', labelRect: label ? rel(label.getBoundingClientRect()) : null,
        startMarker: path.hasAttribute('marker-start'), endMarker: path.hasAttribute('marker-end'),
      };
    });
    return { size: { w: frame.width, h: frame.height }, boxes, arrows };
  });
}

const distance = (r: Rect, [x, y]: [number, number]): number => {
  const dx = Math.max(r.x - x, 0, x - r.x - r.w);
  const dy = Math.max(r.y - y, 0, y - r.y - r.h);
  return dx || dy ? Math.hypot(dx, dy) : 0;
};

/** The box an arrow end touches: the nearest leaf within 14 px, else the nearest container edge. */
function touches(d: Drawing, p: [number, number]): string {
  const near = d.boxes.filter((b) => !b.container).map((b) => ({ t: b.title, d: distance(b.rect, p) })).sort((a, b) => a.d - b.d)[0];
  return near && near.d <= 14 ? near.t : 'nothing';
}

export const contents = (d: Drawing) => ({
  boxes: d.boxes.filter((b) => !b.container).map((b) => b.title),
  containers: d.boxes.filter((b) => b.container).map((b) => b.title),
  arrows: d.arrows.map((a) => {
    const [first, last] = [touches(d, a.points[0]!), touches(d, a.points.at(-1)!)];
    const ends = a.endMarker && !a.startMarker ? `${first} > ${last}` : a.startMarker && !a.endMarker ? `${last} > ${first}` : `${first} - ${last}`;
    return `${ends}: ${a.label}`;
  }),
});

/** Both ways: what is missing from `got`, and what it has too much of. Counts matter. */
export function difference(want: string[], got: string[]): string[] {
  const rest = [...got];
  const missing = want.filter((w) => { const i = rest.indexOf(w); if (i < 0) return true; rest.splice(i, 1); return false; });
  return [...missing.map((m) => `missing ${m}`), ...rest.map((r) => `extra ${r}`)];
}
const ends = (arrows: string[]) => arrows.map((a) => a.split(': ')[0]!);
export const compare = (want: ExpectedView, got: ExpectedView) => ({
  elements: [...difference(want.boxes, got.boxes), ...difference(want.containers, got.containers)],
  links: difference(ends(want.arrows), ends(got.arrows)),
  labels: difference(want.arrows, got.arrows),
});

const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const inside = (a: Rect, b: Rect): boolean => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

export function layoutFaults(d: Drawing): string[] {
  const faults: string[] = [];
  const canvas = { x: 0, y: 0, ...d.size };
  d.boxes.forEach((a, i) => {
    if (!inside(a.rect, canvas)) faults.push(`${a.title} leaves the canvas`);
    if (a.clipped || !inside(a.text, a.rect)) faults.push(`${a.title}: text does not fit`);
    for (const b of d.boxes.slice(i + 1)) {
      const nested = (a.container && inside(b.rect, a.rect)) || (b.container && inside(a.rect, b.rect));
      if (overlap(a.rect, b.rect) && !nested) faults.push(`${a.title} overlaps ${b.title}`);
      if (nested && overlap(a.container ? a.text : b.text, a.container ? b.rect : a.rect)) faults.push(`${a.title} and ${b.title}: container title covered`);
    }
  });
  d.arrows.forEach((a, i) => {
    const [from, to] = [touches(d, a.points[0]!), touches(d, a.points.at(-1)!)];
    for (const b of d.boxes.filter((x) => !x.container)) {
      if (a.labelRect && overlap(a.labelRect, b.rect)) faults.push(`label ${a.label} covers ${b.title}`);
      if (b.title !== from && b.title !== to && a.points.some((p) => distance(b.rect, p) === 0)) faults.push(`arrow ${a.label} crosses ${b.title}`);
    }
    if (a.points.some(([x, y]) => x < 0 || y < 0 || x > d.size.w || y > d.size.h)) faults.push(`arrow ${a.label} leaves the canvas`);
    if (!a.labelRect) return;
    if (!inside(a.labelRect, canvas)) faults.push(`label ${a.label} leaves the canvas`);
    for (const b of d.arrows.slice(i + 1)) if (b.labelRect && overlap(a.labelRect, b.labelRect)) faults.push(`label ${a.label} overlaps label ${b.label}`);
  });
  return faults;
}

export interface Pixels { data: Buffer; width: number; height: number }
export async function pixels(file: string): Promise<Pixels> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
const at = (p: Pixels, x: number, y: number): number[] => { const i = (Math.round(y) * p.width + Math.round(x)) * 4; return [...p.data.subarray(i, i + 4)]; };
export const hex = (c: number[]): string => `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
/** A leaf's fill, 40 px in from the left and three quarters down: clear of the title and of every shape's decoration. */
export const pixelFill = (p: Pixels, b: Box, scale = 2): string => hex(at(p, (b.rect.x + 40) * scale, (b.rect.y + b.rect.h * 0.75) * scale));

/** Does the PNG show this drawing, all of it and nothing else? */
export function pngFaults(p: Pixels, d: Drawing, scale = 2): { faults: string[]; unexplained: number; weakestArrow: number } {
  const faults: string[] = [];
  if (p.width !== Math.round(d.size.w * scale) || p.height !== Math.round(d.size.h * scale)) faults.push(`size ${p.width}x${p.height}`);
  // What lies under each pixel: nothing, or the flat fill of the container there (sampled just under its title).
  const containers = d.boxes.filter((b) => b.container).map((b) => ({ rect: b.rect, fill: at(p, (b.rect.x + 10) * scale, (b.rect.y + b.rect.h - 14) * scale) })).reverse();
  const nothing = [0, 0, 0, 0];
  const under = (x: number, y: number): number[] => containers.find(({ rect: r }) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h)?.fill ?? nothing;
  // Compared with alpha multiplied in: at a container's alpha of 38, one step of rounding is 7 in the raw values.
  const seen = (c: number[]): number[] => [c[0]! * c[3]! / 255, c[1]! * c[3]! / 255, c[2]! * c[3]! / 255, c[3]!];
  const differs = (a: number[], b: number[], by: number): boolean => { const [m, n] = [seen(a), seen(b)]; return m.some((v, i) => Math.abs(v - n[i]!) > by); };
  const explained = new Uint8Array(p.width * p.height);
  const paint = (x0: number, y0: number, x1: number, y1: number): void => {
    for (let y = Math.max(0, Math.floor(y0 * scale)); y < Math.min(p.height, y1 * scale); y++) explained.fill(1, y * p.width + Math.max(0, Math.floor(x0 * scale)), y * p.width + Math.min(p.width, Math.ceil(x1 * scale)));
  };
  const paintRect = (r: Rect, pad: number): void => paint(r.x - pad, r.y - pad, r.x + r.w + pad, r.y + r.h + pad);
  for (const b of d.boxes) {
    if (!b.container) {
      paintRect(b.rect, 12); // shadow
      if (at(p, (b.rect.x + 40) * scale, (b.rect.y + b.rect.h * 0.75) * scale)[3] !== 255) faults.push(`no ink in ${b.title}`);
      continue;
    }
    paintRect(b.text, 3);
    const { x, y, w, h } = b.rect;
    for (const [x0, y0, x1, y1] of [[x, y, x + w, y], [x, y + h, x + w, y + h], [x, y, x, y + h], [x + w, y, x + w, y + h]] as const) paint(x0 - 5, y0 - 5, x1 + 5, y1 + 5);
  }
  let weakestArrow = 1;
  for (const a of d.arrows) {
    if (a.labelRect) paintRect(a.labelRect, 3);
    a.points.forEach(([x, y]) => paint(x - 7, y - 7, x + 7, y + 7));
    // Dashes are 8 on and 10 off, so an arrow that is there shows ink on close to half its length.
    const inked = a.points.filter(([x, y]) => differs(at(p, x * scale, y * scale), under(x, y), 60)).length / a.points.length;
    weakestArrow = Math.min(weakestArrow, inked);
    if (inked < 0.3) faults.push(`arrow ${a.label} has ink on ${(inked * 100).toFixed(0)}%`);
  }
  let unexplained = 0;
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    if (explained[y * p.width + x]) continue;
    const [i, base] = [(y * p.width + x) * 4, under((x + 0.5) / scale, (y + 0.5) / scale)];
    if (p.data[i] === base[0] && p.data[i + 1] === base[1] && p.data[i + 2] === base[2] && p.data[i + 3] === base[3]) continue;
    if (differs(at(p, x, y), base, 3)) unexplained += 1;
  }
  if (unexplained) faults.push(`${unexplained} pixels nothing explains`);
  return { faults, unexplained, weakestArrow };
}
