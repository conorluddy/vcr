// Runs every check, writes output/result.json (compared) and output/measured.json (this machine), and the sheet.
import { mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { css, oklch, rgb, srgb } from "@thi.ng/color";
import { captureFrames, openScenePage, shuffle } from "@vcr/capture";
import Color from "colorjs.io";
import sharp from "sharp";
import { changedInputs, clipping, geometryTraps, measures, offsets, resampling, sharedOffsetFrame } from "./geometry.js";
import { regular, spacingError, star, starPerimeter, type Ring } from "./judges.js";
import { ARC, arcSweep, CLIP, DOTS, dotHue, DURATION, FPS, FRAMES, frame, HEIGHT, RINGS, ringGrowth, squareAngle, STAR, starAngle, TITLE, WIDTH } from "./scene.js";
import { writeSheet } from "./sheet.js";

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, "output");
const checks: Record<string, boolean> = {};
const controls: Record<string, boolean> = {};
const measured: Record<string, unknown> = {};

// === INSTALL ===

const installed = new Map<string, { bytes: number; license: string; licence_file: boolean }>();
function walk(directory: string): void {
  const manifest = JSON.parse(readFileSync(join(directory, "package.json"), "utf8")) as { name: string; version: string; license: string; dependencies?: Record<string, string> };
  const key = `${manifest.name}@${manifest.version}`;
  if (installed.has(key)) return;
  const files = readdirSync(directory, { recursive: true, encoding: "utf8" }).map((file) => join(directory, file));
  installed.set(key, { bytes: files.map((file) => statSync(file)).filter((s) => s.isFile()).reduce((sum, s) => sum + s.size, 0), license: manifest.license, licence_file: files.some((file) => /\/LICENSE[^/]*$/.test(file)) });
  for (const name of Object.keys(manifest.dependencies ?? {})) walk(realpathSync(join(directory, "../..", name)));
}
for (const name of ["geom", "hiccup-svg", "color"]) walk(realpathSync(join(here, "node_modules/@thi.ng", name)));
const packages = [...installed.values()];
measured["install"] = {
  packages: installed.size,
  bytes: packages.reduce((sum, p) => sum + p.bytes, 0),
  licences: [...new Set(packages.map((p) => p.license))],
  without_licence_file: [...installed].filter(([, p]) => !p.licence_file).map(([key]) => key),
  versions: [...installed.keys()],
};

// === NODE ===

const measureError = measures();
checks["measures"] = measureError < 1e-9;
controls["measures_rejects_1_percent_larger_shapes"] = !(measures(1.01) < 1e-9);

const samples = resampling();
checks["resample_spacing"] = samples.spacing < 1e-6;
checks["resample_count"] = samples.wrong.closed.length + samples.wrong.open.length === 0;
const outline = star(5, 90, 42);
controls["resample_rejects_corner_points_as_even"] = !(spacingError(outline, [[0, 0], [90, 0], [90, 10]], 10) < 1e-6);

const clip = clipping();
checks["clip_convex"] = clip.worst < 0.01 && clip.threw === 0;
const concave = clipping(true);
controls["clip_rejects_concave_clip"] = !(concave.worst < 0.01);

const offset = offsets();
if (offset.judge > 0.01) throw new Error("Clipper2 disagrees with the closed form for a square");
checks["offset_circle_rect"] = offset.simple < 1e-9;
checks["offset_polygon"] = Object.values(offset.polygons).every((p) => p.error_percent < 0.1);

const changed = changedInputs();
checks["inputs_unchanged"] = changed.length === 0;

const order = Array.from({ length: FRAMES }, (_, i) => i);
const digest = (text: string): string => createHash("sha256").update(text).digest("hex");
const svgs = order.map((i) => frame(i / FPS));
const shuffled: string[] = [];
for (const i of shuffle(order, 99)) shuffled[i] = frame(i / FPS);
const otherProcess = JSON.parse(readFileSync(join(output, "second-process.json"), "utf8")) as string[];
const sameText = svgs.every((svg, i) => svg === shuffled[i] && digest(svg) === otherProcess[i]);
controls["repeat_check_rejects_a_frame_that_offsets_a_shared_polygon"] = sharedOffsetFrame() !== sharedOffsetFrame();
controls["frames_differ_over_time"] = new Set(svgs).size === FRAMES;

