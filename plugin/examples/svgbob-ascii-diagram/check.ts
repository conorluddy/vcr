import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright';
import sharp from 'sharp';
import { readGrid, type Reading, type Side } from './grid.js';

const BIN = 'output/cargo/bin/svgbob_cli';
const CELL = { w: 8, h: 16 };
const run = (args: string[], input = ''): { code: number | null; out: string; err: string } => {
  const r = spawnSync(BIN, args, { input, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr.trim() };
};
const draw = (source: string, ...args: string[]): string => {
  const r = run(args, source);
  if (r.code !== 0) throw new Error(`svgbob exited ${r.code}: ${r.err}`);
  return r.out;
};
const face = (family: string, file: string): string =>
  `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/${file}`).toString('base64')})}`;
const FONTS = [
  face('Test Mono', 'jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'),
  face('Test Iosevka', 'iosevka/files/iosevka-latin-400-normal.woff2'),
  face('Test Inter', 'inter/files/inter-latin-400-normal.woff2'),
].join('\n');
const show = async (page: Page, svg: string): Promise<void> => {
  await page.setContent(`<style>${FONTS} body{margin:0} svg{display:block}</style>${svg}`);
  await page.evaluate(async () => { for (const f of document.fonts) await f.load(); await document.fonts.ready; });
};

interface Drawn { edges: string[]; arrows: [string, Side][]; letters: [string, string][]; tipGaps: string[]; markers: number }

// Chromium's own hit tests on the drawn geometry; nothing here parses svgbob's coordinates by hand.
async function readBack(page: Page, svg: string, grid: { width: number; height: number }): Promise<Drawn> {
  await show(page, svg);
  return page.evaluate(({ grid, CELL }) => {
    const root = document.querySelector('svg')!;
    const shapes = [...root.querySelectorAll<SVGGeometryElement>('line,path,rect,circle,polygon')].filter((e) => !e.closest('defs') && !e.classList.contains('backdrop'));
    const ink = (x: number, y: number): boolean => shapes.some((e) => {
      const p = new DOMPoint(x, y);
      return e.isPointInStroke(p) || (e.tagName === 'polygon' && e.isPointInFill(p));
    });
    const edges: string[] = [];
    for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) {
      const right = [-1, 0, 1].map((d) => [(x + 1) * CELL.w + d, y * CELL.h + CELL.h / 2]);
      const down = [-1, 0, 1].map((d) => [x * CELL.w + CELL.w / 2, (y + 1) * CELL.h + d]);
      if (right.every(([a, b]) => ink(a!, b!))) edges.push(`${x},${y}>${x + 1},${y}`);
      if (down.every(([a, b]) => ink(a!, b!))) edges.push(`${x},${y}>${x},${y + 1}`);
    }
    const tipGaps: string[] = [];
    const arrows: [string, 'left' | 'right' | 'up' | 'down'][] = [];
    for (const e of shapes) if (e instanceof SVGPolygonElement && e.points.numberOfItems === 3) {
      const p = [0, 1, 2].map((i) => e.points.getItem(i));
      const cx = (p[0]!.x + p[1]!.x + p[2]!.x) / 3, cy = (p[0]!.y + p[1]!.y + p[2]!.y) / 3;
      // The base has two corners sharing a coordinate; the tip is the third.
      const vertical = new Set(p.map((q) => q.y)).size === 2;
      const axis = vertical ? 'y' : 'x';
      const tip = p.find((q) => p.filter((o) => o[axis] === q[axis]).length === 1)!;
      const [dx, dy] = vertical ? [0, Math.sign(tip.y - cy)] : [Math.sign(tip.x - cx), 0];
      const others = shapes.filter((o) => o !== e);
      for (let d = 0; d < 24; d += 0.5) if (others.some((o) => o.isPointInStroke(new DOMPoint(tip.x + dx * d, tip.y + dy * d)))) { tipGaps.push(`${vertical ? 'vertical' : 'horizontal'} ${d} px`); break; }
      arrows.push([`${Math.floor(cx / CELL.w)},${Math.floor(cy / CELL.h)}`, vertical ? (tip.y > cy ? 'down' : 'up') : tip.x > cx ? 'right' : 'left']);
    }
    const letters: [string, string][] = [];
    for (const t of root.querySelectorAll('text')) [...t.textContent!].forEach((c, i) => {
      const p = t.getStartPositionOfChar(i);
      letters.push([`${Math.floor(p.x / CELL.w)},${Math.floor(p.y / CELL.h)}`, c]);
    });
    return { edges, arrows, letters, tipGaps, markers: root.querySelectorAll('[class*="marked"]').length };
  }, { grid, CELL });
}

const minus = <T>(a: Iterable<T>, b: Set<T>): T[] => [...a].filter((x) => !b.has(x));
const flat = (m: Iterable<[string, string]>): Set<string> => new Set([...m].map(([k, v]) => `${k}=${v}`));
function judge(want: Reading, got: Drawn) {
  const edges = new Set(got.edges);
  return {
    missingJoins: minus(want.joins, edges),
    extraJoins: minus(edges, want.joins).filter((e) => !want.tips.has(e)),
    arrowDifferences: [...minus(flat(want.arrows), flat(got.arrows)), ...minus(flat(got.arrows), flat(want.arrows))],
    letterDifferences: [...minus(flat(want.letters), flat(got.letters)), ...minus(flat(got.letters), flat(want.letters))],
  };
}
const clean = (r: ReturnType<typeof judge>): boolean => Object.values(r).every((v) => v.length === 0);
const size = (svg: string): string => svg.match(/<svg[^>]*width="([\d.]+)" height="([\d.]+)"/)!.slice(1).join('x');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
// tsx wraps named functions in a helper the page does not have.
await page.addInitScript('globalThis.__name = (f) => f');
await page.goto('about:blank');
const names = ['state-1', 'state-2', 'state-3', 'nested'];
const source = Object.fromEntries(names.map((n) => [n, readFileSync(`diagrams/${n}.bob`, 'utf8')])) as Record<string, string>;
const MONO = ['--font-family', 'Test Mono'];
const svgs = Object.fromEntries(names.map((n) => [n, draw(source[n]!, ...MONO)])) as Record<string, string>;
const details: Record<string, unknown> = {};
const failures: string[] = [];
const check = (name: string, ok: boolean): string => { if (!ok) failures.push(name); return ok ? 'pass' : 'KNOWN FAIL'; };

// 1-3. Drawing against the character grid.
const diagrams: Record<string, unknown> = {};
const tipGaps = new Set<string>();
for (const n of names) {
  const want = readGrid(source[n]!);
  const got = await readBack(page, svgs[n]!, want);
  const verdict = judge(want, got);
  details[n] = { verdict, markers: got.markers };
  got.tipGaps.forEach((g) => tipGaps.add(g));
  diagrams[n] = {
    canvas: size(svgs[n]!), joins: want.joins.size, arrowheads: want.arrows.size, letters: want.letters.size,
    joinsMatch: check(`${n} joins`, !verdict.missingJoins.length && !verdict.extraJoins.length),
    arrowheadsMatch: check(`${n} arrowheads`, !verdict.arrowDifferences.length),
    lettersMatch: check(`${n} letters`, !verdict.letterDifferences.length),
  };
}

// Wrong input: the judge must object to a text the SVG was not drawn from.
const one = source['state-1']!;
const wrong = {
  lineCharacterRemoved: one.replace('------->', '--- --->'),
  shiftedOneColumn: one.replace(/^/gm, ' '),
  arrowReversed: one.replace('------->', '<-------'),
};
const rejected: Record<string, boolean> = {};
for (const [name, text] of Object.entries(wrong)) {
  const want = readGrid(text);
  const verdict = judge(want, await readBack(page, svgs['state-1']!, want));
  details[`wrong: ${name}`] = verdict;
  rejected[name] = !clean(verdict);
}
if (Object.values(rejected).includes(false)) throw new Error('the judge accepted a wrong drawing');

// 4. States: which cells of the picture change, and are they only cells whose character changed?
const pixels = async (svg: string): Promise<{ data: Buffer; width: number; height: number }> => {
  await show(page, svg);
  const png = await page.locator('svg').screenshot();
  const { data, info } = await sharp(png).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
interface Moved { oldInkChanged: number; largestChange: number; oldInkLost: number }
async function moved(before: string, after: string, a: string, b: string): Promise<Moved> {
  const [p, q] = [await pixels(a), await pixels(b)];
  const [rowsA, rowsB] = [before.split('\n'), after.split('\n')];
  const result: Moved = { oldInkChanged: 0, largestChange: 0, oldInkLost: 0 };
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const [cx, cy] = [Math.floor(x / CELL.w), Math.floor(y / CELL.h)];
    const [old, now] = [p.data[y * p.width + x]!, q.data[y * q.width + x] ?? 255];
    if (old >= 128 || old === now || (rowsA[cy]?.[cx] ?? ' ') !== (rowsB[cy]?.[cx] ?? ' ')) continue;
    result.oldInkChanged++;
    result.largestChange = Math.max(result.largestChange, Math.abs(old - now));
    if (now >= 128) result.oldInkLost++;
  }
  return result;
}
const steps = [
  await moved(source['state-1']!, source['state-2']!, svgs['state-1']!, svgs['state-2']!),
  await moved(source['state-2']!, source['state-3']!, svgs['state-2']!, svgs['state-3']!),
];
const shifted = await moved(one, one, svgs['state-1']!, draw(one.replace(/^/gm, ' '), ...MONO));
details.states = { steps, shifted };
rejected.stateShiftedOneColumn = shifted.oldInkLost > 0;
if (!rejected.stateShiftedOneColumn) throw new Error('the state check accepted a shifted drawing');
const shapeOf = (svg: string): string => `${(svg.match(/<rect x=/g) ?? []).length} rect, ${(svg.match(/<line /g) ?? []).length} line`;
const states = {
  earlierPixelsIdentical: check('earlier pixels identical between states', steps.every((s) => s.oldInkChanged === 0)),
  earlierInkStillInPlace: check('earlier ink in place', steps.every((s) => s.oldInkLost === 0)),
  changedPixels: steps.map((s) => `${s.oldInkChanged} px, by at most ${s.largestChange}/255`),
  canvas: ['state-1', 'state-2', 'state-3'].map((n) => size(svgs[n]!)),
  elements: ['state-1', 'state-2', 'state-3'].map((n) => shapeOf(svgs[n]!)),
};

// 5. Repeat, and offline where the machine allows an empty network namespace.
const offline = spawnSync('unshare', ['-rn', BIN, ...MONO], { input: source['nested'], encoding: 'utf8' });
details.offline = offline.status === 0 ? offline.stdout === svgs['nested'] : `not run: ${offline.stderr ?? offline.error?.message}`;
const repeat = check('repeat', names.every((n) => draw(source[n]!, ...MONO) === svgs[n]) && details.offline !== false);

// 6. Other renderers: which cells carry ink? Text is taken out first, because the page's web font never reaches them.
const noText = (svg: string): string => svg.replace(/<text[^>]*>[^<]*<\/text>/g, '');
const inkCells = (data: Buffer, width: number, height: number): Set<string> => {
  const count = new Map<string, number>();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[y * width + x]! < 128) {
    const k = `${Math.floor(x / CELL.w)},${Math.floor(y / CELL.h)}`;
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n >= 4).map(([k]) => k));
};
const renderer = async (name: string, png: (svg: string) => Promise<Buffer>): Promise<string> => {
  let same = true;
  const differences: Record<string, unknown> = {};
  for (const n of names) {
    const c = await pixels(noText(svgs[n]!));
    const file = await png(noText(svgs[n]!));
    writeFileSync(`output/${n}.${name}.png`, file);
    const { data, info } = await sharp(file).flatten({ background: 'white' }).greyscale().raw().toBuffer({ resolveWithObject: true });
    const [a, b] = [inkCells(c.data, c.width, c.height), inkCells(data, info.width, info.height)];
    differences[n] = { size: `${info.width}x${info.height}`, onlyChromium: minus(a, b), only: minus(b, a) };
    if (info.width !== c.width || info.height !== c.height || minus(a, b).length || minus(b, a).length) same = false;
  }
  details[name] = differences;
  return same ? 'pass' : 'differs';
};
const sharpResult = check('sharp shapes', (await renderer('sharp', (svg) => sharp(Buffer.from(svg)).png().toBuffer())) === 'pass');
const hasResvg = spawnSync('resvg', ['--version'], { encoding: 'utf8' });
if (hasResvg.status === 0) {
  const result = await renderer('resvg', async (svg) => {
    const r = spawnSync('resvg', ['-', '-c'], { input: svg, maxBuffer: 1 << 26 });
    if (r.status !== 0) throw new Error(String(r.stderr));
    return r.stdout;
  });
  console.log(`resvg ${hasResvg.stdout.trim()} shapes: ${result}`);
  const plainText = spawnSync('resvg', ['-', 'output/resvg-default-font.png'], { input: draw(source['state-1']!), encoding: 'utf8' });
  details.resvgDefaultFont = { exit: plainText.status, stderr: plainText.stderr.trim().split('\n') };
  details.resvgVersion = hasResvg.stdout.trim();
} else console.log('resvg: not on PATH, not compared');

// Recorded behaviour. A label in a box of its own: what is left of it as text, and what else was drawn?
const box = (label: string, cells = [...label].length): string => `+${'-'.repeat(cells + 2)}+\n| ${label} |\n+${'-'.repeat(cells + 2)}+\n`;
const unescape = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const texts = (svg: string) => [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"\s*>([^<]*)<\/text>/g)].map((m) => ({ col: Math.floor(Number(m[1]) / 8), row: Math.floor(Number(m[2]) / 16), text: unescape(m[3]!) }));
const body = (svg: string): string => svg.slice(svg.indexOf('</rect>') + 7);
function describe(svg: string): string {
  const shapes = ['rect', 'line', 'path', 'circle', 'polygon'].flatMap((t) => { const n = (body(svg).match(new RegExp(`<${t} `, 'g')) ?? []).length; return n ? [`${n} ${t}`] : []; });
  return `${texts(svg).map((t) => `${JSON.stringify(t.text)}@${t.col},${t.row}`).join(' ') || 'no text'}; ${shapes.join(', ') || 'no shapes'}`;
}
const labels = ['pre-render', 'snake_case', '--flag', 'a/b test', 'and/or', 'http://a.b/c', 'v2.0', 'Node.js', 'wait...', 'f(x)', 'foo (bar)', '5 * 3', '*new*', 'todo', 'o', 'v', 'a - b', 'a -> b', 'a|b', 'C++', '1+1', "it's", 'x^2', '~user', 'a=b', 'key: value', '[ok]', '#1', 'A & B', '1 < 2', 'x_1', 'a,b', 'say `hi`', '!', 'X', 'O', '100%'];
const labelText = (svg: string): string => {
  const cells: string[] = [];
  for (const t of texts(svg)) [...t.text].forEach((c, i) => { cells[t.col + i] = c; });
  return Array.from(cells, (c) => c ?? ' ').join('').trim();
};
const labelTable: Record<string, string> = {};
for (const l of labels) {
  const svg = draw(box(l));
  const onlyBox = /^1 rect$/.test(describe(svg).split('; ')[1]!);
  labelTable[l] = labelText(svg) === l && onlyBox ? 'kept' : `reads ${JSON.stringify(labelText(svg))}; ${describe(svg).split('; ')[1]}`;
}
const quotedBroken = labels.filter((l) => { const svg = draw(box(`"${l}"`)); return labelText(svg) !== l || describe(svg).split('; ')[1] !== '1 rect'; });

const cases: Record<string, string> = {
  plainBox: box('abc'),
  quotedStartsAtTheQuote: box('"abc"'),
  quotedEscapedQuote: box('"a\\"b"'),
  quotedUnclosed: box('"a-b'),
  quotedPastTheRightEdge: 'ab "a label at the far right"\n',
  tabInsteadOfSpaces: '+-------+\n|\tabc |\n+-------+\n',
  tabAfterText: 'a\tb\nabcdefgh\n',
  crlf: box('abc').replace(/\n/g, '\r\n'),
  trailingSpaces: box('abc').replace(/\n/g, '          \n'),
  byteOrderMark: `\uFEFF${box('abc')}`,
  boxDrawing: '┌─────┐\n│ abc │\n└─────┘\n',
  boxDrawingRound: '╭─────╮\n│ abc │\n╰─────╯\n',
  boxDrawingDouble: '╔═════╗\n║ abc ║\n╚═════╝\n',
  unicodeArrow: 'a ──▶ b → c\n',
  cjkTwoCellsWide: box('日本語', 6),
  cjkCountedAsOne: box('日本語', 3),
  cjkQuoted: box('"日本語"', 8),
  cjkThenLatin: box('日本語abc', 9),
  emojiTwoCellsWide: box('👍 ok', 5),
  emojiFamily: box('👩‍💻 ok', 5),
  accentComposed: box('café', 4),
  accentCombining: box('cafe\u0301', 4),
  labelOnALine: '--open--v2-->\n',
  labelTightInABox: '+--+\n|ox|\n+--+\n',
  labelTightWithoutTopAndBottom: '|ok|\n',
  empty: '',
  blankLines: '\n\n   \n',
  legendWithoutTag: '+---+\n| a |\n+---+\n# Legend:\nx = {fill:red}\n',
  legendTagged: '+------+\n|{x}   |\n+------+\n# Legend:\nx = {fill:red}\n',
  legendTypo: '+------+\n|{x}   |\n+------+\n# Legend:\nx = fill:red\n',
};
const caseTable = Object.fromEntries(Object.entries(cases).map(([k, v]) => { const svg = draw(v); return [k, `${size(svg)}: ${describe(svg)}`]; }));

// A quoted label is left out of the canvas width.
await show(page, draw(cases.quotedPastTheRightEdge!, ...MONO));
const overflow = await page.evaluate(() => {
  const right = Math.max(...[...document.querySelectorAll('text')].map((t) => t.getBBox().x + t.getBBox().width));
  return right > Number(document.querySelector('svg')!.getAttribute('width'));
});

// Drift of a 30-character label, by font and size: how far is the last character from where its cell starts?
const long = 'thirtycharacterlabelinonebox30';
const drift: Record<string, string> = {};
for (const [family, px] of [['Test Mono', 14], ['Test Iosevka', 14], ['Test Iosevka', 16], ['Test Inter', 14]] as const) {
  await show(page, draw(box(long), '--font-family', family, '--font-size', String(px)));
  const r = await page.evaluate(() => {
    const t = document.querySelector('text')!;
    const last = t.getNumberOfChars() - 1;
    let out = -1;
    for (let i = 0; i <= last && out < 0; i++) if (Math.floor(t.getStartPositionOfChar(i).x / 8) !== 2 + i) out = i;
    return { off: t.getStartPositionOfChar(last).x - t.getStartPositionOfChar(0).x - last * 8, out, right: t.getBBox().x + t.getBBox().width };
  });
  drift[`${family} ${px}px`] = `last character ${r.off.toFixed(1)} px off, first outside its cell: ${r.out < 0 ? 'none' : `#${r.out + 1}`}, ${r.right > 33 * 8 + 4 ? 'crosses' : 'stays inside'} the box wall`;
}

// Options.
const css = (svg: string, property: string): string => svg.match(new RegExp(`\\.svgbob text \\{[^}]*${property}: ([^;]+);`))![1]!;
const plain = draw(one), scaled = draw(one, '--scale', '2');
await page.setContent(`<style>svg{width:1000px;height:200px}</style>${plain}`);
const cssWidth = await page.evaluate(() => document.querySelector('line')!.getBoundingClientRect().width);
await page.setContent(`<style>svg{width:1056px;height:auto}</style>${plain.replace('<svg ', '<svg viewBox="0 0 264 64" ')}`);
const cssWidthWithViewBox = await page.evaluate(() => document.querySelector('line')!.getBoundingClientRect().width);
const textBoxes = async (svg: string): Promise<number[]> => { await show(page, svg); return page.evaluate(() => [...document.querySelectorAll('text')].flatMap((t) => { const b = t.getBBox(); return [b.x, b.width]; })); };
const [at1, at2] = [await textBoxes(draw(one, ...MONO)), await textBoxes(draw(one, ...MONO, '--scale', '2', '--font-size', '28', '--stroke-width', '4'))];
const scaleFixed = at2.every((v, i) => Math.abs(v - 2 * at1[i]!) < 0.5);
await page.setContent(`${draw('---\n', '--stroke-color', 'red')}${draw('---\n', '--stroke-color', 'blue')}`);
const inlinePair = await page.evaluate(() => [...document.querySelectorAll('svg > line')].map((l) => getComputedStyle(l).stroke));
await show(page, draw(cases.legendTagged!));
const legendFill = await page.evaluate(() => getComputedStyle(document.querySelector('rect.x')!).fill);
const styled = draw(one, '--background', 'transparent', '--stroke-color', '#0a7', '--fill-color', '#f50', '--stroke-width', '3');
const exit = (args: string[], input = one): string => { const r = run(args, input); return `exit ${r.code}${r.err ? `, ${r.err.split('\n')[0]}` : ''}`; };
const options = {
  defaultFontFamily: css(plain, 'font-family'),
  fontEmbedded: /@font-face|data:/.test(plain),
  hasViewBox: /<svg[^>]*viewBox/.test(plain),
  scale2: `canvas ${size(plain)} to ${size(scaled)}, text ${css(plain, 'font-size')} to ${css(scaled, 'font-size')}, stroke ${plain.match(/stroke-width: ([^;]+)/)![1]} to ${scaled.match(/stroke-width: ([^;]+)/)![1]}`,
  scale2WithFontSize28AndStroke4: scaleFixed ? 'text boxes double with the drawing' : 'text boxes do not match',
  inlineSvgWithCssWidth1000: `an 88 px line is ${cssWidth} px`,
  inlineSvgWithViewBoxAddedAndCssWidth1056: `an 88 px line is ${cssWidthWithViewBox} px`,
  twoInlineSvgsRedThenBlue: inlinePair,
  coloursReachTheStyle: ['stroke: #0a7', 'fill: #f50', 'fill: transparent', 'stroke-width: 3'].every((s) => styled.includes(s)),
  legendTagFill: legendFill,
  unknownColour: exit(['--stroke-color', 'nocolour']),
  fractionalFontSize: exit(['--font-size', '13.33']),
  missingInput: exit(['output/no-such-file.bob']),
  buildSubcommand: exit(['build', '-i', 'diagrams/*.bob', '-o', 'output/batch']),
};

const result = { version: run(['--version']).out.trim(), diagrams, judgeRejects: rejected, states, arrowTipToNextShape: [...tipGaps].sort(), repeat, sharpShapes: sharpResult, labels: labelTable, quotedLabelsBroken: quotedBroken, cases: caseTable, quotedLabelOverflowsCanvas: overflow, longLabel: drift, options, knownFailures: failures };
writeFileSync('output/result.json', `${JSON.stringify(result, null, 2)}\n`);
writeFileSync('output/details.json', `${JSON.stringify({ chromium: browser.version(), ...details }, null, 2)}\n`);
for (const n of names) writeFileSync(`output/${n}.svg`, svgs[n]!);

// Contact sheet: source beside output.
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const img = (svg: string): string => `<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`;
const awkward = ['+-------------+  +-------------+', '| snake_case  |  | "snake_case"|', '| go (now)    |  | "go (now)"  |', '| *new* a/b   |  | "*new* a/b" |', '| a -> b      |  | "a -> b"    |', '+-------------+  +-------------+', ''].join('\n');
const items: [string, string, string][] = [
  ...names.map((n): [string, string, string] => [n, source[n]!, draw(source[n]!, '--font-family', 'JetBrains Mono, monospace')]),
  ['labels bare, then quoted', awkward, draw(awkward, '--font-family', 'JetBrains Mono, monospace')],
  ['label touching a line', cases.labelOnALine!, draw(cases.labelOnALine!)],
  ['tab instead of spaces', cases.tabInsteadOfSpaces!, draw(cases.tabInsteadOfSpaces!)],
  ['quoted label at the right edge', cases.quotedPastTheRightEdge!, draw(cases.quotedPastTheRightEdge!)],
  ['--scale 2', one, scaled],
];
await page.setViewportSize({ width: 1240, height: 800 });
await page.setContent(`<style>body{margin:16px;font:13px sans-serif;background:#ddd}section{display:grid;grid-template-columns:440px 1fr;gap:12px;margin:0 0 14px}h2{grid-column:1/3;font-size:13px;margin:0}pre{margin:0;font:13px/16px 'JetBrains Mono',monospace;background:#223;color:#dfe;padding:8px}img{justify-self:start;align-self:start}</style>${items.map(([t, s, v]) => `<section><h2>${t}</h2><pre>${esc(s)}</pre>${img(v)}</section>`).join('')}`);
await page.screenshot({ path: 'output/contact-sheet.png', fullPage: true });
await browser.close();
if (failures.length) console.log(`KNOWN FAIL: ${failures.join('; ')}`);
