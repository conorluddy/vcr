import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Color from "colorjs.io";
import { exampleDirectory, loadLibrary, packageDirectory, packageJson, wcagContrast } from "./library.mjs";

const LEVELS = [-1, 0, 0.5, 1];
const READABLE = 4.5;
const checks = {};
const round = (value, digits = 2) => Number(value.toFixed(digits));

assert.equal(packageJson.version, "0.4.0");
const colorjsVersion = JSON.parse(
  fs.readFileSync(path.join(exampleDirectory, "node_modules/colorjs.io/package.json"), "utf8"),
).version;
assert.equal(colorjsVersion, "0.7.1");

// 1. Loading trap.
const plainImport = await import("@material/material-color-utilities").then(
  () => ({ loaded: true }),
  (error) => ({ loaded: false, code: error.code }),
);
const underTsx = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e",
  'const m = await import("@material/material-color-utilities"); process.stdout.write(typeof m.themeFromSourceColor);'],
{ cwd: exampleDirectory, encoding: "utf8" });
const extensionless = [];
for (const file of fs.readdirSync(packageDirectory, { recursive: true }).filter((name) => name.endsWith(".js")).sort()) {
  const source = fs.readFileSync(path.join(packageDirectory, file), "utf8");
  for (const [, specifier] of source.matchAll(/^(?:import|export)[^;]*?from '(\.[^']+)'/gm)) {
    if (!specifier.endsWith(".js")) extensionless.push(`${file} -> ${specifier}`);
  }
}
const m = await loadLibrary();
checks.plain_node_fails_and_bundle_loads = !plainImport.loaded && typeof m.themeFromSourceColor === "function";

// WIDE=1 swaps in a six-step grid (240 seeds, minutes rather than seconds) and is not compared with expected/.
const wide = process.env.WIDE === "1";
const grid = wide ? ["00", "33", "66", "99", "cc", "ff"] : ["00", "55", "aa", "ff"];
const SEEDS = [
  ...grid.flatMap((r) => grid.flatMap((g) => grid.map((b) => `#${r}${g}${b}`))),
  "#010101", "#0a0a0a", "#00000f", "#1a1a1a", "#404040", "#808080", "#c0c0c0", "#f5f5f5", "#fefefe", "#fffffe",
  "#ffeb3b", "#ffd400", "#fce300", "#e6ff00", "#c6ff00", "#bfa100", "#6b6b00", "#808000",
  "#e4002b", "#0057b8", "#00a651", "#ff6a13", "#6f2da8", "#d9b99b",
  // Added after the wide run: these two make the 2021 spec fall short.
  ...(wide ? [] : ["#99cc33", "#33cc66"]),
];
assert.equal(new Set(SEEDS).size, wide ? 240 : 90);

const SCHEMES = {
  monochrome: m.SchemeMonochrome, neutral: m.SchemeNeutral, tonalSpot: m.SchemeTonalSpot, vibrant: m.SchemeVibrant,
  expressive: m.SchemeExpressive, fidelity: m.SchemeFidelity, content: m.SchemeContent, rainbow: m.SchemeRainbow,
  fruitSalad: m.SchemeFruitSalad,
};
const SPEC_2025 = ["neutral", "tonalSpot", "vibrant", "expressive"];
const TEXT_ROLES = [
  "onBackground", "onSurface", "onSurfaceVariant", "inverseOnSurface", "inversePrimary",
  ...["Primary", "Secondary", "Tertiary", "Error"].flatMap((name) => [name.toLowerCase(), `on${name}`, `on${name}Container`]),
  ...["Primary", "Secondary", "Tertiary"].flatMap((name) => [`on${name}Fixed`, `on${name}FixedVariant`]),
];
const SURFACES = [
  "surface", "surfaceDim", "surfaceBright", "surfaceContainerLowest", "surfaceContainerLow", "surfaceContainer",
  "surfaceContainerHigh", "surfaceContainerHighest",
];
const seedHct = new Map();
const makeScheme = (seed, variant, isDark, level, spec = "2021") => {
  if (!seedHct.has(seed)) seedHct.set(seed, m.Hct.fromInt(m.argbFromHex(seed)));
  return new SCHEMES[variant](seedHct.get(seed), isDark, level, spec);
};
// Each role getter solves its colour again, so keep the answers per scheme.
const hexCache = new WeakMap();
const hexOf = (scheme, role) => {
  if (!hexCache.has(scheme)) hexCache.set(scheme, {});
  return (hexCache.get(scheme)[role] ??= m.hexFromArgb(scheme[role]));
};

