import type { DrawingContext } from "./drawing.types";
import { FONT_FAMILIES } from "./palettes";

const LINE_HEIGHT_RATIO = 1.13;
const SHRINK_FACTOR = 0.94;
const MIN_SIZE_PX = 0.1;
/** Unwrapped copy is kept verbatim on one line per copy line, unless that forces type this much smaller than wrapping. */
const MIN_UNWRAPPED_SIZE_RATIO = 0.5;

export interface LetteringOptions {
  fontIndex: number;
  maxSizePx?: number;
  /** Legacy engine (version 0) always wraps. */
  preferUnwrapped: boolean;
}

// === PUBLIC API ===

/**
 * Draws paragraphs at the origin as large as fits the box. Prefers one draw call per paragraph so each copy
 * line appears verbatim; wraps on spaces only when that would shrink the type too much.
 * Returns the height used, in pixels.
 */
export function drawLettering(
  context: DrawingContext,
  paragraphs: readonly string[],
  widthPx: number,
  heightPx: number,
  options: LetteringOptions,
): number {
  const maxSizePx = Math.min(heightPx, widthPx * 0.44, options.maxSizePx ?? Number.POSITIVE_INFINITY);
  const wrapped = fitParagraphs(context, paragraphs, widthPx, heightPx, options.fontIndex, maxSizePx, true);
  const unwrapped = options.preferUnwrapped
    ? fitParagraphs(context, paragraphs, widthPx, heightPx, options.fontIndex, maxSizePx, false)
    : null;
  const fit =
    unwrapped && wrapped && unwrapped.sizePx >= wrapped.sizePx * MIN_UNWRAPPED_SIZE_RATIO
      ? unwrapped
      : (wrapped ?? unwrapped);
  if (!fit) {
    return 0;
  }
  context.font = fontFor(options.fontIndex, fit.sizePx);
  context.textBaseline = "top";
  fit.lines.forEach((line, index) => {
    context.fillText(line, 0, index * fit.sizePx * LINE_HEIGHT_RATIO);
  });
  return fit.lines.length * fit.sizePx * LINE_HEIGHT_RATIO;
}

// === HELPERS ===

interface Fit {
  sizePx: number;
  lines: string[];
}

function fitParagraphs(
  context: DrawingContext,
  paragraphs: readonly string[],
  widthPx: number,
  heightPx: number,
  fontIndex: number,
  startSizePx: number,
  shouldWrap: boolean,
): Fit | null {
  for (let sizePx = startSizePx; sizePx > MIN_SIZE_PX; sizePx *= SHRINK_FACTOR) {
    context.font = fontFor(fontIndex, sizePx);
    const lines = paragraphs.flatMap((paragraph) =>
      shouldWrap ? wrapParagraph(context, paragraph, widthPx) : [paragraph],
    );
    const fitsHeight = lines.length * sizePx * LINE_HEIGHT_RATIO <= heightPx;
    if (fitsHeight && lines.every((line) => context.measureText(line).width <= widthPx)) {
      return { sizePx, lines };
    }
  }
  return null;
}

function wrapParagraph(context: DrawingContext, paragraph: string, widthPx: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of paragraph.split(" ")) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > widthPx) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  lines.push(line);
  return lines;
}

function fontFor(fontIndex: number, sizePx: number): string {
  const family = FONT_FAMILIES[fontIndex] ?? FONT_FAMILIES[0];
  return `${fontIndex === 1 ? "bold " : ""}${sizePx}px "${family}"`;
}
