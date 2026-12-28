// Runs every operator from glsl-tone-map (WebGL2) and wgsl-tone-map (WebGPU) on the same HDR colours, reads
// 32-bit floats back and judges them against references.ts and three.js's own shader chunk.
// Writes output/result.json (facts for expected/), output/measured.json and output/contact.png.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { hostname } from "node:os";
import { chromium, type Page } from "playwright";
import { ShaderChunk } from "three";
import * as glsl from "glsl-tone-map";
import * as wgsl from "wgsl-tone-map";
import {
  encodeSrgb,
  gt7AsFilament,
  HDR_PEAK,
  HDR_REFERENCES,
  hejlAsBakingLab,
  rec709ToRec2020,
  REFERENCES,
  type Operator,
  type Rgb,
} from "./references.js";

// === SETTINGS, fixed before the first run ===

const TOLERANCE = 0.0005;
const GT7_TOLERANCE = 0.002;
const MUST_DIFFER = 0.01;
const VISIBLY_DIFFERENT = 0.02;
const WIDTH = 256;
const HEIGHT = 24;
const EXPORT_NAMES = {
  aces: "ACES", acesHill: "ACES_HILL", agx: "AGX", filmic: "FILMIC", gt7: "GT7", hejl: "HEJL", lottes: "LOTTES",
  neutral: "NEUTRAL", reinhard: "REINHARD", reinhard2: "REINHARD2", reinhardJodie: "REINHARD_JODIE",
  uchimura: "UCHIMURA", uncharted2: "UNCHARTED2", unreal: "UNREAL",
} as const;
type Name = keyof typeof EXPORT_NAMES;
const NAMES = Object.keys(EXPORT_NAMES) as Name[];
const WITH_SCALAR: Name[] = ["aces", "filmic", "lottes", "reinhard", "reinhard2", "uchimura", "uncharted2", "unreal"];
/** Operators reached through another string: the call, and the string that defines it. */
const EXTRA_CALLS: Record<string, { from: Name; call: string }> = {
  agxHdr: { from: "agx", call: `agxHdr(c, ${HDR_PEAK}.0)` },
  gt7Hdr: { from: "gt7", call: `gt7Hdr(c, ${HDR_PEAK}.0)` },
  agxGolden: { from: "agx", call: "agxGolden(c)" },
  agxPunchy: { from: "agx", call: "agxPunchy(c)" },
  agxNeedle: { from: "agx", call: "agxNeedle(c)" },
};
const CHROMIUM_ARGS = [
  "--enable-features=Vulkan", "--use-angle=swiftshader", "--use-vulkan=swiftshader",
  "--use-webgpu-adapter=swiftshader", "--disable-vulkan-surface", "--enable-unsafe-webgpu",
];

type Colours = Float32Array; // RGBA per colour
type HarnessWindow = {
  glInfo(): { floatTarget: boolean; renderer: string };
  compileGl(version: string, vertex: string | null, fragment: string): string;
  runGl(fragment: string, input: string, width: number, height: number): string;
  openGpu(): Promise<{ vendor: string; architecture: string } | null>;
  compileGpu(code: string): Promise<string[]>;
  runGpu(code: string, input: string, width: number, height: number): Promise<string>;
  drawSheet(title: string, note: string, cells: { name: string; detail: string; fragment: string }[]): Promise<void>;
};

const require = createRequire(import.meta.url);
const glslOf = (name: Name): string => glsl[EXPORT_NAMES[name]];
const wgslOf = (name: Name): string => wgsl[EXPORT_NAMES[name]];
const toleranceOf = (name: string): number => (name.startsWith("gt7") ? GT7_TOLERANCE : TOLERANCE);

// === MAIN ===