// 8. Repeatability: every text role and surface of 432 schemes, hashed. A second process prints only this.
const digest = createHash("sha256");
for (const seed of ["#0057b8", "#ffd400", "#808080", "#000000", "#e4002b", "#99cc33"]) {
  for (const variant of Object.keys(SCHEMES)) for (const isDark of [false, true]) for (const level of LEVELS) {
    const scheme = makeScheme(seed, variant, isDark, level);
    digest.update([...TEXT_ROLES, ...SURFACES].map((role) => hexOf(scheme, role)).join(" "));
  }
}
const digestText = `${digest.digest("hex")}\n`;
if (process.env.ONLY_DIGEST === "1") {
  process.stdout.write(digestText);
  process.exit(0);
}
fs.writeFileSync(path.join(exampleDirectory, "output/digest.txt"), digestText);

const contrastCache = new Map();
const contrast = (text, surface) => {
  const key = `${text}${surface}`;
  if (!contrastCache.has(key)) contrastCache.set(key, wcagContrast(text, surface));
  return contrastCache.get(key);
};

/** "met", "capped" (no colour could meet it and the best was used) or "short". */
function judge(text, surface, stated) {
  const measured = contrast(text, surface);
  if (measured >= stated) return "met";
  const best = Math.max(contrast("#ffffff", surface), contrast("#000000", surface));
  return best < stated && measured === best ? "capped" : "short";
}

// 2 and 3. Every text role on the background it names, against the number it states.
const camel = (name) => name.replace(/_(\w)/g, (_, letter) => letter.toUpperCase());
function sweep(spec, variants) {
  const byLevel = Object.fromEntries(LEVELS.map((level) => [level, { pairs: 0, met: 0, capped: 0, short: 0, min_measured: 99 }]));
  const stated = {};
  const shortRows = [];
  const unreadable = { named_background: 0, any_surface: 0 };
  let largestShortfall = 0;
  for (const variant of variants) for (const isDark of [false, true]) for (const level of LEVELS) for (const seed of SEEDS) {
    const scheme = makeScheme(seed, variant, isDark, level, spec);
    assert.equal(scheme.specVersion, spec);
    const row = byLevel[level];
    for (const role of TEXT_ROLES) {
      const color = scheme.colors[role]();
      const requirement = color.contrastCurve(scheme).get(level);
      (stated[role] ??= {})[level] = requirement;
      const backgrounds = [color.background(scheme), color.secondBackground?.(scheme)].filter(Boolean).map((bg) => camel(bg.name));
      const text = hexOf(scheme, role);
      for (const background of backgrounds) {
        const surface = hexOf(scheme, background);
        const measured = contrast(text, surface);
        const verdict = judge(text, surface, requirement);
        row.pairs += 1;
        row[verdict] += 1;
        row.min_measured = Math.min(row.min_measured, measured);
        if (level === 0 && measured < READABLE) unreadable.named_background += 1;
        if (verdict === "short") {
          largestShortfall = Math.max(largestShortfall, requirement - measured);
          shortRows.push({ seed, variant, mode: isDark ? "dark" : "light", level, role, background, text, surface, stated: requirement, measured });
        }
      }
    }
    if (level === 0) {
      for (const role of ["onSurface", "onSurfaceVariant"]) for (const surface of SURFACES) {
        if (contrast(hexOf(scheme, role), hexOf(scheme, surface)) < READABLE) unreadable.any_surface += 1;
      }
    }
  }
  for (const row of Object.values(byLevel)) row.min_measured = round(row.min_measured);
  const tally = {};
  for (const row of shortRows) {
    const key = `${row.role} on ${row.background}, level ${row.level}, ${row.mode}`;
    (tally[key] ??= { count: 0, variants: new Set(), worst: 0 }).count += 1;
    tally[key].variants.add(row.variant);
    tally[key].worst = Math.max(tally[key].worst, round(row.stated - row.measured, 3));
  }
  for (const entry of Object.values(tally)) entry.variants = [...entry.variants].sort().join(" ");
  const worst = shortRows.sort((a, b) => b.stated - b.measured - (a.stated - a.measured)).slice(0, 5)
    .map((row) => ({ ...row, measured: round(row.measured, 3) }));
  return { by_level: byLevel, largest_shortfall: round(largestShortfall, 3), short_pairs: tally, worst, unreadable_at_level_0: unreadable, stated };
}
const sweep2021 = sweep("2021", Object.keys(SCHEMES));
const sweep2025 = sweep("2025", SPEC_2025);
const totalShort = (result) => Object.values(result.by_level).reduce((sum, row) => sum + row.short, 0);
checks.stated_contrast_2021 = totalShort(sweep2021) === 0;
checks.stated_contrast_2025 = totalShort(sweep2025) === 0;
for (const [name, result] of [["2021", sweep2021], ["2025", sweep2025]]) {
  const { named_background, any_surface } = result.unreadable_at_level_0;
  checks[`readable_by_default_${name}`] = named_background === 0 && any_surface === 0;
}