// === CHROMIUM ===

mkdirSync(join(output, "frames"), { recursive: true });
const sceneFile = join(output, "scene.html");
writeFileSync(sceneFile, `<!doctype html><meta charset="utf-8"><style>body{margin:0}svg{display:block}</style><div id="stage"></div>
<script>const frames=${JSON.stringify(svgs).replaceAll("<", "\\u003c")};
window.__scene={duration:${DURATION},seek(t){document.getElementById("stage").innerHTML=frames[Math.min(frames.length-1,Math.round(t*${FPS}))]}};__scene.seek(0)</script>`);

const capture = await captureFrames({ sceneFile, width: WIDTH, height: HEIGHT, fps: FPS, outputDirectory: join(output, "frames"), verifyDeterminism: true });
checks["frames_pure"] = sameText && capture.shuffled_matches_sequential === true;

const arcGap = (p: readonly [number, number], angle: number): number => Math.hypot(p[0] - ARC.x - ARC.radius * Math.cos(angle), p[1] - ARC.y - ARC.radius * Math.sin(angle));
const scene = await openScenePage({ sceneFile, width: WIDTH, height: HEIGHT });
const TIMES = [0, 6, 13, 23];
let geometryError = 0;
let regionMismatches = 0;
let regionInside = 0;
let titles = 0;
let pixelError = 0;
let lateFrameError = 0;
let hueError = 0;
let grid: { colours: number; chromium: number; colorjs: number; degreesAsTurns: number };
let chromiumCss: Record<string, number[]>;
try {
  const { page } = scene;
  // tsx wraps named functions in a helper that the page does not have.
  await page.evaluate("globalThis.__name = (f) => f");
  measured["chromium"] = page.context().browser()!.version();
  const pixels = (colours: string[]): Promise<number[][]> => page.evaluate((list) => {
    const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
    return list.map((colour) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = "#010203";
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    });
  }, colours);
  const largest = (a: readonly number[], b: readonly number[]): number => Math.max(...[0, 1, 2].map((k) => Math.abs(a[k]! - b[k]!)));

  for (const index of TIMES) {
    const t = index / FPS;
    await page.evaluate((s) => (window as unknown as { __scene: { seek(t: number): void } }).__scene.seek(s), t);
    // Built from this file's own formulas, not from the tool.
    const square = regular(4, CLIP.half * Math.SQRT2, squareAngle(t) + Math.PI / 4);
    const seen = await page.evaluate(({ square, hexagon, dots, perimeter }) => {
      const byId = <T extends SVGElement>(id: string): T => document.getElementById(id) as unknown as T;
      const outline = byId<SVGPolygonElement>("outline");
      const make = (points: readonly (readonly [number, number])[]): SVGPolygonElement => {
        const element = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
        element.setAttribute("points", points.map((p) => p.join(",")).join(" "));
        document.getElementById("clip")!.parentNode!.appendChild(element);
        return element;
      };
      const [a, b, clipped] = [make(square), make(hexagon), byId<SVGPolygonElement>("clip")];
      let mismatches = 0;
      let inside = 0;
      for (let x = -89.7; x < 90; x += 3) for (let y = -89.6; y < 90; y += 3) {
        const p = new DOMPoint(x, y);
        const expected = a.isPointInFill(p) && b.isPointInFill(p);
        if (expected) inside++;
        if (clipped.isPointInFill(p) !== expected) mismatches++;
      }
      a.remove();
      b.remove();
      return {
        outline: outline.getTotalLength(),
        first: [outline.points.getItem(0).x, outline.points.getItem(0).y],
        dots: Array.from({ length: dots }, (_, i) => {
          const dot = byId<SVGCircleElement>(`dot-${i}`);
          const on = outline.getPointAtLength((perimeter * i) / dots);
          return { gap: Math.hypot(dot.cx.baseVal.value - on.x, dot.cy.baseVal.value - on.y), x: dot.cx.baseVal.value, y: dot.cy.baseVal.value };
        }),
        extraDot: document.getElementById(`dot-${dots}`) !== null,
        arc: [0, 0.5, 1].map((f) => {
          const path = byId<SVGPathElement>("arc");
          const p = path.getPointAtLength(path.getTotalLength() * f);
          return [p.x, p.y] as const;
        }),
        rings: [0, 1, 2, 3].map((i) => byId<SVGCircleElement>(`ring-${i}`).getBBox().width / 2),
        title: document.getElementById("title")!.textContent,
        mismatches,
        inside,
      };
    }, { square, hexagon: regular(6, CLIP.hexagon), dots: DOTS, perimeter: starPerimeter(5, STAR.outer, STAR.inner) });

    const against = (s: number): number => Math.max(
      Math.abs(seen.outline - starPerimeter(5, STAR.outer, STAR.inner)),
      Math.hypot(seen.first[0]! - STAR.outer * Math.cos(starAngle(s)), seen.first[1]! - STAR.outer * Math.sin(starAngle(s))),
      ...seen.dots.map((d) => d.gap),
      ...[0, 1].map((f) => arcGap(seen.arc[f * 2]!, -Math.PI / 2 + f * arcSweep(s))),
      // Chromium's distance along an arc is approximate, so the middle point is held to the radius and the correct side.
      Math.abs(Math.hypot(seen.arc[1]![0] - ARC.x, seen.arc[1]![1] - ARC.y) - ARC.radius),
      arcGap(seen.arc[1]!, -Math.PI / 2 + arcSweep(s) / 2) < 1 ? 0 : Infinity,
      ...seen.rings.map((r, i) => Math.abs(r - (RINGS.radius + RINGS.steps[i]! + ringGrowth(s)))),
    );
    geometryError = Math.max(geometryError, against(t));
    lateFrameError = Math.max(lateFrameError, against(t + 1 / FPS));
    regionMismatches += seen.mismatches;
    regionInside += seen.inside;
    if (seen.title === TITLE && !seen.extraDot) titles++;

    const { data, info } = await sharp(join(output, "frames", readdirSync(join(output, "frames")).sort()[index]!)).raw().toBuffer({ resolveWithObject: true });
    const wanted = await pixels(seen.dots.map((_, i) => `oklch(0.75 0.1 ${dotHue(i, t) * 360}deg)`));
    const next = await pixels(seen.dots.map((_, i) => `oklch(0.75 0.1 ${dotHue(i, t) * 360 + 15}deg)`));
    seen.dots.forEach((dot, i) => {
      const at = (Math.floor(STAR.y + dot.y) * info.width + Math.floor(STAR.x + dot.x)) * info.channels;
      const painted = [data[at]!, data[at + 1]!, data[at + 2]!];
      pixelError = Math.max(pixelError, largest(painted, wanted[i]!));
      hueError = Math.max(hueError, largest(painted, next[i]!));
    });
  }

  const entries: { l: number; c: number; h: number }[] = [];
  for (let l = 0.2; l < 0.96; l += 0.05) for (let c = 0; c < 0.3; c += 0.03) for (let h = 0; h < 360; h += 15) {
    if (new Color("oklch", [l, c, h]).to("srgb").inGamut("srgb", { epsilon: 0 })) entries.push({ l, c, h });
  }
  const own = await pixels(entries.map(({ l, c, h }) => `oklch(${l} ${c} ${h})`));
  const tool = await pixels(entries.map(({ l, c, h }) => css(oklch(l, c, h / 360))));
  const wrongUnit = await pixels(entries.map(({ l, c, h }) => css(oklch(l, c, h))));
  const colorjs = entries.map(({ l, c, h }) => new Color("oklch", [l, c, h]).to("srgb").coords.map((v) => Math.round((v ?? 0) * 255)));
  const over = (a: number[][], b: number[][]): number => Math.max(...a.map((value, i) => largest(value, b[i]!)));
  grid = { colours: entries.length, chromium: over(tool, own), colorjs: over(tool, colorjs), degreesAsTurns: over(wrongUnit, own) };
  const named = { "oklch(0.7 0.15 250)": css(oklch("oklch(0.7 0.15 250)")), "rgb(255 0 0 / 50%)": css(srgb("rgb(255 0 0 / 50%)")), "#ff880080": css(srgb("#ff880080")), "hsl(200, 50%, 40%)": css(srgb("hsl(200, 50%, 40%)")) };
  const [a, b] = [await pixels(Object.keys(named)), await pixels(Object.values(named))];
  checks["css_strings_parsed_like_chromium"] = a.every((value, i) => largest(value, b[i]!) <= 1 && Math.abs(value[3]! - b[i]![3]!) <= 1);
  const other = { linear_rgb_1_half_0: css(rgb(1, 0.5, 0)), srgb_1_half_0: css(srgb(1, 0.5, 0)) };
  chromiumCss = Object.fromEntries((await pixels(Object.values(other))).map((value, i) => [Object.keys(other)[i]!, value.slice(0, 3)]));
  measured["parsed"] = { chromium: a, thing: b };
} finally {
  await scene.close();
}
checks["svg_geometry"] = geometryError < 0.01 && regionMismatches === 0 && titles === TIMES.length;
controls["svg_geometry_rejects_next_frames_numbers"] = !(lateFrameError < 0.01);
checks["svg_pixels"] = pixelError <= 1;
controls["svg_pixels_rejects_hue_15_degrees_off"] = !(hueError <= 1);
checks["colour_grid"] = grid.chromium <= 1 && grid.colorjs <= 1;
controls["colour_grid_rejects_degrees_as_turns"] = !(grid.degreesAsTurns <= 1);

