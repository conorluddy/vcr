import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { expectedViews, teal, type ExpectedView } from './expected-views.js';
import { compare, contents, difference, layoutFaults, pixelFill, pixels, pngFaults, readPage, type Drawing } from './judge.js';

interface JsonNode { id: string; title: string; children: string[]; color: string; x: number; y: number; width: number; height: number }
interface JsonView { bounds: { width: number; height: number }; nodes: JsonNode[]; edges: { source: string; target: string; label: string | null }[] }
interface Exported { views: Record<string, JsonView> }

const require = createRequire(import.meta.url);
const root = realpathSync(require.resolve('likec4')).replace(/\/dist\/.*/, '');
const version = (JSON.parse(readFileSync(`${root}/package.json`, 'utf8')) as { version: string }).version;
const bin = 'node_modules/.bin/likec4';
const likec4Env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: process.env.LIKEC4_BROWSERS! };
const run = (args: string[], wrap: string[] = []) => {
  const [cmd, ...rest] = [...wrap, bin, ...args];
  const r = spawnSync(cmd!, rest, { encoding: 'utf8', env: likec4Env });
  return { exit: r.status, log: `${r.stdout}${r.stderr}` };
};
const must = (args: string[], wrap: string[] = []): void => { const r = run(args, wrap); if (r.exit !== 0) throw new Error(`likec4 ${args.join(' ')}\n${r.log}`); };
const exportJson = (dir: string, out: string): Exported => { const r = run(['export', 'json', '-o', out, dir]); if (r.exit !== 0) throw new Error(r.log); return JSON.parse(readFileSync(out, 'utf8')) as Exported; };

const views = Object.keys(expectedViews);
const failures: string[] = [];
const known: string[] = [];
const details: Record<string, unknown> = { likec4: version };
/** Record a list of faults; a check passes only when it is empty. */
const check = (name: string, faults: string[], knownFail = false): string => {
  details[name] = faults;
  if (faults.length === 0) { console.log(`${name}: pass`); return 'pass'; }
  (knownFail ? known : failures).push(name);
  console.log(`${knownFail ? 'KNOWN FAIL' : 'FAIL'} ${name}: ${faults.slice(0, 4).join('; ')}`);
  return `fail: ${faults.join('; ')}`;
};