const legacy = { pairs: 0, below_4_5: 0, min_measured: 99 };
const LEGACY_PAIRS = [
  ["onBackground", "background"], ["onSurface", "surface"], ["onSurfaceVariant", "surfaceVariant"], ["inverseOnSurface", "inverseSurface"],
  ...["Primary", "Secondary", "Tertiary", "Error"].flatMap((name) => [
    [`on${name}`, name.toLowerCase()], [`on${name}Container`, `${name.toLowerCase()}Container`], [name.toLowerCase(), "surface"],
  ]),
];
for (const seed of SEEDS) {
  const { schemes } = m.themeFromSourceColor(m.argbFromHex(seed));
  for (const scheme of [schemes.light, schemes.dark]) for (const [text, surface] of LEGACY_PAIRS) {
    const measured = contrast(hexOf(scheme, text), hexOf(scheme, surface));
    legacy.pairs += 1;
    if (measured < READABLE) legacy.below_4_5 += 1;
    legacy.min_measured = Math.min(legacy.min_measured, measured);
  }
}
legacy.min_measured = round(legacy.min_measured);
checks.readable_by_default_theme_from_source_color = legacy.below_4_5 === 0;

// 5. Wrong input: light-scheme text on dark-scheme surfaces.
const wrong = { pairs: 0, short: 0 };
for (const seed of SEEDS) {
  const light = makeScheme(seed, "tonalSpot", false, 0);
  const dark = makeScheme(seed, "tonalSpot", true, 0);
  for (const [role, surface] of [["onSurface", "surfaceBright"], ["onSurfaceVariant", "surfaceBright"], ["primary", "surfaceBright"]]) {
    wrong.pairs += 1;
    const requirement = light.colors[role]().contrastCurve(light).get(0);
    if (judge(hexOf(light, role), hexOf(dark, surface), requirement) === "short") wrong.short += 1;
  }
}
checks.wrong_input_is_caught = wrong.short === wrong.pairs;

// 4. Second measure on every distinct pair used above.
const colors = new Map();
const colorjs = (hex) => colors.get(hex) ?? colors.set(hex, new Color(hex)).get(hex);
let largestDisagreement = 0;
for (const [key, own] of contrastCache) {
  largestDisagreement = Math.max(largestDisagreement, Math.abs(own - colorjs(key.slice(0, 7)).contrastWCAG21(colorjs(key.slice(7)))));
}
checks.two_measures_agree = largestDisagreement < 0.001;

// 6. Tones against L* from Color.js.
const tones = { samples: 0, max_error: 0, at: null };
for (let hue = 0; hue < 360; hue += 15) for (const chroma of [0, 16, 48, 120]) {
  const palette = m.TonalPalette.fromHueAndChroma(hue, chroma);
  for (let tone = 0; tone <= 100; tone += 1) {
    const hex = m.hexFromArgb(palette.tone(tone));
    const error = Math.abs(new Color(hex).to("lab-d65").coords[0] - tone);
    tones.samples += 1;
    if (error > tones.max_error) Object.assign(tones, { max_error: error, at: `hue ${hue} chroma ${chroma} tone ${tone} ${hex}` });
  }
}
checks.tones_match_l_star = tones.max_error <= 0.4;
tones.max_error = round(tones.max_error, 3);

// 7. HCT round trip through hue, chroma and tone.
const hct = { colours: 0, exact: 0, max_channel_error: 0 };
const steps = Array.from({ length: 17 }, (_, index) => Math.min(255, index * 16));
for (const r of steps) for (const g of steps) for (const b of steps) {
  const source = m.Hct.fromInt(m.argbFromRgb(r, g, b));
  const back = m.Hct.from(source.hue, source.chroma, source.tone).toInt();
  const error = Math.max(Math.abs(m.redFromArgb(back) - r), Math.abs(m.greenFromArgb(back) - g), Math.abs(m.blueFromArgb(back) - b));
  hct.colours += 1;
  if (error === 0) hct.exact += 1;
  hct.max_channel_error = Math.max(hct.max_channel_error, error);
}
checks.hct_round_trip = hct.max_channel_error <= 1;

// Measured: drift from the seed and whether the seed's hex survives.
const ALL_ROLES = [...new Set([...TEXT_ROLES, ...SURFACES, "background", "surfaceVariant", "inverseSurface", "outline", "outlineVariant",
  ...["primary", "secondary", "tertiary"].flatMap((name) => [`${name}Container`, `${name}Fixed`, `${name}FixedDim`]), "errorContainer", "surfaceTint", "shadow", "scrim"])];