async function main(): Promise<void> {
  const browser = await chromium.launch({ args: CHROMIUM_ARGS });
  try {
    const page = await openHarness(await browser.newPage({ viewport: { width: 1600, height: 1000 } }));
    const gl = await page.evaluate(() => (window as unknown as HarnessWindow).glInfo());
    const gpu = await page.evaluate(() => (window as unknown as HarnessWindow).openGpu());
    if (!gl.floatTarget) throw new Error("no float render target");
    if (!gpu) throw new Error("no WebGPU device");
    const run = new Runner(page);
    const input = buildInput();

    const compile = await checkCompile(page);
    const glOut: Record<string, Colours> = {};
    const gpuOut: Record<string, Colours> = {};
    for (const name of NAMES) {
      glOut[name] = await run.gl(glslOf(name), `${name}(c)`, input);
      gpuOut[name] = await run.gpu(wgslOf(name), `${name}(c)`, input);
    }
    for (const [name, { from, call }] of Object.entries(EXTRA_CALLS)) {
      glOut[name] = await run.gl(glslOf(from), call, input);
      gpuOut[name] = await run.gpu(wgslOf(from), call, input);
    }
    const out = (name: string): Colours => need(glOut[name]);

    // Checks 2 and 6: the operators against their references.
    const references = { ...REFERENCES, ...HDR_REFERENCES };
    const againstReference = mapValues(references, (reference, name) => difference(out(name), apply(reference, input)));

    // Check 3: the same comparison must fail with the wrong reference or a changed constant.
    const nearestWrong = mapValues(REFERENCES, (_, name) =>
      nearest(Object.entries(REFERENCES).filter(([other]) => other !== name).map(
        ([other, reference]) => [other, difference(out(name), apply(reference, input))] as const)));
    const changed = glslOf("aces").replaceAll("2.51", "2.52");
    const changedAces = difference(await run.gl(changed, "aces(c)", input), apply(need(REFERENCES["aces"]), input));

    // Check 4 and the same-name trap: three.js's chunk on the same GPU.
    const three = async (fn: string, exposure = "1.0"): Promise<Colours> =>
      run.gl(ShaderChunk.tonemapping_pars_fragment, `${fn}(c * ${exposure})`, input);
    const threeAces = await three("ACESFilmicToneMapping");
    const threeAgx = await three("AgXToneMapping");
    const againstThree = {
      reinhard: difference(out("reinhard"), await three("ReinhardToneMapping")),
      filmic: difference(out("filmic"), await three("CineonToneMapping")),
      acesHill: difference(out("acesHill"), await three("ACESFilmicToneMapping", "0.6")),
      neutral: difference(out("neutral"), await three("NeutralToneMapping")),
    };
    const sameName = {
      acesHill_vs_three_at_exposure_1: difference(out("acesHill"), threeAces),
      agx_vs_three_at_exposure_1: difference(out("agx"), threeAgx),
      gt7_vs_filament_scaling: difference(out("gt7"), apply(gt7AsFilament, input)),
    };
    const gt7Scaled = difference(await run.gl(glslOf("gt7"), "gt7(c / 2.5)", input), apply(gt7AsFilament, input));

    // Check 5: the WGSL port.
    const wgslAgainstGlsl = mapValues(glOut, (colours, name) => difference(colours, need(gpuOut[name])));
    // Added after the first run, to explain gt7Hdr: its PQ encode and decode should cancel, on 1 to 10 (nits / 100).
    const pqGreys = pack(Array.from({ length: WIDTH }, (_, i): Rgb => [1 + (9 * i) / 255, 1 + (9 * i) / 255, 1 + (9 * i) / 255]));
    const pqRoundTrip = difference(pqGreys,
      await run.gl(glslOf("gt7"), "gt7EotfSt2084(gt7InverseEotfSt2084(c))", pqGreys, WIDTH, 1));
    const wrongPort = difference(out("acesHill"), need(gpuOut["aces"]));

    // Check 7: one-channel versions, on the grey row.
    const greys = input.slice(0, WIDTH * 4);
    const scalars: Record<string, number> = {};
    for (const name of WITH_SCALAR) {
      const vector = out(name).slice(0, WIDTH * 4);
      const glScalar = await run.gl(glslOf(name), `vec3(${name}(c.r))`, greys, WIDTH, 1);
      const gpuScalar = await run.gpu(wgslOf(name), `vec3f(${name}Scalar(c.r))`, greys, WIDTH, 1);
      scalars[name] = Math.max(difference(vector, glScalar), difference(vector, gpuScalar));
    }

    // Check 8: repeat.
    let repeats = true;
    for (const name of NAMES) {
      const again = await run.gl(glslOf(name), `${name}(c)`, input);
      repeats &&= Buffer.from(again.buffer).equals(Buffer.from(out(name).buffer));
    }

    const gamma = gammaTrap(out);
    const silent = await silentInputs(run);
    const exposure = await exposureOrder(run);
    const primaries = await wrongPrimaries(run);
    const peaks = mapValues(EXPORT_NAMES, (_, name) => maximum(out(name)));

    const failing = (values: Record<string, number>): string[] =>
      Object.keys(values).filter((name) => !(need(values[name]) <= toleranceOf(name)));
    const result = {
      versions: { "glsl-tone-map": versionOf("glsl-tone-map"), "wgsl-tone-map": versionOf("wgsl-tone-map") },
      colours: WIDTH * HEIGHT,
      compile,
      operators_matching_reference: Object.keys(references).filter((name) => !failing(againstReference).includes(name)),
      operators_missing_reference_tolerance: failing(againstReference),
      operators_without_reference: NAMES.filter((name) => !(name in REFERENCES)),
      control_every_wrong_reference_misses: Object.values(nearestWrong).every(({ difference: d }) => d > MUST_DIFFER),
      control_changed_constant_fails: changedAces > TOLERANCE,
      three_mismatches: failing(againstThree),
      wgsl_mismatches: failing(wgslAgainstGlsl),
      control_wrong_port_fails: wrongPort > MUST_DIFFER,
      scalar_mismatches: failing(scalars),
      repeat_identical: repeats,
      same_name_different_picture: mapValues(sameName, (d) => d > VISIBLY_DIFFERENT),
      gt7_at_input_over_2_5_equals_filament: gt7Scaled <= GT7_TOLERANCE,
      unreal_is_display_encoded: gamma.unreal_decoded_vs_aces_rms < gamma.unreal_as_linear_vs_aces_rms / 2,
      outputs_above_1: NAMES.filter((name) => need(peaks[name]) > 1.0001),
      exposure_after_differs_from_before: Object.values(exposure).every((d) => d > MUST_DIFFER),
      wrong_primaries: {
        grey_within_1_level: Object.values(primaries).every(({ grey }) => grey <= 1),
        colour_off_by_10_levels_or_more: Object.values(primaries).every(({ colour }) => colour >= 10),
      },
      negative_input: silent.facts,
    };
    const measured = {
      hostname: hostname(), chromium: browser.version(), renderer: gl.renderer, webgpu: gpu,
      tolerance: { default: TOLERANCE, gt7: GT7_TOLERANCE },
      againstReference, gt7HdrWorst: worst(out("gt7Hdr"), apply(need(HDR_REFERENCES["gt7Hdr"]), input), input), pqRoundTrip, nearestWrong, changedAces, hejl_vs_bakinglab_constant: difference(out("hejl"), apply(hejlAsBakingLab, input)),
      againstThree, sameName, gt7Scaled, wgslAgainstGlsl, wrongPort, scalars, gamma, peaks, exposure, primaries,
      silent: silent.table, mid_grey: mapValues(EXPORT_NAMES, (_, name) => at(out(name), greyIndex(0.18))[0]),
    };
    writeFileSync("output/result.json", `${JSON.stringify(result, null, 2)}\n`);
    writeFileSync("output/measured.json", `${JSON.stringify(measured, null, 2)}\n`);
    await drawSheet(page);
    const expected = existsSync("expected/result.json") ? readFileSync("expected/result.json", "utf8") : "{}";
    const known = (JSON.parse(expected) as Partial<typeof result>).operators_missing_reference_tolerance ?? [];
    for (const name of failing(againstReference)) {
      const label = known.includes(name) ? "KNOWN FAIL" : "FAIL";
      console.log(`${label}: ${name} is ${need(againstReference[name]).toFixed(5)} from its reference, limit ${toleranceOf(name)}`);
    }
  } finally {
    await browser.close();
  }
}