const freePort = () => new Promise<number>((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
/** Serve a model folder with `likec4 start`, whose export page is the one the PNG is taken from. */
async function serve<T>(dir: string, use: (url: string) => Promise<T>): Promise<T> {
  const port = await freePort();
  const server = spawn(process.execPath, [realpathSync(`${root}/bin/likec4.mjs`), 'start', '--port', String(port), '--listen', '127.0.0.1', '--build-webcomponent=false', dir], { env: likec4Env, stdio: 'ignore' });
  try {
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; ; i++) {
      if (await fetch(base).then((r) => r.ok, () => false)) break;
      if (i > 100) throw new Error('likec4 start did not answer');
      await new Promise((r) => setTimeout(r, 100));
    }
    return await use(base);
  } finally { server.kill(); }
}
const pageUrl = (base: string, view: string, theme = 'light'): string => `${base}/project/default/export/${view}?theme=${theme}`;

const browser = await chromium.launch();
details.chromium = browser.version();
const page = await browser.newPage({ viewport: { width: 2400, height: 1600 }, colorScheme: 'light' });
const requests = new Set<string>();
page.on('request', (r) => { if (!r.url().startsWith('data:') && !r.url().startsWith('blob:')) requests.add(new URL(r.url()).hostname); });
const read = (dir: string, names: string[]): Promise<Record<string, Drawing>> => serve(dir, async (base) => {
  const out: Record<string, Drawing> = {};
  for (const v of names) out[v] = await readPage(page, pageUrl(base, v));
  return out;
});

// The run, twice, and once more with only a loopback interface.
must(['validate', 'model']);
const json = exportJson('model', 'output/model.json');
must(['export', 'png', '--flat', '-o', 'output/png', 'model']);
const drawn = await read('model', views);
writeFileSync('output/drawn.json', JSON.stringify(drawn));

// 1. Contents, from the JSON and from the page.
const fromJson = (v: JsonView): ExpectedView => {
  const title = (id: string): string => v.nodes.find((n) => n.id === id)?.title ?? '?';
  return {
    boxes: v.nodes.filter((n) => n.children.length === 0).map((n) => n.title),
    containers: v.nodes.filter((n) => n.children.length > 0).map((n) => n.title),
    arrows: v.edges.map((e) => `${title(e.source)} > ${title(e.target)}: ${e.label ?? ''}`),
  };
};
const judged = (get: (view: string) => ExpectedView) => {
  const all = { elements: [] as string[], links: [] as string[], labels: [] as string[] };
  for (const v of views) { const c = compare(expectedViews[v]!, get(v)); for (const k of ['elements', 'links', 'labels'] as const) all[k].push(...c[k].map((x) => `${v}: ${x}`)); }
  return all;
};
const inJson = judged((v) => fromJson(json.views[v]!));
const inPage = judged((v) => contents(drawn[v]!));

// 2. Matching, in the page and in the pixels.
const images = Object.fromEntries(await Promise.all(views.map(async (v) => [v, await pixels(`output/png/${v}.png`)] as const)));
function matching(d: Record<string, Drawing>, png = false): string[] {
  const seen = new Map<string, string>();
  const faults: string[] = [];
  for (const v of views) for (const b of d[v]!.boxes) {
    // A container is a pale tint of its colour, so its colour name is compared and its pixels are not.
    if (png && b.container) continue;
    const keys = png ? [['pixels', pixelFill(images[v]!, b)]] : [['colour', b.token], ...(b.container ? [] : [['fill', b.fill]])];
    for (const [k, value] of keys) {
      const earlier = seen.get(`${b.title} ${k}`);
      if (earlier !== undefined && earlier !== value) faults.push(`${v}: ${b.title} ${k} ${value}, earlier ${earlier}`);
      seen.set(`${b.title} ${k}`, value!);
      if (k === 'pixels' && teal.elements.includes(b.title) && value !== teal.value) faults.push(`${v}: ${b.title} is ${value}, model says ${teal.value}`);
    }
  }
  return faults;
}
const colours = Object.fromEntries(views.flatMap((v) => drawn[v]!.boxes.filter((b) => !b.container).map((b) => [b.title, pixelFill(images[v]!, b)])));

// 3 and 4. Layout, and the PNG against the page.
const pngs = Object.fromEntries(views.map((v) => [v, pngFaults(images[v]!, drawn[v]!)]));
details.png = pngs;

// 5. Repeat, and 6. network: the second run is traced for every address any process in the tree connects to.
const samePixels = async (dir: string): Promise<string[]> => {
  const faults: string[] = [];
  for (const v of views) { const b = await pixels(`${dir}/${v}.png`); if (!b.data.equals(images[v]!.data)) faults.push(`${dir}/${v}.png differs`); }
  return faults;
};
const sameJson = (file: string): string[] => (readFileSync(file).equals(readFileSync('output/model.json')) ? [] : [`${file} differs`]);
const jobs = { validate: ['validate', 'model'], json: ['export', 'json', '-o', 'output/model-2.json', 'model'], png: ['export', 'png', '--flat', '-j', '1', '-o', 'output/png-2', 'model'], dot: ['gen', 'dot', '-o', 'output/dot', 'model'], d2: ['gen', 'd2', '-o', 'output/d2', 'model'] };
const strace = ['strace', '-f', '--seccomp-bpf', '-qq', '-e', 'trace=connect,sendto'];
let traced = 'not run';
const canTrace = spawnSync(strace[0]!, [...strace.slice(1), 'true']).status === 0;
const addresses: Record<string, string[]> = {};
for (const [name, args] of Object.entries(jobs)) {
  must(args, canTrace ? [...strace, '-o', `output/${name}.strace`] : []);
  if (!canTrace) continue;
  const lines = readFileSync(`output/${name}.strace`, 'utf8').split('\n').filter((l) => l.includes('AF_INET'));
  addresses[name] = [...new Set(lines.map((l) => /"([0-9a-f.:]+)"/.exec(l)?.[1] ?? l))];
}
details.addresses = addresses;
if (canTrace) traced = check('network', Object.entries(addresses).flatMap(([name, all]) => all.filter((a) => a !== '127.0.0.1' && a !== '::1').map((a) => `${name} contacts ${a}`)));
else console.log('network: not run, strace is missing');
const repeat = [...await samePixels('output/png-2'), ...sameJson('output/model-2.json')];
// A new network namespace has a loopback interface that is down; bring it up, then run.
const up = "import fcntl,os,socket,struct,sys;s=socket.socket();fcntl.ioctl(s,0x8914,struct.pack('16sh',b'lo',0x41));os.execvp(sys.argv[1],sys.argv[1:])";
const jail = ['unshare', '-rn', 'python3', '-I', '-c', up];
let offline = 'not run';
if (spawnSync(jail[0]!, [...jail.slice(1), 'true']).status === 0) {
  must(['export', 'png', '--flat', '-o', 'output/png-offline', 'model'], jail);
  must(['export', 'json', '-o', 'output/model-offline.json', 'model'], jail);
  offline = check('offline', [...await samePixels('output/png-offline'), ...sameJson('output/model-offline.json')]);
} else console.log('offline: not run, network namespaces are not allowed here');

const pageHosts = [...requests].filter((h) => h !== '127.0.0.1');

// 7. Vector.
const { Graphviz } = await import(pathToFileURL(createRequire(`${root}/package.json`).resolve('@hpcc-js/wasm-graphviz')).href) as { Graphviz: { load(): Promise<{ dot(src: string): string; version(): string }> } };
const graphviz = await Graphviz.load();
details.graphviz = graphviz.version();
const plain = (s: string): string => s.replace(/&#45;/g, '-').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const hasD2 = spawnSync('d2', ['--version']).status === 0;
const d2Compiled: string[] = [];
const dotFaults: string[] = [];
const d2Faults = { words: [] as string[], colours: [] as string[] };
for (const v of views) {
  const svg = graphviz.dot(readFileSync(`output/dot/${v}.dot`, 'utf8'));
  writeFileSync(`output/dot/${v}.svg`, svg);
  const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => plain(m[1]!));
  const nodeIds = new Map([...svg.matchAll(/<g id="[^"]*" class="node">\s*<title>([^<]*)<\/title>([\s\S]*?)<\/g>/g)].map((m) => [plain(m[1]!), { title: /<text[^>]*>([^<]*)/.exec(m[2]!)?.[1] ?? '', fill: /fill="(#[0-9a-f]{6})"/i.exec(m[2]!)?.[1]?.toLowerCase() ?? 'none' }]));
  const shown = contents(drawn[v]!);
  dotFaults.push(...difference(shown.boxes, [...nodeIds.values()].map((n) => n.title)).map((x) => `${v}: ${x}`));
  dotFaults.push(...shown.containers.filter((c) => !texts.includes(c.toUpperCase())).map((c) => `${v}: missing ${c}`));
  const links = [...svg.matchAll(/class="edge">\s*<title>([^<]*)<\/title>([\s\S]*?)<\/g>/g)].map((m) => {
    const [a, b] = plain(m[1]!).split('->');
    return `${nodeIds.get(a!)?.title} > ${nodeIds.get(b!)?.title}: ${/<text[^>]*>([^<]*)/.exec(m[2]!)?.[1] ?? ''}`;
  });
  dotFaults.push(...difference(shown.arrows, links).map((x) => `${v}: ${x}`));
  dotFaults.push(...[...nodeIds.values()].filter((n) => n.fill !== colours[n.title]).map((n) => `${v}: ${n.title} fill ${n.fill}`));
  // D2 is read as text: each block's label by its path, and each link by the paths at its ends.
  const names = new Map<string, string>();
  const stack: string[] = [];
  const d2Links: string[] = [];
  const source = readFileSync(`output/d2/${v}.d2`, 'utf8');
  for (const line of source.split('\n').map((l) => l.trim())) {
    const link = /^(\S+) -> (\S+): "(.*)"$/.exec(line);
    if (link) d2Links.push(`${names.get(link[1]!)} > ${names.get(link[2]!)}: ${link[3]}`);
    else if (/^".*" (\{|: \{)$/.test(line) || /^"[^"]*": \{$/.test(line)) stack.push(line.slice(0, line.lastIndexOf('"') + 1));
    else if (line === '}') stack.pop();
    else if (line.startsWith('label: ')) names.set(stack.join('.'), line.slice(8, -1));
  }
  d2Faults.words.push(...difference([...shown.boxes, ...shown.containers], [...names.values()]).map((x) => `${v}: ${x}`), ...difference(shown.arrows, d2Links).map((x) => `${v}: ${x}`));
  if (hasD2) d2Compiled.push(`${v}: exit ${spawnSync('d2', [`output/d2/${v}.d2`, `output/d2/${v}.svg`]).status}`);
  if (!/#[0-9a-f]{6}|fill|stroke/i.test(source)) d2Faults.colours.push(`${v}: no colour in the source`);
}

details.d2 = hasD2 ? d2Compiled : 'd2 is not on PATH, source read only';
console.log('d2:', JSON.stringify(details.d2));

// Wrong input. A changed model against the same lists, and the good PNG against a changed drawing.
mkdirSync('output/wrong', { recursive: true });
cpSync('model', 'output/wrong', { recursive: true });
const edit = (file: string, from: string, to: string): void => { const s = readFileSync(file, 'utf8'); if (!s.includes(from)) throw new Error(`${file}: no ${from}`); writeFileSync(file, s.replace(from, to)); };
edit('output/wrong/model.c4', "  studio.api -> studio.jobs 'queues a job'\n", '');
edit('output/wrong/model.c4', 'Mail Relay', 'Mail Router');
edit('output/wrong/views.c4', "title 'Inside the worker'\n    include *", "title 'Inside the worker'\n    include *\n    style studio.files { color red }");
const wrong = await read('output/wrong', views);
const wrongPage = judged((v) => contents(wrong[v]!));
const good = drawn.inside!;
const moved: Drawing = structuredClone(good);
const desk = moved.boxes.find((b) => b.title === 'Job Desk')!;
desk.rect.x += 300; desk.text.x += 200;
const rejects = {
  removedLink: wrongPage.links,
  renamedElement: wrongPage.elements,
  recolouredInOneView: matching(wrong),
  movedBox: layoutFaults(moved),
  pngWithAnUnlistedArrow: pngFaults(images.inside!, { ...good, arrows: good.arrows.slice(1) }).unexplained > 0,
  pngWithoutAnArrow: pngFaults(images.inside!, { ...good, arrows: [...good.arrows, { ...good.arrows[0]!, label: 'ghost', labelRect: null, points: good.arrows[0]!.points.map(([x, y]) => [x, y + 260]) }] }).faults.some((f) => f.includes('ghost')),
};
details.rejects = rejects;
if (Object.values(rejects).some((r) => r === false || (Array.isArray(r) && r.length === 0))) failures.push('the judge accepted wrong input');

// Recorded behaviour. These commands do not depend on each other, so they run side by side.
const later = (args: string[]) => new Promise<number>((done) => { spawn(bin, args, { env: likec4Env, stdio: 'ignore' }).on('close', (code) => done(code ?? -1)); });
const variant = async (name: string, changes: [file: string, from: string, to: string][]): Promise<Exported> => {
  const dir = `output/variants/${name}`;
  mkdirSync(dir, { recursive: true });
  cpSync('model', dir, { recursive: true });
  for (const [file, from, to] of changes) edit(`${dir}/${file}`, from, to);
  const out = `output/variants/${name}.json`;
  const exit = await later(['export', 'json', '-o', out, dir]);
  if (exit !== 0) throw new Error(`${name}: export exited ${exit}`);
  return JSON.parse(readFileSync(out, 'utf8')) as Exported;
};
const moves = (a: JsonView, b: JsonView) => {
  const shared = a.nodes.flatMap((n) => { const m = b.nodes.find((x) => x.id === n.id); return m && n.children.length === 0 ? [Math.hypot(m.x - n.x, m.y - n.y)] : []; });
  return { boxes: shared.length, moved: shared.filter((d) => d > 0.5).length, furthest: Math.round(Math.max(...shared)), canvas: [`${a.bounds.width}x${a.bounds.height}`, `${b.bounds.width}x${b.bounds.height}`] };
};
const [grown, extra, parentLink] = await Promise.all([variant('grown', [['model.c4', "    files = store", "    review = service 'Review Page'\n    files = store"], ['model.c4', "  mail -> viewer", "  studio.web -> studio.review 'shows'\n  mail -> viewer"]]),
  variant('extra-views', [['views.c4', 'view worker of', `view star of studio { include * }
  view named extends inside { include studio.worker -> studio.files with { title 'writes and reads' } }
  view highlight extends inside { style * { color muted } style studio.api { color red } }
  view worker of`]]),
  variant('parent-link', [['model.c4', "  mail -> viewer 'delivers'", "  mail -> viewer 'delivers'\n  studio -> mail 'bills'"]])]);
const labelsOf = (v: JsonView): string[] => fromJson(v).arrows;
const written = (name: string, text: string) => { const dir = `output/broken/${name}`; mkdirSync(dir, { recursive: true }); if (text) writeFileSync(`${dir}/m.c4`, text); return dir; };
const head = "specification { element box }\n";
const broken = Object.fromEntries(await Promise.all(Object.entries({
  misspelledTarget: `${head}model { a = box 'A' b = box 'B' a -> c 'x' }\nviews { view v { include * } }`,
  misspelledInclude: `${head}model { a = box 'A' b = box 'B' a -> b 'x' }\nviews { view v { include a, bb } }`,
  duplicateName: `${head}model { a = box 'First' a = box 'Second' }\nviews { view v { include * } }`,
  missingBrace: `${head}model { a = box 'A'\nviews { view v { include * } }`,
  emptyFolder: '',
}).map(async ([name, text]) => {
  const dir = written(name, text);
  const out = `output/broken/${name}.json`;
  const [v, e] = [await later(['validate', dir]), await later(['export', 'json', '-o', out, dir])];
  const view = existsSync(out) ? (JSON.parse(readFileSync(out, 'utf8')) as Exported).views.v : undefined;
  return [name, `validate ${v}, export ${e}, ${view ? `draws ${view.nodes.map((n) => n.title).join(' + ')}, ${view.edges.length} links` : 'view v is not drawn'}`];
})));
const missingFolder = `validate ${run(['validate', 'output/no-such-folder']).exit}`;

// Long and non-Latin titles: does the text fit its box, and is any of it cut?
const titles: Record<string, string> = {
  long: 'A title that goes on for a good deal longer than anyone should write on a box in a video',
  veryLong: Array.from({ length: 40 }, (_, i) => `word${i}`).join(' '),
  unbroken: 'render_worker_with_an_identifier_that_never_breaks_anywhere',
  japanese: 'レンダリング担当', arabic: 'خادم العرض', cyrillic: 'Сервер рендера', emoji: 'Worker 👩‍💻', markup: 'a < b & c',
};
mkdirSync('output/titles', { recursive: true });
writeFileSync('output/titles/m.c4', `${head}model {\n${Object.entries(titles).map(([k, t]) => `  ${k} = box '${t}'`).join('\n')}\n}\nviews { view v { include * } }`);
must(['export', 'png', '--flat', '-f', 'v', '-o', 'output/titles', 'output/titles']);
const titled = (await read('output/titles', ['v'])).v!;
const fits = Object.fromEntries(Object.entries(titles).map(([k, t]) => {
  const b = titled.boxes.find((x) => x.title === t);
  return [k, b ? `${b.rect.w}x${b.rect.h}: ${b.clipped ? 'cut off' : layoutFaults({ size: titled.size, boxes: [b], arrows: [] }).length ? 'spills out' : 'fits'}` : 'title changed'];
}));
const embedded = [...new Set([...readFileSync(`${root}/__app__/src/fonts.css`, 'utf8').matchAll(/font-family: "([^"]+)"/g)].map((m) => m[1]!))];

must(['export', 'png', '--flat', '--dark', '-o', 'output/dark', 'model']);
const dark = await pixels('output/dark/inside.png');
const alpha = (p: { data: Buffer }): number => p.data[3]!;
const darkFills = Object.fromEntries(good.boxes.filter((b) => !b.container).map((b) => [b.title, pixelFill(dark, b)]));

const result = {
  checks: {
    'elements, JSON': check('elements, JSON', inJson.elements), 'elements, page': check('elements, page', inPage.elements),
    'links, JSON': check('links, JSON', inJson.links), 'links, page': check('links, page', inPage.links),
    'labels, page': check('labels, page', inPage.labels, true),
    'matching, page': check('matching, page', matching(drawn)), 'matching, pixels': check('matching, pixels', matching(drawn, true)),
    layout: check('layout', views.flatMap((v) => layoutFaults(drawn[v]!).map((f) => `${v}: ${f}`))),
    'PNG against page': check('PNG against page', views.flatMap((v) => pngs[v]!.faults.map((f) => `${v}: ${f}`))),
    repeat: check('repeat', repeat), offline, network: traced, 'page requests': check('page requests', pageHosts),
    'DOT to SVG': check('DOT to SVG', dotFaults), 'D2 words and links': check('D2 words and links', d2Faults.words), 'D2 colours': check('D2 colours', d2Faults.colours, true),
  },
  rejects: { ...rejects, movedBox: rejects.movedBox.length > 0 },
  counts: Object.fromEntries(views.map((v) => { const c = contents(drawn[v]!); return [v, `${c.boxes.length} boxes, ${c.containers.length} containers, ${c.arrows.length} arrows`]; })),
  colours,
  recorded: {
    filesExported: readdirSync('output/png').sort(),
    background: `alpha ${alpha(images.inside!)} light, ${alpha(dark)} dark`,
    darkLeafFillsChanged: Object.keys(darkFills).filter((k) => darkFills[k] !== colours[k]).length,
    pixelsPerUnit: images.inside!.width / good.size.w,
    includeStarLeavesOut: difference(labelsOf(json.views.inside!), labelsOf(extra.views.star!)),
    mergedLinkGivenATitle: labelsOf(extra.views.named!).filter((l) => l.includes('Frame Store')),
    linkOnAParent: Object.fromEntries(views.map((v) => [v, difference(labelsOf(json.views[v]!), labelsOf(parentLink.views[v]!))])),
    highlight: { boxesMoved: moves(extra.views.inside!, extra.views.highlight!).moved, colours: Object.fromEntries(extra.views.highlight!.nodes.map((n) => [n.title, n.color])) },
    broken: { ...broken, missingFolder }, titles: fits, embeddedFonts: embedded,
  },
};
details.layoutAfterAddingOneElement = Object.fromEntries(views.map((v) => [v, moves(json.views[v]!, grown.views[v]!)]));
details.darkFills = darkFills;
details.exportedSizes = Object.fromEntries(views.map((v) => [v, `${images[v]!.width}x${images[v]!.height}`]));
console.log('one element added:', JSON.stringify(details.layoutAfterAddingOneElement));
writeFileSync('output/result.json', `${JSON.stringify(result, null, 2)}\n`);
writeFileSync('output/details.json', `${JSON.stringify(details, null, 2)}\n`);

// Contact sheet: the three views, one dark, the DOT route drawn by Chromium, and the titles.
await page.setContent(`<body style="margin:0;background:#fff">${readFileSync('output/dot/inside.svg', 'utf8').replace(/^[\s\S]*?<svg/, '<svg')}</body>`);
await page.locator('svg').screenshot({ path: 'output/dot-inside.png' });
await browser.close();
const cells = ['output/png/overview.png', 'output/png/inside.png', 'output/png/worker.png', 'output/dark/inside.png', 'output/dot-inside.png', 'output/titles/v.png'];
const [w, h] = [900, 520];
const tiles = await Promise.all(cells.map(async (f, i) => ({ input: await sharp(f).resize(w - 20, h - 20, { fit: 'contain', background: i === 3 ? '#111' : '#fff' }).flatten({ background: i === 3 ? '#111' : '#fff' }).toBuffer(), left: (i % 2) * w + 10, top: Math.floor(i / 2) * h + 10 })));
await sharp({ create: { width: 2 * w, height: 3 * h, channels: 3, background: '#bbb' } }).composite(tiles).png().toFile('output/contact-sheet.png');
if (known.length) console.log(`known failures: ${known.join(', ')}`);
if (failures.length) { console.error(`failed: ${failures.join(', ')}`); process.exit(1); }
