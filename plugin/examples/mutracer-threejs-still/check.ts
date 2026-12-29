// Drives page.ts in Chromium, judges the numbers against known answers and writes output/result.json (facts) and output/measured.json.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openScenePage, type OpenScenePage } from "@vcr/capture";
import type { Page } from "playwright";
import sharp from "sharp";
import type { Lab } from "./page.js";

const output = join(dirname(fileURLToPath(import.meta.url)), "output");
const GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const GPU = [...GL, "--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-features=Vulkan"];
const FRAMES = [0, 0.5, 1];
const facts: Record<string, boolean | string | number> = {};
const measured: Record<string, unknown> = {};
const within = (value: number, expected: number, limit: number): boolean => Math.abs(value / expected - 1) <= limit;

const outside: string[] = [];
function watch(page: Page): void {
  page.on("request", (request) => { if (!/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(request.url())) outside.push(request.url()); });
}
const open = async (chromiumArgs: string[]): Promise<OpenScenePage> => {
  const scene = await openScenePage({ sceneFile: join(output, "site/index.html"), width: 320, height: 180, chromiumArgs });
  watch(scene.page);
  return scene;
};
async function call<K extends keyof Lab>(page: Page, name: K, ...args: Parameters<Lab[K]>): Promise<Awaited<ReturnType<Lab[K]>>> {
  const started = performance.now();
  const result = await page.evaluate(([key, list]) => {
    const { lab } = window as unknown as { lab: Record<string, (...values: unknown[]) => unknown> };
    return lab[key as string]!(...(list as unknown[]));
  }, [name, args] as const);
  process.stderr.write(`${name} ${Math.round(performance.now() - started)} ms\n`);
  return result as Awaited<ReturnType<Lab[K]>>;
}

// === LIGHT ===

/** Mean over the 8 x 8 pixel patch that page.ts averages: camera at z = 8, 10 degrees, 32 pixels. */
function overPatch(radiance: (x: number, y: number) => number): number {
  const step = (2 * 8 * Math.tan((5 * Math.PI) / 180)) / 32;
  let sum = 0;
  for (let i = -3.5; i < 4; i++) for (let j = -3.5; j < 4; j++) sum += radiance(i * step, j * step);
  return sum / 64;
}
const SURFACE = 0.5 / Math.PI;
const candela = overPatch((x, y) => { const d2 = (1.5 - x) ** 2 + y ** 2 + 4; return (SURFACE * 10 * (2 / Math.sqrt(d2))) / d2; });
function rectangle(centre: number): number {
  return overPatch((x, y) => {
    let sum = 0;
    for (let i = 0; i < 40; i++) for (let j = 0; j < 20; j++) {
      const d2 = (centre - 1 + (i + 0.5) / 20 - x) ** 2 + (-0.5 + (j + 0.5) / 20 - y) ** 2 + 4;
      sum += (4 / d2 / d2) / 400;
    }
    return SURFACE * 5 * sum;
  });
}
const expectedLight = { directional: (SURFACE * 3) / Math.SQRT2, point: candela, spot: candela, rect: rectangle(2), ambient: SURFACE };

