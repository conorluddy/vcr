import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ElkModule, { type ElkNode, type LayoutOptions } from 'elkjs';
import sharp from 'sharp';
import { check, flatten, overlappingSiblings, sameRoutes, type Failures, type Flat } from './geometry.js';
import { pipeline, randomFlat, randomNested } from './graphs.js';

// elkjs is CommonJS; its types put the constructor on `default`, and at run time both names are the same function.
const elk = new ElkModule.default();
const NESTED: LayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
};
const layout = async (graph: ElkNode, options: LayoutOptions): Promise<ElkNode> =>
  elk.layout({ ...graph, layoutOptions: options });

if (process.argv[2] === '--print') {
  process.stdout.write(JSON.stringify(await layout(pipeline(), NESTED)));
  process.exit(0);
}

const GRAPHS = 60;
const names = (failures: Failures) => Object.entries(failures).filter(([, list]) => list.length > 0).map(([name]) => name);

// ---- geometry -------------------------------------------------------------------------------------------------------
function inputsKept(before: ElkNode, after: ElkNode): boolean {
  if (!before.children?.length && (before.width !== after.width || before.height !== after.height)) return false;
  if (before.layoutOptions?.['elk.portConstraints'] === 'FIXED_POS'
    && !before.ports!.every((port, i) => port.x === after.ports![i]!.x && port.y === after.ports![i]!.y)) return false;
  return (before.children ?? []).every((child, i) => inputsKept(child, after.children![i]!));
}
async function geometry(make: () => ElkNode) {
  const laidOut = await layout(make(), NESTED);
  const flat = flatten(laidOut);
  const inRoot = flatten(await layout(make(), { ...NESTED, 'elk.json.edgeCoords': 'ROOT' }), 'root');
  return {
    laidOut, flat,
    failures: {
      inputs_kept: inputsKept(make(), laidOut) ? [] : ['size or fixed port changed'],
      ...check(flat),
      matches_root_mode: sameRoutes(flat, inRoot) ? [] : ['routes differ'],
    },
  };
}
const main = await geometry(pipeline);
const failingGraphs: Record<string, number> = Object.fromEntries(Object.keys(main.failures).map((name) => [name, 0]));
const failureLog: string[] = [];
let routes = 0;
let movedContainers = 0;
for (let seed = 1; seed <= GRAPHS; seed++) {
  const { failures, flat, laidOut } = await geometry(() => randomNested(seed));
  routes += flat.routes.length;
  movedContainers += laidOut.edges!.filter((edge) => edge.container !== 'root').length;
  for (const [name, list] of Object.entries(failures)) {
    if (list.length > 0) {
      failingGraphs[name]!++;
      failureLog.push(`seed ${seed} ${name}: ${list.join('; ')}`);
    }
  }
}

// ---- the checks can fail --------------------------------------------------------------------------------------------
const moved = structuredClone(main.laidOut);
const author = moved.children!.find((node) => node.id === 'author')!;
const [script, scene] = author.children!;
script!.x = scene!.x! + 10;
script!.y = scene!.y! + 10;
const blocked = flatten(main.laidOut);
const long = blocked.routes.find((route) => route.id === 'e.notes')!;
const middle = long.points[Math.floor(long.points.length / 2)]!;
Object.assign(blocked.nodes.get('assets')!, { x: middle.x - 20, y: middle.y - 20 });
const wrongInputs = {
  routes_read_from_where_declared: names(check(flatten(main.laidOut, 'declared'))),
  node_moved_onto_sibling: names(check(flatten(moved))),
  node_moved_onto_route: names(check(blocked)),
  polyline_routing: names(check(flatten(await layout(pipeline(), { ...NESTED, 'elk.edgeRouting': 'POLYLINE' })))),
};

// ---- stability ------------------------------------------------------------------------------------------------------
const reference = JSON.stringify(main.laidOut);
// elkjs leaves an object counter named `$H` on the root and every node. It grows with each call in a process.
const withoutCounter = (json: string) => JSON.stringify(JSON.parse(json, (key, value: unknown) => (key === '$H' ? undefined : value)));
const repeats: string[] = [];
for (let i = 0; i < 10; i++) repeats.push(JSON.stringify(await layout(pipeline(), NESTED)));
const secondProcess = execFileSync(process.execPath, [...process.execArgv, import.meta.filename, '--print'], { encoding: 'utf8' });
repeats.push(secondProcess);
const repeatIdentical = repeats.every((json) => json === reference);
const repeatIdenticalWithoutCounter = repeats.every((json) => withoutCounter(json) === withoutCounter(reference));
const input = pipeline();
const inputBefore = JSON.stringify(input);
await elk.layout(input, { layoutOptions: NESTED });
const inputChanged = JSON.stringify(input) !== inputBefore;