// === RECORD ===

const clamped = new Color(css(oklch(0.7, 0.4, 150 / 360))).to("oklch").coords;
const result = {
  checks,
  controls,
  facts: {
    resample_num_with_one_extra_point: { closed_square: samples.wrong.closed.length, open_square: samples.wrong.open.length, of: 198, smallest: samples.wrong.closed[0], sliced_to_num_still_wrong: samples.slicedWrong },
    clip: { cases: 400, overlapping: clip.overlapping, separate_pieces_joined_into_one_ring: clip.joinedPieces },
    offset_polygon_area: offset.polygons,
    functions_that_change_their_input: changed,
    colours_in_grid: grid.colours,
  },
  traps: { ...geometryTraps(), linear_rgb: chromiumCss, out_of_gamut_result_oklch: clamped.map((v) => Number((v ?? 0).toFixed(2))) },
};
writeFileSync(join(output, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
writeFileSync(join(output, "measured.json"), `${JSON.stringify({ ...measured, measureError, samples: { spacing: samples.spacing, extraGap: samples.extraGap, wrong: samples.wrong }, clipWorst: clip.worst, clipThrew: clip.threw, concave, geometryError, lateFrameError, regionMismatches, regionInside, pixelError, hueError, grid, svgBytes: svgs.map((s) => s.length), capture: { ...capture, hashes: undefined } }, null, 2)}\n`);
await writeSheet(output, [0, 5, 10, 14, 19, 23]);

const KNOWN = { offset_polygon: "polygon offset gives the wrong size", inputs_unchanged: "polygon offset overwrites its input points", resample_count: "resample({ num }) sometimes returns one point too many" } as Record<string, string>;
for (const [name, ok] of Object.entries(checks)) console.log(ok ? `ok ${name}` : KNOWN[name] ? `KNOWN FAIL ${name}: ${KNOWN[name]}` : `FAIL ${name}`);
for (const [name, ok] of Object.entries(controls)) if (!ok) throw new Error(`control did not fire: ${name}`);