async function judgeLight(page: Page): Promise<void> {
  const [half, white, wrong] = await call(page, "furnace", [0.5, null, 0.6]);
  facts["furnace_albedo_half"] = within(half!.sphere[0]!, 0.5, 0.01) && within(half!.background[0]!, 1, 0.01);
  facts["furnace_default_white"] = within(white!.sphere[0]!, 1, 0.02);
  facts["wrong_albedo_rejected"] = !within(wrong!.sphere[0]!, 0.5, 0.01);
  const [closed, glow] = await call(page, "closedFurnace", [{ albedo: 0.5, emission: [0.5, 0.5, 0.5] }, { albedo: 0, emission: [1.5, 0.75, 0.375] }], 8);
  facts["furnace_closed"] = within(closed![0]!, 1 - 0.5 ** 9, 0.01);
  facts["emissive_radiance"] = [1.5, 0.75, 0.375].every((value, k) => within(glow![k]!, value, 0.01));

  const names = ["directional", "point", "spot", "rect", "ambient"] as const;
  const { radiance, shadowRow } = await call(page, "lights", [...names.map((name) => ({ name })), { name: "point", units: "mutracer" }, { name: "ambient", units: "mutracer" }, { name: "rect", moved: 0.5 }]);
  const raster = await call(page, "rasterLights", ["directional", "point", "spot", "ambient"]);
  names.forEach((name, i) => { facts[`light_${name}`] = within(radiance[i]![0]!, expectedLight[name], 0.02); });
  facts["light_colour"] = within(radiance[0]![0]! / radiance[0]![1]!, 2, 0.01) && within(radiance[0]![0]! / radiance[0]![2]!, 4, 0.01);
  facts["threejs_agrees_with_the_formulas"] = (["directional", "point", "spot", "ambient"] as const).every((name, i) => within(raster[i]![0]!, expectedLight[name], 0.02));
  facts["point_and_ambient_after_unit_fix"] = within(radiance[5]![0]!, expectedLight.point, 0.02) && within(radiance[6]![0]!, expectedLight.ambient, 0.02);
  facts["wrong_light_position_rejected"] = !within(radiance[7]![0]!, expectedLight.rect, 0.02);
  measured["furnace"] = { half, white, closed, glow };
  measured["light"] = Object.fromEntries(names.map((name, i) => [name, { traced: radiance[i]![0], formula: expectedLight[name], ratio: radiance[i]![0]! / expectedLight[name] }]));
  measured["light_after_unit_fix"] = { point: radiance[5]![0], ambient: radiance[6]![0] };
  measured["threejs_light"] = raster.map((value) => value[0]);
  judgeShadow(shadowRow);
}

/** Light from (1.5, 0, 1): the strip at x 0..1, z 1 throws its shadow on x -1.5..-0.5. Camera at z 6, 40 degrees, 160 x 90. */
function judgeShadow(row: number[]): void {
  const pixel = (x: number): number => (x / (6 * Math.tan((20 * Math.PI) / 180) * (160 / 90)) + 1) * 80;
  const lit = row[10]!;
  // Edge position from how much light the edge pixels hold.
  const covered = (from: number, to: number): number => row.slice(from, to).reduce((sum, value) => sum + value / lit, 0);
  const left = 40 + covered(40, 60), right = 75 - covered(60, 75);
  const errors = [left - pixel(-1.5), right - pixel(-0.5)];
  facts["shadow_edges"] = row.length === 160 && errors.every((error) => Math.abs(error) <= 0.5);
  facts["wrong_shadow_rejected"] = Math.abs(left - pixel(-1)) > 0.5;
  measured["shadow"] = { left, right, expected: [pixel(-1.5), pixel(-0.5)], errors_px: errors };
}

// === COLOUR AND ALPHA ===