const FLAT: LayoutOptions = { 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.edgeRouting': 'ORTHOGONAL' };
const MODEL_ORDER = { ...FLAT, 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES' };
const FORCED = { ...MODEL_ORDER, 'elk.layered.crossingMinimization.forceNodeModelOrder': 'true' };
const INTERACTIVE = {
  ...FLAT,
  'elk.layered.cycleBreaking.strategy': 'INTERACTIVE',
  'elk.layered.layering.strategy': 'INTERACTIVE',
  'elk.layered.crossingMinimization.strategy': 'INTERACTIVE',
};
const settings: Record<string, { options: LayoutOptions; passPrevious?: boolean }> = {
  default: { options: FLAT },
  model_order: { options: MODEL_ORDER },
  forced_model_order: { options: FORCED },
  forced_model_order_no_greedy_switch: {
    options: { ...FORCED, 'elk.layered.crossingMinimization.greedySwitch.type': 'OFF' },
  },
  interactive: { options: INTERACTIVE, passPrevious: true },
  interactive_with_placement: {
    options: { ...INTERACTIVE, 'elk.layered.nodePlacement.strategy': 'INTERACTIVE' }, passPrevious: true,
  },
};

/** Hand the previous positions back in, with the new node half way between its two neighbours. */
function withPrevious(graph: ElkNode, previous: Flat): ElkNode {
  const at = (id: string) => previous.nodes.get(id)!;
  const [into, out] = graph.edges!.slice(-2);
  const a = at(into!.sources[0]!);
  const b = at(out!.targets[0]!);
  for (const node of graph.children!) {
    const position = node.id === 'new' ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : at(node.id);
    node.x = position.x;
    node.y = position.y;
  }
  return graph;
}
/** Pairs of existing nodes that changed places: up/down within a shared column, or left/right between columns. */
function swaps(before: Flat, after: Flat): { inLayer: number; acrossLayers: number } {
  const ids = [...before.nodes.keys()].filter((id) => id !== 'root');
  const found = { inLayer: 0, acrossLayers: 0 };
  ids.forEach((id, i) => {
    for (const other of ids.slice(i + 1)) {
      const [a, b, c, d] = [before.nodes.get(id)!, before.nodes.get(other)!, after.nodes.get(id)!, after.nodes.get(other)!];
      const shared = (p: typeof a, q: typeof a) => Math.abs(p.x - q.x) < p.width;
      if (shared(a, b) && shared(c, d) && Math.sign(a.y - b.y) !== Math.sign(c.y - d.y)) found.inLayer++;
      if (!shared(a, b) && !shared(c, d) && Math.sign(a.x - b.x) !== Math.sign(c.x - d.x)) found.acrossLayers++;
    }
  });
  return found;
}
const stability: Record<string, Record<string, number>> = {};
for (const [name, { options, passPrevious }] of Object.entries(settings)) {
  const jumps: number[] = [];
  const largest: number[] = [];
  const graphs = { with_in_layer_swap: 0, with_cross_layer_swap: 0, with_overlap: 0 };
  for (let seed = 1; seed <= GRAPHS; seed++) {
    // The first layout has no previous positions, so the interactive settings start from the default one.
    const before = flatten(await layout(randomFlat(seed, false), passPrevious ? FLAT : options));
    const grown = randomFlat(seed, true);
    const after = flatten(await layout(passPrevious ? withPrevious(grown, before) : grown, options));
    const each = [...before.nodes.values()].filter((node) => node.id !== 'root').map((node) => {
      const now = after.nodes.get(node.id)!;
      return Math.hypot(now.x - node.x, now.y - node.y);
    });
    jumps.push(...each);
    largest.push(Math.max(...each));
    const swapped = swaps(before, after);
    if (swapped.inLayer > 0) graphs.with_in_layer_swap++;
    if (swapped.acrossLayers > 0) graphs.with_cross_layer_swap++;
    if (overlappingSiblings(after).length > 0) graphs.with_overlap++;
  }
  jumps.sort((a, b) => a - b);
  largest.sort((a, b) => a - b);
  stability[name] = {
    ...graphs,
    median_jump_px: Math.round(jumps[Math.floor(jumps.length / 2)]!),
    median_largest_jump_px: Math.round(largest[Math.floor(largest.length / 2)]!),
    largest_jump_px: Math.round(largest.at(-1)!),
  };
}
let reorderChanges = 0;
for (let seed = 1; seed <= GRAPHS; seed++) {
  const first = randomFlat(seed, false);
  const reversed = randomFlat(seed, false);
  reversed.children!.reverse();
  const a = flatten(await layout(first, FLAT));
  const b = flatten(await layout(reversed, FLAT));
  if ([...a.nodes.values()].some((node) => node.x !== b.nodes.get(node.id)!.x || node.y !== b.nodes.get(node.id)!.y)) reorderChanges++;
}

/** Which leaf ends up furthest left? The pipeline has a loop, so elkjs must choose an edge to run backwards. */
async function leftmost(options: LayoutOptions): Promise<string> {
  const flat = flatten(await layout(pipeline(), options));
  const broken = names(check(flat));
  if (broken.length > 0) return `failed ${broken.join(', ')}`;
  return [...flat.nodes.values()].filter((node) => node.id !== 'root' && !node.group).sort((a, b) => a.x - b.x)[0]!.id;
}
const cycle = {
  default_leftmost: await leftmost(NESTED),
  model_order_leftmost: await leftmost({ ...NESTED, 'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER' }),
};
// Compare the coordinates: the returned root also echoes the options, so the whole JSON would always differ.
const places = (graph: ElkNode) => JSON.stringify([...flatten(graph).nodes.values()].map(({ id, x, y }) => [id, x, y]));
const misspelt = await layout(pipeline(), { ...NESTED, 'elk.layerd.cycleBreaking.strategy': 'MODEL_ORDER' });
const misspeltIgnored = places(misspelt) === places(main.laidOut);

// ---- drawing --------------------------------------------------------------------------------------------------------
function draw(flat: Flat): string {
  const root = flat.nodes.get('root')!;
  const parts = [`<rect width="100%" height="100%" fill="#f6f4ee"/>`];
  for (const node of flat.nodes.values()) {
    if (node === root) continue;
    parts.push(`<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="4" fill="${node.group ? '#1d3557' : '#fff'}" fill-opacity="${node.group ? 0.08 : 1}" stroke="#1d3557" stroke-width="1.5"/>`);
    parts.push(node.group
      ? `<text x="${node.x + 10}" y="${node.y + 20}">${node.id}</text>`
      : `<text x="${node.x + node.width / 2}" y="${node.y + node.height / 2 + 5}" text-anchor="middle">${node.id}</text>`);
  }
  for (const route of flat.routes) {
    parts.push(`<polyline points="${route.points.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#c1121f" stroke-width="2"/>`);
    const end = route.points.at(-1)!;
    parts.push(`<circle cx="${end.x}" cy="${end.y}" r="3.5" fill="#c1121f"/>`);
  }
  for (const port of flat.ports.values()) {
    parts.push(`<rect x="${port.x}" y="${port.y}" width="${port.width}" height="${port.height}" fill="none" stroke="#1d3557"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 ${root.width + 20} ${root.height + 20}" width="${root.width + 20}" height="${root.height + 20}" font-family="sans-serif" font-size="14">${parts.join('\n')}</svg>`;
}
const drawing = draw(main.flat);
writeFileSync('output/pipeline.svg', drawing);
writeFileSync('output/pipeline-wrong-origin.svg', draw(flatten(main.laidOut, 'declared')));
writeFileSync('output/pipeline.json', JSON.stringify(main.laidOut, null, 2));
await sharp(Buffer.from(drawing), { density: 108 }).png().toFile('output/pipeline.png');
await sharp(Buffer.from(draw(flatten(main.laidOut, 'declared'))), { density: 108 }).png().toFile('output/pipeline-wrong-origin.png');

// ---- report ---------------------------------------------------------------------------------------------------------
const packageJson = createRequire(import.meta.url).resolve('elkjs/package.json');
const version = (JSON.parse(readFileSync(packageJson, 'utf8')) as { version: string }).version;
const expectedWrong = {
  routes_read_from_where_declared: 'routes_meet_ports', node_moved_onto_sibling: 'siblings_clear',
  node_moved_onto_route: 'routes_clear', polyline_routing: 'routes_axis_aligned',
} as const;
const passed = {
  pipeline_geometry: names(main.failures).length === 0,
  random_geometry: Object.values(failingGraphs).every((count) => count === 0),
  wrong_inputs_caught: Object.entries(expectedWrong).every(([name, wanted]) => wrongInputs[name as keyof typeof wrongInputs].includes(wanted)),
  repeat_identical: repeatIdentical,
  repeat_identical_ignoring_counter: repeatIdenticalWithoutCounter,
  forced_order_kept: stability['forced_model_order']!['with_in_layer_swap'] === 0,
  forced_order_kept_without_greedy_switch: stability['forced_model_order_no_greedy_switch']!['with_in_layer_swap'] === 0,
};
const result = {
  elkjs: version,
  passed,
  pipeline: {
    nodes: main.flat.nodes.size - 1, ports: main.flat.ports.size, routes: main.flat.routes.length,
    routes_not_relative_to_root: main.laidOut.edges!.filter((edge) => edge.container !== 'root').map((edge) => `${edge.id}: ${edge.container}`),
    failures: names(main.failures),
  },
  random_nested: { graphs: GRAPHS, routes, routes_not_relative_to_root: movedContainers, failing_graphs: failingGraphs },
  wrong_inputs_fail: wrongInputs,
  one_node_added: { graphs: GRAPHS, ...stability },
  pipeline_loop: cycle,
  misspelt_option_silently_ignored: misspeltIgnored,
  layout_changes_its_input: inputChanged,
  reversed_node_list_changes_layout: reorderChanges,
};
writeFileSync('output/result.json', `${JSON.stringify(result, null, 2)}\n`);
writeFileSync('output/failures.txt', failureLog.join('\n'));
for (const [name, ok] of Object.entries(passed)) console.log(`${ok ? 'pass' : 'FAIL'} ${name}`);
