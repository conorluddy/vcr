/** Re-measures Leonardo's swatches with two judges that never see its internals. See README.md for the checks. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Color from "colorjs.io";
import { makeColor, makeTheme, palette, paletteAtLeast, readTheme, slidingTheme, type Space } from "./palette.js";
import { contrastRatio, hexToRgb, relativeLuminance } from "./wcag.js";

const HUES = ["#e5484d", "#f76808", "#ffb224", "#ffe629", "#99d52a", "#30a46c", "#12a594", "#05a2c2", "#0091ff", "#2f6bff", "#6e56cf", "#ab4aba",
  "#e93d82", "#ff0000", "#00ff00", "#0000ff", "#00ffff", "#ff00ff", "#5b1a1a", "#143c2d", "#1c2b6b", "#d9c7a3", "#808080", "#8d6e63"];
const BACKGROUNDS = ["#000000", "#16181d", "#1a1b2e", "#3b0d2a", "#0b5fff", "#777777", "#ffcc00", "#c8e6c9", "#f4f1ea", "#ffffff"];
const RATIOS = [1.25, 1.5, 2, 3, 4.5, 6, 7, 10, 12, 15];
const SPACES: Space[] = ["RGB", "LAB", "OKLCH", "CAM02p"];

const byColorjs = (a: string, b: string) => new Color(a).contrast(b, "WCAG21");
const hueOf = (hex: string) => { const [, c, h] = new Color(hex).to("oklch").coords; return { c: c ?? 0, h: h ?? 0 }; };
const quantile = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * q)] ?? NaN;
const median = (xs: number[]) => quantile(xs, 0.5);
const hexOf = (rgb: number[]) => `#${rgb.map((v) => Math.min(255, Math.max(0, v)).toString(16).padStart(2, "0")).join("")}`;
// Leonardo treats a background under half HSLuv lightness as dark, where a positive ratio means "lighter".
const isDark = (background: string) => (new Color(background).to("hsluv").coords[2] ?? 0) < 49.5;
const limit = (background: string) => contrastRatio(background, isDark(background) ? "#ffffff" : "#000000");
// Deliberately wrong input: every channel moved 4 of 255 towards the background.
const spoil = (hex: string, background: string) => hexOf(hexToRgb(hex).map((v) => v + (isDark(background) ? -4 : 4)));

interface Row { space: Space; key: string; background: string; target: number; hex: string; ratio: number; second: number; plusHex: string; plusRatio: number; reachable: boolean; plusReachable: boolean }
const rows: Row[] = [];
for (const space of SPACES) for (const background of BACKGROUNDS) for (const key of HUES) {
  const all = palette(key, background, [...RATIOS, ...RATIOS.map((r) => r + 0.05)], space).swatches;
  const plain = all.slice(0, RATIOS.length), plus = all.slice(RATIOS.length);
  RATIOS.forEach((target, i) => {
    const hex = plain[i]!.value, plusHex = plus[i]!.value;
    rows.push({ space, key, background, target, hex, ratio: contrastRatio(hex, background), second: byColorjs(hex, background), plusHex, plusRatio: contrastRatio(plusHex, background),
      reachable: limit(background) >= target, plusReachable: limit(background) >= target + 0.05 });
  });
}
mkdirSync("output", { recursive: true });
const repeat = process.argv.includes("--repeat"); // second process: the sweep only, for a byte comparison
writeFileSync(`output/rows${repeat ? "-repeat" : ""}.json`, JSON.stringify(rows));
if (repeat) process.exit(0);
const reachable = rows.filter((r) => r.reachable);
const short = reachable.filter((r) => r.ratio < r.target);
const worst = Math.max(0, ...short.map((r) => r.target - r.ratio));
const common = reachable.filter((r) => [3, 4.5, 7].includes(r.target));
const maxOver = Math.max(...common.map((r) => r.ratio - r.target));
const plusRows = rows.filter((r) => r.plusReachable);
const plusShort = plusRows.filter((r) => r.plusRatio < r.target);
const judgesApart = Math.max(...rows.map((r) => Math.abs(r.ratio - r.second)));

const spoiled = reachable.filter((r) => contrastRatio(spoil(r.hex, r.background), r.background) < r.target).length;

// Measure and ask again: the remedy the guide recommends, at the three common targets.
let retried = 0, retryShort = 0, retryOver = 0;
for (const background of BACKGROUNDS) for (const key of HUES) {
  const targets = [3, 4.5, 7].filter((t) => limit(background) >= t);
  paletteAtLeast(key, background, targets).swatches.forEach((s, i) => {
    const second = byColorjs(s.value, background), over = contrastRatio(s.value, background) - targets[i]!;
    retried++;
    retryOver = Math.max(retryOver, over);
    if (over < 0 || second < targets[i]! - 0.001) retryShort++;
  });
}

// Unreachable, negative and near-1 ratios.
const unreachable = rows.filter((r) => !r.reachable);
const stuck = palette("#2f6bff", "#777777", [7]);
const negative = palette("#2f6bff", "#555555", [-2, 2]);
const nearOne = palette("#2f6bff", "#16181d", [-0.5, 0, 0.5]).swatches.map((s) => s.contrast);

// Is the background we asked for the one it solved against?
const steps = [0, 51, 102, 153, 204, 255];
const asked = [...steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => hexOf([r, g, b])))), ...Array.from({ length: 256 }, (_, v) => hexOf([v, v, v]))];
const moved = asked.map((hex) => ({ hex, used: palette("#2f6bff", hex, [3]).background })).filter((x) => x.hex !== x.used);

// One theme, its background slid from white to black.
const theme = slidingTheme("#6b7280", "#2f6bff", [3, 4.5, 7]);
const slide = Array.from({ length: 101 }, (_, lightness) => {
  theme.lightness = lightness;
  const { background, swatches } = readTheme(theme);
  const ratios = swatches.map((s) => contrastRatio(s.value, background));
  return { lightness, background, hexes: swatches.map((s) => s.value), ratios, ordered: ratios.every((r, i) => i === 0 || r >= ratios[i - 1]!), distinct: new Set(swatches.map((s) => s.value)).size === 3, lighter: relativeLuminance(swatches[2]!.value) > relativeLuminance(background) };
});
const span = (xs: number[]) => xs.length ? `${Math.min(...xs)} to ${Math.max(...xs)}, ${xs.length} steps` : "none";
const outOfReach = (target: number) => span(slide.filter((s) => Math.max(contrastRatio(s.background, "#000000"), contrastRatio(s.background, "#ffffff")) < target).map((s) => s.lightness));

// APCA, spelled 'wcag3'.
const LC = [45, 60, 75, 90];
const apca = ["#ffffff", "#f4f1ea", "#16181d", "#000000"].flatMap((background) => HUES.flatMap((key) => palette(key, background, LC, "OKLCH", "wcag3").swatches.map((s, i) => {
  const limitLc = Math.abs(new Color(background).contrast(isDark(background) ? "white" : "black", "APCA"));
  return { target: LC[i]!, lc: Math.abs(new Color(background).contrast(s.value, "APCA")), spoiled: Math.abs(new Color(background).contrast(spoil(s.value, background), "APCA")), reachable: limitLc >= LC[i]! };
}))).filter((r) => r.reachable);
const apcaOff = Math.max(...apca.map((r) => Math.abs(r.lc - r.target)));
const apcaSpoiledOff = Math.max(...apca.map((r) => Math.abs(r.spoiled - r.target)));
let apcaName = "accepted";
try { palette("#2f6bff", "#ffffff", [60], "OKLCH", "apca" as "wcag3"); } catch (error) { apcaName = (error as Error).message; }

// Hue drift from the key colour, for swatches with enough chroma to have a hue.
const drift = Object.fromEntries(SPACES.map((space) => {
  const angles = rows.filter((r) => r.space === space && r.reachable && hueOf(r.key).c > 0.03 && hueOf(r.hex).c > 0.03)
    .map((r) => { const d = Math.abs(hueOf(r.hex).h - hueOf(r.key).h) % 360; return Math.min(d, 360 - d); });
  return [space, { median: median(angles), p90: quantile(angles, 0.9), max: Math.max(...angles) }];
})) as Record<string, { median: number; p90: number; max: number }>;

// Unsorted ratios.
const mine = [7, 3, 4.5];
const unsortedTheme = makeTheme(makeColor("#2f6bff", mine), "#ffffff");
const describe = () => readTheme(unsortedTheme).swatches.map((s) => `${s.name}=${s.contrast}`).join(" ");
const firstNames = describe();
unsortedTheme.contrast = 1;
const secondNames = describe();

const checks = {
  reach_target_strictly: short.length === 0,
  short_by_under_0_01: worst < 0.01,
  margin_0_05_fixes_it: plusShort.length === 0,
  retry_fixes_it: retryShort === 0,
  not_far_over: maxOver <= 0.1,
  background_kept: moved.length === 0,
  steps_keep_order: slide.every((s) => s.ordered),
  apca_matches_colorjs: apcaOff <= 1,
  oklch_holds_hue_best: drift["OKLCH"]!.median < drift["RGB"]!.median,
  names_follow_ratio: firstNames === "c100=3 c200=4.5 c300=7" && mine.join() === "7,3,4.5",
};
const result = {
  version: (JSON.parse(readFileSync("node_modules/@adobe/leonardo-contrast-colors/package.json", "utf8")) as { version: string }).version,
  judge_known_answers: Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 1e-9 && contrastRatio("#2f6bff", "#2f6bff") === 1 && Math.abs(byColorjs("#000000", "#ffffff") - 21) < 1e-6,
  judges_agree_within_0_01: judgesApart < 0.01,
  swatches: rows.length,
  reachable: reachable.length,
  short_of_target: short.length,
  short_by_target: Object.fromEntries(RATIOS.map((t) => { const all = reachable.filter((r) => r.target === t); return [`at_${t}`, `${all.filter((r) => r.ratio < t).length} of ${all.length}, worst ${Math.max(0, ...all.map((r) => t - r.ratio)).toFixed(3)}, most over ${Math.max(...all.map((r) => r.ratio - t)).toFixed(3)}, short after asking 0.05 more ${all.filter((r) => r.plusReachable && r.plusRatio < t).length}`]; })),
  short_after_asking_0_05_more: `${plusShort.length} of ${plusRows.length}`,
  short_after_retry: `${retryShort} of ${retried}, most over ${retryOver.toFixed(2)}`,
  wrong_input: { short_of_target: spoiled, apca_off_by_over_1: apcaSpoiledOff > 1 },
  hue_drift_degrees: Object.fromEntries(Object.entries(drift).map(([space, d]) => [space, `median ${d.median.toFixed(1)}, p90 ${d.p90.toFixed(1)}, max ${d.max.toFixed(0)}`])),
  apca_swatches: apca.length,
  unreachable: { swatches: unreachable.length, all_black_or_white: unreachable.every((r) => ["#000000", "#ffffff"].includes(r.hex)), reported_contrast_for_7_on_777777: stuck.swatches[0]!.contrast, swatch: stuck.swatches[0]!.value },
  negative_ratio_on_dark_goes_darker: relativeLuminance(negative.swatches[0]!.value) < relativeLuminance("#555555") && relativeLuminance(negative.swatches[1]!.value) > relativeLuminance("#555555"),
  ratios_minus_half_zero_half_become: nearOne,
  backgrounds_replaced: moved,
  slide: { same_swatch_twice_at_lightness: span(slide.filter((s) => !s.distinct).map((s) => s.lightness)), no_colour_reaches_4_5: outOfReach(4.5), no_colour_reaches_7: outOfReach(7), turns_dark_theme_below: slide.find((s) => !s.lighter)?.lightness },
  apca_option_named_apca: apcaName,
  unsorted_names: { first: firstNames, after_any_setter: secondNames, callers_array_afterwards: mine },
  checks,
};
writeFileSync(`output/result.json`, `${JSON.stringify(result, null, 2)}\n`);
const worstRows = [...short].sort((a, b) => a.ratio - a.target - (b.ratio - b.target)).slice(0, 8).map((r) => `${r.space} ${r.key} on ${r.background} @${r.target}: ${r.hex} = ${r.ratio.toFixed(4)}`);
const measured = { worst_shortfall: worst, short_by_judge_two: reachable.filter((r) => r.second < r.target).length, max_over_common: maxOver, max_over_all: Math.max(...reachable.map((r) => r.ratio - r.target)), judges_apart: judgesApart, apca_off: apcaOff, drift, worstRows, apca_spoiled_off: apcaSpoiledOff };
writeFileSync(`output/measured.json`, `${JSON.stringify(measured, null, 2)}\n`);
for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? "pass" : "KNOWN FAIL"}  ${name}`);