// === RUNNING SHADERS ===

class Runner {
  constructor(private readonly page: Page) {}

  async gl(library: string, call: string, input: Colours, width = WIDTH, height = HEIGHT): Promise<Colours> {
    const fragment = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D source;
out vec4 result;
${library}
void main() { vec3 c = texelFetch(source, ivec2(gl_FragCoord.xy), 0).rgb; result = vec4(${call}, 1.0); }`;
    const text = await this.page.evaluate(
      ([f, i, w, h]) => (window as unknown as HarnessWindow).runGl(f, i, w, h),
      [fragment, toBase64(input), width, height] as const,
    );
    return fromBase64(text);
  }

  async gpu(library: string, call: string, input: Colours, width = WIDTH, height = HEIGHT): Promise<Colours> {
    const code = `${library}
@fragment fn fragmentMain(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let c = textureLoad(source, vec2i(p.xy), 0).rgb;
  return vec4f(${call}, 1.0);
}`;
    const text = await this.page.evaluate(
      ([f, i, w, h]) => (window as unknown as HarnessWindow).runGpu(f, i, w, h),
      [code, toBase64(input), width, height] as const,
    );
    return fromBase64(text);
  }
}

/** Serves the page on a made-up localhost origin, which counts as secure, so WebGPU is offered. No network. */
async function openHarness(page: Page): Promise<Page> {
  const font = (weight: number): Buffer =>
    readFileSync(require.resolve(`@fontsource/inter/files/inter-latin-${weight}-normal.woff2`));
  await page.route("**/*", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") return route.fulfill({ contentType: "text/html", body: readFileSync("harness.html", "utf8") });
    const weight = /^\/inter-(\d+)\.woff2$/.exec(pathname)?.[1];
    if (weight) return route.fulfill({ contentType: "font/woff2", body: font(Number(weight)) });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto("http://localhost/");
  return page;
}

async function checkCompile(page: Page): Promise<Record<string, unknown>> {
  const compile = (version: "webgl" | "webgl2", body: string, call: string): Promise<string> => {
    const old = version === "webgl";
    const head = old ? "precision highp float;" : "#version 300 es\nprecision highp float;\nout vec4 result;";
    const fragment = `${head}\n${body}\nvoid main() { ${old ? "gl_FragColor" : "result"} = vec4(${call}, 1.0); }`;
    return page.evaluate(
      ([v, vertex, f]) => (window as unknown as HarnessWindow).compileGl(v, vertex, f),
      [version, old ? "void main() { gl_Position = vec4(0.0); }" : null, fragment] as const,
    );
  };
  const failed = async (version: "webgl" | "webgl2"): Promise<string[]> => {
    const names: string[] = [];
    for (const name of NAMES) {
      if ((await compile(version, glslOf(name), `${name}(gl_FragCoord.xyz)`)) !== "ok") names.push(name);
    }
    return names;
  };
  const every = NAMES.map((name) => `${name}(gl_FragCoord.xyz)`).join(" + ");
  const wgslErrors = await page.evaluate(
    (code) => (window as unknown as HarnessWindow).compileGpu(code), NAMES.map(wgslOf).join("\n"));
  const withThree: string[] = [];
  for (const name of NAMES) {
    const body = `${ShaderChunk.tonemapping_pars_fragment}\n${glslOf(name)}`;
    if ((await compile("webgl2", body, `${name}(gl_FragCoord.xyz)`)) !== "ok") withThree.push(name);
  }
  const fileOf = (pack: string, name: Name, extension: string): string =>
    readFileSync(require.resolve(`${pack}/${name}.${extension}`), "utf8").replace(/^#pragma glslify.*$/m, "").trim();
  return {
    webgl2_failures: await failed("webgl2"),
    webgl1_failures: await failed("webgl"),
    all_14_glsl_together: await compile("webgl2", NAMES.map(glslOf).join("\n"), every),
    all_14_wgsl_together_errors: wgslErrors.length,
    clash_with_three_tonemapping_chunk: withThree,
    files_differing_from_strings: NAMES.filter((name) =>
      fileOf("glsl-tone-map", name, "glsl") !== glslOf(name).trim() ||
      fileOf("wgsl-tone-map", name, "wgsl") !== wgslOf(name).trim()),
  };
}

// === INPUT ===

/** Row 0 grey, rows 1 to 6 pure hues, the rest seeded random colours; all from 2^-10 to 2^6. */
function buildInput(): Colours {
  const hues: Rgb[] = [[1, 1, 1], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [1, 0, 1]];
  const random = seededRandom(20261228);
  const colours: Rgb[] = [];
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const hue = hues[y];
      const level = 2 ** (-10 + (16 * x) / (WIDTH - 1));
      const channel = (): number => 2 ** (-10 + 16 * random());
      colours.push(hue ? [hue[0] * level, hue[1] * level, hue[2] * level] : [channel(), channel(), channel()]);
    }
  }
  return pack(colours);
}

function greyIndex(level: number): number {
  return Math.round(((Math.log2(level) + 10) / 16) * (WIDTH - 1));
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

// === TRAPS ===

function gammaTrap(out: (name: string) => Colours): {
  unreal_as_linear_vs_aces_rms: number;
  unreal_decoded_vs_aces_rms: number;
  mid_grey_levels: { encoded_once: number; encoded_twice: number };
} {
  const rms = (decode: (x: number) => number): number => {
    let sum = 0;
    for (let i = 0; i < WIDTH; i += 1) sum += (decode(at(out("unreal"), i)[0]) - at(out("aces"), i)[0]) ** 2;
    return Math.sqrt(sum / WIDTH);
  };
  const midGrey = at(out("unreal"), greyIndex(0.18))[0];
  return {
    unreal_as_linear_vs_aces_rms: rms((x) => x),
    unreal_decoded_vs_aces_rms: rms((x) => x ** 2.2),
    mid_grey_levels: { encoded_once: Math.round(255 * midGrey), encoded_twice: Math.round(255 * encodeSrgb(midGrey)) },
  };
}

async function silentInputs(run: Runner): Promise<{ table: Record<string, Record<string, string[]>>; facts: unknown }> {
  const cases: Record<string, Rgb> = {
    one_negative_channel: [-0.1, 0.3, 0.6],
    same_with_zero: [0, 0.3, 0.6],
    all_minus_half: [-0.5, -0.5, -0.5],
    nan_red: [NaN, 0.3, 0.6],
    infinite: [Infinity, Infinity, Infinity],
    half_float_maximum: [65504, 65504, 65504],
    "1e20": [1e20, 1e20, 1e20],
    black: [0, 0, 0],
  };
  const keys = Object.keys(cases);
  const input = pack([...Object.values(cases), ...Array.from({ length: 16 - keys.length }, (): Rgb => [0, 0, 0])]);
  const table: Record<string, Record<string, string[]>> = {};
  const unchangedByClamp: string[] = [];
  const whiteFromNegative: string[] = [];
  for (const name of NAMES) {
    const gl = await run.gl(glslOf(name), `${name}(c)`, input, 16, 1);
    const gpu = await run.gpu(wgslOf(name), `${name}(c)`, input, 16, 1);
    const show = (colour: Rgb): string => colour.map((x) => (Number.isFinite(x) ? x.toFixed(4) : String(x))).join(" ");
    table[name] = Object.fromEntries(keys.map((key, i) => [key, [show(at(gl, i)), show(at(gpu, i))]]));
    const [negative, zero] = [at(gl, 0), at(gl, 1)];
    if (negative.every((x, i) => Math.abs(x - need(zero[i])) <= toleranceOf(name))) unchangedByClamp.push(name);
    if (at(gl, 2).every((x) => x >= 1)) whiteFromNegative.push(name);
  }
  // Only facts that follow from the arithmetic go to expected/; NaN and infinity depend on the driver.
  return { table, facts: { treated_as_zero_by: unchangedByClamp, minus_half_becomes_white_in: whiteFromNegative } };
}

/** Largest gap between exposing up one stop before the operator and doubling its result, on grey. */
async function exposureOrder(run: Runner): Promise<Record<string, number>> {
  const greys = buildInput().slice(0, WIDTH * 4);
  const gaps: Record<string, number> = {};
  for (const name of NAMES) {
    const before = await run.gl(glslOf(name), `min(${name}(c * 2.0), 1.0)`, greys, WIDTH, 1);
    const after = await run.gl(glslOf(name), `min(${name}(c) * 2.0, 1.0)`, greys, WIDTH, 1);
    gaps[name] = difference(before, after);
  }
  return gaps;
}

/** Feeds Rec. 2020 numbers to operators that expect Rec. 709; errors in 8-bit sRGB levels. */
async function wrongPrimaries(run: Runner): Promise<Record<string, { grey: number; colour: number }>> {
  const patches: Rgb[] = [[0.18, 0.18, 0.18], [1, 1, 1], [0.8, 0.05, 0.05], [0.05, 0.5, 0.1], [0.05, 0.1, 0.7]];
  const pad = Array.from({ length: 16 - patches.length }, (): Rgb => [0, 0, 0]);
  const errors: Record<string, { grey: number; colour: number }> = {};
  for (const name of NAMES) {
    const encode = (x: number): number => Math.round(255 * (name === "unreal" ? Math.min(1, x) : encodeSrgb(x)));
    const right = await run.gl(glslOf(name), `${name}(c)`, pack([...patches, ...pad]), 16, 1);
    const wrong = await run.gl(glslOf(name), `${name}(c)`, pack([...patches.map(rec709ToRec2020), ...pad]), 16, 1);
    const error = (i: number): number =>
      Math.max(...at(right, i).map((x, k) => Math.abs(encode(x) - encode(need(at(wrong, i)[k])))));
    errors[name] = { grey: Math.max(error(0), error(1)), colour: Math.max(error(2), error(3), error(4)) };
  }
  return errors;
}

// === CONTACT SHEET ===

async function drawSheet(page: Page): Promise<void> {
  const cell = (library: string, call: string, encoded = false): string => `#version 300 es
precision highp float;
out vec4 result;
${library}
vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
vec3 patchColour(int i) {
  if (i == 0) return vec3(0.18);
  if (i == 1) return vec3(0.45, 0.25, 0.17);
  if (i == 2) return vec3(0.65, 0.04, 0.03);
  if (i == 3) return vec3(0.07, 0.30, 0.06);
  return vec3(0.04, 0.10, 0.55);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, 110.0 - gl_FragCoord.y);
  float level = exp2(-6.0 + 12.0 * p.x / 540.0);
  vec3 c = vec3(level);
  if (p.y > 34.0) c = hue((p.y - 36.0) / 74.0) * level;
  if (p.x > 550.0) {
    vec2 q = p - vec2(550.0, 0.0);
    c = patchColour(int(q.x / 42.0)) * (q.y > 55.0 ? 8.0 : 1.0);
  } else if (p.x > 540.0 || (p.y > 32.0 && p.y < 36.0)) c = vec3(0.0);
  vec3 mapped = clamp(${call}, 0.0, 1.0);
  ${encoded ? "" : "mapped = mix(12.92 * mapped, 1.055 * pow(mapped, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, mapped));"}
  result = vec4(mapped, 1.0);
}`;
  const chunk = ShaderChunk.tonemapping_pars_fragment;
  const detail = (name: Name): string =>
    name === "unreal" ? "no outside reference; shown without an sRGB encode"
    : name === "reinhardJodie" ? "no outside reference"
    : name === "lottes" || name === "uchimura" ? "matches a derived reference" : "matches its reference";
  const cells = [
    { name: "No tone mapping", detail: "clipped at 1", fragment: cell("", "c") },
    ...NAMES.map((name) => ({ name, detail: detail(name), fragment: cell(glslOf(name), `${name}(c)`, name === "unreal") })),
    { name: "unreal, encoded twice", detail: "the mistake: sRGB encode added", fragment: cell(glslOf("unreal"), "unreal(c)") },
    { name: "three.js AgX", detail: "for comparison with agx", fragment: cell(chunk, "AgXToneMapping(c)") },
    { name: "three.js ACES, exposure 1", detail: "for comparison with acesHill", fragment: cell(chunk, "ACESFilmicToneMapping(c)") },
  ];
  await page.evaluate(
    ([title, note, list]) => (window as unknown as HarnessWindow).drawSheet(title, note, list),
    ["glsl-tone-map 3.0.0 in raw WebGL2",
      "Left: grey and hue ramps, 6 stops below 1.0 to 6 stops above. Right: five colours at 1x (top) and 8x (bottom).",
      cells] as const,
  );
  await page.locator("#sheet").screenshot({ path: "output/contact.png" });
}

// === HELPERS ===

function pack(colours: readonly Rgb[]): Colours {
  return new Float32Array(colours.flatMap((c) => [...c, 1]));
}
function at(colours: Colours, i: number): Rgb {
  return [need(colours[i * 4]), need(colours[i * 4 + 1]), need(colours[i * 4 + 2])];
}
function apply(operator: Operator, input: Colours): Colours {
  return pack(Array.from({ length: input.length / 4 }, (_, i) => operator(at(input, i))));
}
/** Largest absolute difference. A NaN on either side counts as infinitely far. */
function difference(a: Colours, b: Colours): number {
  if (a.length !== b.length) throw new Error("sizes differ");
  let largest = 0;
  for (let i = 0; i < a.length; i += 1) {
    const gap = Math.abs(need(a[i]) - need(b[i]));
    if (Number.isNaN(gap)) return Infinity;
    largest = Math.max(largest, gap);
  }
  return largest;
}
function worst(a: Colours, b: Colours, input: Colours): { input: Rgb; got: Rgb; expected: Rgb } {
  const gap = (i: number): number => Math.max(...at(a, i).map((x, k) => Math.abs(x - need(at(b, i)[k]))));
  let index = 0;
  for (let i = 0; i < a.length / 4; i += 1) if (gap(i) > gap(index)) index = i;
  return { input: at(input, index), got: at(a, index), expected: at(b, index) };
}
function maximum(colours: Colours): number {
  let largest = -Infinity;
  for (let i = 0; i < colours.length / 4; i += 1) largest = Math.max(largest, ...at(colours, i));
  return largest;
}
function nearest(entries: (readonly [string, number])[]): { operator: string; difference: number } {
  const [operator, d] = need(entries.sort((a, b) => a[1] - b[1])[0]);
  return { operator, difference: d };
}
function mapValues<K extends string, V, R>(record: Record<K, V>, f: (value: V, key: K) => R): Record<K, R> {
  return Object.fromEntries((Object.entries(record) as [K, V][]).map(([k, v]) => [k, f(v, k)])) as Record<K, R>;
}
function need<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("missing value");
  return value;
}
function toBase64(colours: Colours): string {
  return Buffer.from(colours.buffer, colours.byteOffset, colours.byteLength).toString("base64");
}
function fromBase64(text: string): Colours {
  return new Float32Array(new Uint8Array(Buffer.from(text, "base64")).buffer);
}
function versionOf(pack: string): string {
  const folder = require.resolve(pack).replace(/index\.js$/, "");
  return (JSON.parse(readFileSync(`${folder}package.json`, "utf8")) as { version: string }).version;
}

mkdirSync("output", { recursive: true });
await main();
