/** The only file that calls Leonardo. */
import { BackgroundColor, Color, Theme, type ContrastFormula, type InterpolationColorspace } from "@adobe/leonardo-contrast-colors";
import { contrastRatio } from "./wcag.js";

export type Space = InterpolationColorspace;
type CssColor = ConstructorParameters<typeof Color>[0]["colorKeys"][number];

// 1.1.0 warns about its own internal use of the deprecated spelling on every call.
const warn = console.warn;
console.warn = (...args: unknown[]) => {
  if (!String(args[0]).startsWith("Leonardo: `colorspace` is deprecated")) warn(...args);
};

export interface Swatch { name: string; contrast: number; value: string }
export interface Palette { background: string; swatches: Swatch[] }

export function makeColor(key: string, ratios: number[], space: Space = "OKLCH"): Color {
  return new Color({ name: "c", colorKeys: [key as CssColor], colorSpace: space, ratios });
}

export function readTheme(theme: Theme): Palette {
  const [background, colour] = theme.contrastColors as unknown as [{ background: string }, { values: Swatch[] }];
  return { background: background.background, swatches: colour.values };
}

/** The types ask for a BackgroundColor, but 1.1.0 and its README also take a plain colour string. */
export function makeTheme(colour: Color, background: string, formula: ContrastFormula = "wcag2"): Theme {
  return new Theme({ colors: [colour], backgroundColor: background as unknown as BackgroundColor, lightness: 100, formula });
}

export function palette(key: string, background: string, ratios: number[], space: Space = "OKLCH", formula: ContrastFormula = "wcag2"): Palette {
  return readTheme(makeTheme(makeColor(key, [...ratios], space), background, formula));
}

/** Measure, and ask again for a little more, until every target is really met. Throws when one cannot be. */
export function paletteAtLeast(key: string, background: string, targets: number[], space: Space = "OKLCH"): Palette {
  const asks = [...targets];
  for (let round = 0; round < 20; round++) {
    const result = palette(key, background, asks, space);
    if (result.background !== background) throw new Error(`Leonardo swapped ${background} for ${result.background}`);
    const short = targets.map((target, i) => target - contrastRatio(result.swatches[i]!.value, background));
    if (short.every((miss) => miss <= 0)) return result;
    short.forEach((miss, i) => { if (miss > 0) asks[i]! += 0.03; });
  }
  throw new Error(`${targets.join("/")} not reachable from ${key} on ${background}`);
}

export function slidingTheme(backgroundKey: string, key: string, ratios: number[]): Theme {
  const backgroundColor = new BackgroundColor({ name: "bg", colorKeys: [backgroundKey as CssColor], colorSpace: "OKLCH", ratios: [1] });
  return new Theme({ colors: [makeColor(key, [...ratios])], backgroundColor, lightness: 100 });
}