const CARD = [[200, 60, 30], [40, 160, 80], [50, 80, 180], [128, 128, 128]];
const decode = async (png: string): Promise<{ data: Buffer; width: number; height: number }> => {
  const { data, info } = await sharp(Buffer.from(png, "base64")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
async function cornerErrors(png: string): Promise<number[]> {
  const { data } = await decode(png);
  return [[20, 20], [44, 20], [20, 44], [44, 44]].map(([x, y], i) => Math.max(...CARD[i]!.map((value, k) => Math.abs(data[(y! * 64 + x!) * 4 + k]! - value))));
}
async function judgeColour(page: Page): Promise<void> {
  const straight = await call(page, "card", {});
  const turned = await call(page, "card", { turn: 0.3 });
  const agx = await cornerErrors(await call(page, "card", { toneMapping: "agx" }));
  const unmarked = await cornerErrors(await call(page, "card", { colorSpace: "" }));
  const errors = await cornerErrors(straight);
  facts["texture_colours_and_corners"] = errors.every((error) => error <= 2);
  facts["wrong_default_tone_mapping_rejected"] = agx.some((error) => error > 2);
  facts["wrong_colour_space_rejected"] = unmarked.some((error) => error > 2);

  const { data, width } = await decode(turned);
  let edges = 0, worst = 0, premultiplied = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]! / 255;
    if (alpha === 0 || alpha === 1) continue;
    const px = ((i / 4) % width) - 31.5, py = 31.5 - Math.floor(i / 4 / width);
    // Undo the turn; skip pixels where two colours of the card meet.
    const u = px * Math.cos(0.3) + py * Math.sin(0.3), v = py * Math.cos(0.3) - px * Math.sin(0.3);
    if (Math.abs(u) < 2 || Math.abs(v) < 2) continue;
    const colour = CARD[(u > 0 ? 1 : 0) + (v < 0 ? 2 : 0)]!;
    edges++;
    // The PNG holds straight alpha, so the visible error is the colour error times alpha.
    colour.forEach((value, k) => { worst = Math.max(worst, Math.abs(data[i + k]! - value) * alpha); premultiplied = Math.max(premultiplied, Math.abs(data[i + k]! - value * alpha) * alpha); });
  }
  facts["alpha_background_0_object_255"] = data[3] === 0 && data[(32 * width + 24) * 4 + 3] === 255;
  facts["alpha_edges_keep_colour"] = edges > 40 && worst <= 2;
  facts["wrong_premultiplied_edges_rejected"] = premultiplied > 2;
  measured["card"] = { errors, agx, unmarked, edges, worst_edge_error: worst };
}

// === THE PRODUCTION SCENE ===

async function judgeStudio(page: Page): Promise<void> {
  const hero = await call(page, "hero", 0.5, 10);
  const overlap = (mask: number[]): number => {
    let both = 0, either = 0;
    hero.traced.forEach((value, i) => { both += value & mask[i]!; either += value | mask[i]!; });
    return both / either;
  };
  const mirrored = hero.outline.map((_, i) => hero.outline[Math.floor(i / 160) * 160 + 159 - (i % 160)]!);
  const size = await decode(hero.png);
  facts["still_size"] = `${size.width}x${size.height}`;
  facts["framing_matches_threejs"] = hero.width === 160 && hero.height === 90 && overlap(hero.outline) >= 0.97;
  facts["wrong_mirrored_framing_rejected"] = overlap(mirrored) < 0.97;
  measured["framing"] = { overlap: overlap(hero.outline), mirrored: overlap(mirrored) };
  writeFileSync(join(output, "still.png"), Buffer.from(hero.png, "base64"));
  writeFileSync(join(output, "threejs.png"), Buffer.from(hero.raster, "base64"));

  const inOrder = await call(page, "frames", FRAMES, { samples: 2 }, true);
  const [shifted] = await call(page, "frames", [0], { samples: 2, offset: 2 });
  inOrder.forEach((frame, i) => writeFileSync(join(output, `frame-${i}.png`), Buffer.from(frame.png, "base64")));
  facts["converge_waits_for_all_samples"] = inOrder.every((frame) => frame.samples === 2 && !frame.lateChange);
  facts["wrong_sample_offset_rejected"] = shifted!.hash !== inOrder[0]!.hash;
  facts["frames_differ"] = new Set(inOrder.map((frame) => frame.hash)).size === FRAMES.length;
  measured["frame_hashes"] = inOrder.map((frame) => frame.hash);

  const edits = await call(page, "edits");
  facts["edit_equals_fresh_engine"] = edits.committed === edits.fresh && edits.committed !== edits.before;
  facts["edit_without_sync_is_ignored"] = edits.uncommitted === edits.before;

  const rms = await call(page, "noise", "sobol", [4, 64]);
  const slope = Math.log(rms[1]! / rms[0]!) / Math.log(16);
  facts["noise_slope_default_pattern"] = slope <= -0.4 && slope >= -1;
  measured["noise"] = { samples: [4, 64], rms, slope };
}