const deltaE = (a, b) => Color.deltaE(colorjs(a), colorjs(b), { method: "2000" });
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const summary = (values) => ({ median: round(median(values), 1), max: round(Math.max(...values), 1) });
const drift = {};
for (const variant of ["themeFromSourceColor", ...Object.keys(SCHEMES)]) {
  const primary = { light: [], dark: [] };
  const container = { light: [], dark: [] };
  const found = { light: 0, dark: 0 };
  const inContainer = { light: 0, dark: 0 };
  for (const seed of SEEDS) {
    const theme = variant === "themeFromSourceColor" ? m.themeFromSourceColor(m.argbFromHex(seed)).schemes : null;
    for (const mode of ["light", "dark"]) {
      const scheme = theme?.[mode] ?? makeScheme(seed, variant, mode === "dark", 0);
      primary[mode].push(deltaE(seed, hexOf(scheme, "primary")));
      container[mode].push(deltaE(seed, hexOf(scheme, "primaryContainer")));
      if (hexOf(scheme, "primaryContainer") === seed) inContainer[mode] += 1;
      if (ALL_ROLES.some((role) => scheme[role] !== undefined && hexOf(scheme, role) === seed)) found[mode] += 1;
    }
  }
  drift[variant] = {
    primary_delta_e: { light: summary(primary.light), dark: summary(primary.dark) },
    container_delta_e: { light: summary(container.light), dark: summary(container.dark) },
    seeds_whose_hex_is_the_primary_container: inContainer,
    seeds_whose_hex_is_in_any_role: found,
  };
}

// 9. Quantiser on raw pixels in Node.
const pixels = (blocks) => Uint8ClampedArray.from(blocks.flatMap(([count, rgba]) => Array.from({ length: count }, () => rgba).flat()));
const sourceOf = (blocks) => m.hexFromArgb(m.sourceColorFromImageBytes(pixels(blocks)));
const quantiser = {
  mostly_brand_blue: sourceOf([[2458, [0, 87, 184, 255]], [1229, [255, 106, 19, 255]], [409, [255, 255, 255, 255]]]),
  mostly_orange: sourceOf([[1229, [0, 87, 184, 255]], [2458, [255, 106, 19, 255]], [409, [255, 255, 255, 255]]]),
  all_mid_grey: sourceOf([[4096, [128, 128, 128, 255]]]),
  red_at_alpha_254: sourceOf([[4096, [228, 0, 43, 254]]]),
  theme_from_image: await m.themeFromImage({}).then(() => "resolved", (error) => `${error.name}: ${error.message}`),
};
checks.quantiser_runs_in_node = quantiser.mostly_brand_blue === "#0057b8" && quantiser.mostly_orange === "#ff6a13"
  && quantiser.theme_from_image.startsWith("ReferenceError");

// Silent failures.
const blue = m.Hct.fromInt(m.argbFromHex("#0057b8"));
const parsed = (text) => {
  try { return m.hexFromArgb(m.argbFromHex(text)); } catch (error) { return `throws ${error.message}`; }
};
const greyPrimary = (variant) => hexOf(makeScheme("#808080", variant, false, 0), "primary");
const silent = {
  contrast_level_omitted: {
    on_primary_container_omitted: hexOf(new m.SchemeTonalSpot(blue, false), "onPrimaryContainer"),
    on_primary_container_level_0: hexOf(new m.SchemeTonalSpot(blue, false, 0), "onPrimaryContainer"),
    identical_to_level_1: ALL_ROLES.every((role) => new m.SchemeTonalSpot(blue, false)[role] === new m.SchemeTonalSpot(blue, false, 1)[role]),
  },
  hex_strings: Object.fromEntries(["#e4002b", "#e4002bff", "not-a-colour", "tomato", "orange"].map((text) => [text, parsed(text)])),
  grey_seed_808080_primary: {
    themeFromSourceColor: m.hexFromArgb(m.themeFromSourceColor(m.argbFromHex("#808080")).schemes.light.primary),
    ...Object.fromEntries(Object.keys(SCHEMES).map((variant) => [variant, greyPrimary(variant)])),
  },
  spec_2025_on_content_runs_as: makeScheme("#0057b8", "content", false, 0, "2025").specVersion,
};

process.stdout.write(`${JSON.stringify({
  version: packageJson.version,
  runtime_dependencies: Object.keys(packageJson.dependencies ?? {}).length,
  licence_first_line: fs.readFileSync(path.join(packageDirectory, "LICENSE"), "utf8").trim().split("\n")[0].trim(),
  checks,
  loading: { plain_node: plainImport, under_tsx: underTsx === "function" ? "loads" : underTsx, extensionless_imports: extensionless },
  seeds: SEEDS.length,
  spec_2021: sweep2021,
  spec_2025: sweep2025,
  theme_from_source_color: legacy,
  wrong_input: wrong,
  distinct_pairs_measured_twice: contrastCache.size,
  tones, hct, drift, quantiser, silent,
}, null, 2)}\n`);
