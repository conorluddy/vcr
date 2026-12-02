// === PUBLIC API ===

export interface UnitBox {
  xFraction: number;
  yFraction: number;
  widthFraction: number;
  heightFraction: number;
}

export interface CompositionRegions {
  art: UnitBox;
  title: UnitBox;
}

/** Splits the canvas into an art region and a title region, both as fractions of the canvas. */
export function computeRegions(layout: number, inset: number, offset = 0): CompositionRegions {
  const boxes = LAYOUT_BOXES[layout];
  if (!boxes) {
    throw new RangeError(`Unknown layout ${layout}; expected 0..${LAYOUT_BOXES.length - 1}`);
  }
  const margin = inset + offset * 0.014;
  const inner = 1 - 2 * margin;
  const [art, title] = boxes.map(([x, y, width, height]) => ({
    xFraction: margin + x * inner,
    yFraction: margin + y * inner,
    widthFraction: width * inner,
    heightFraction: height * inner,
  }));
  return { art: art as UnitBox, title: title as UnitBox };
}

type Box = readonly [number, number, number, number];

// === DATA ===

// [x, y, width, height] for the art then the title region: stack, masthead, split, column, inset, band.
const LAYOUT_BOXES: readonly (readonly [Box, Box])[] = [
  [
    [0, 0, 1, 0.64],
    [0, 0.67, 1, 0.33],
  ],
  [
    [0, 0.32, 1, 0.68],
    [0, 0, 1, 0.29],
  ],
  [
    [0.48, 0, 0.52, 1],
    [0, 0, 0.45, 1],
  ],
  [
    [0, 0, 0.43, 1],
    [0.47, 0, 0.53, 1],
  ],
  [
    [0.15, 0.08, 0.78, 0.53],
    [0, 0.66, 1, 0.34],
  ],
  [
    [0, 0.23, 1, 0.42],
    [0, 0.68, 1, 0.32],
  ],
];