async function judgeRepeat(page: Page): Promise<void> {
  const shuffled = await call(page, "frames", [1, 0, 0.5], { samples: 2 });
  const expected = measured["frame_hashes"] as string[];
  facts["second_browser_out_of_order_same_bytes"] = shuffled.every((frame) => frame.hash === expected[FRAMES.indexOf(frame.t)]);
}

async function judgeAdapter(page: Page): Promise<void> {
  const dropped = await call(page, "dropped");
  const silent = dropped.filter((item) => item.messages.length === 0).map((item) => item.name);
  facts["everything_dropped_is_named_on_the_console"] = silent.length === 0;
  facts["dropped_with_a_warning"] = dropped.filter((item) => item.messages.length > 0).map((item) => item.name).join(", ");
  facts["dropped_silently"] = silent.join(", ");
}

// === RUN ===

const installed = JSON.parse(readFileSync(createRequire(import.meta.url).resolve("@meimu/mutracer/package.json"), "utf8")) as { version: string };
facts["mutracer"] = installed.version;

const main = await open(GPU);
try {
  measured["chromium"] = main.page.context().browser()?.version();
  const another = async (): Promise<Page> => {
    const page = await main.page.context().browser()!.newPage();
    watch(page);
    await page.goto(main.page.url());
    await page.waitForFunction(() => "lab" in window);
    return page;
  };
  const started = performance.now();
  // This pattern's shader did not finish compiling on SwiftShader; it runs beside the rest so that it costs no extra time.
  let random: number[] | null = null;
  void (await another()).evaluate(() => (window as unknown as { lab: Lab }).lab.noise("random", [4, 64])).then((rms) => { random = rms; }, () => undefined);
  const studio = await another();
  await judgeAdapter(main.page);
  facts["backend_webgpu"] = (await call(main.page, "backend", "webgpu")).backend;
  await Promise.all([judgeLight(main.page).then(() => judgeColour(main.page)), judgeStudio(studio)]);
  const rms = random as number[] | null;
  const slope = rms ? Math.log(rms[1]! / rms[0]!) / Math.log(16) : null;
  facts["noise_slope_random_pattern"] = slope !== null && slope >= -0.6 && slope <= -0.4;
  measured["random_pattern"] = { rms, slope, waited_ms: Math.round(performance.now() - started) };
} finally {
  await main.close();
}
const second = await open(GPU);
try { await judgeRepeat(second.page); } finally { await second.close(); }
const plain = await open(GL);
try {
  const auto = await call(plain.page, "backend", "auto");
  const strict = await call(plain.page, "backend", "webgpu");
  facts["fallback_is_named"] = auto.backend === "webgl" && !!auto.reason;
  facts["webgpu_only_refuses"] = strict.backend === "none" && !!strict.error;
  measured["fallback"] = { auto, strict };
} finally {
  await plain.close();
}
facts["outside_requests"] = outside.length;

// Two pages fill the facts side by side, so the order they arrive in varies.
writeFileSync(join(output, "result.json"), `${JSON.stringify(Object.fromEntries(Object.entries(facts).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`);
writeFileSync(join(output, "measured.json"), `${JSON.stringify(measured, null, 2)}\n`);
// Contact sheet: Three.js, the still, then the three low-sample frames, on grey so that alpha shows.
const cell = async (file: string): Promise<Buffer> => sharp(join(output, file)).resize(480, 270, { kernel: "nearest" }).flatten({ background: "#8a8a8a" }).png().toBuffer();
const files = ["threejs.png", "still.png", "frame-0.png", "frame-1.png", "frame-2.png"];
await sharp({ create: { width: 1450, height: 550, channels: 3, background: "#222222" } })
  .composite(await Promise.all(files.map(async (file, i) => ({ input: await cell(file), left: (i < 2 ? i : i - 2) * 485, top: i < 2 ? 0 : 280 }))))
  .png().toFile(join(output, "sheet.png"));
