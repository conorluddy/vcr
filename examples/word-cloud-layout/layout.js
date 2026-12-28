// Shared by Node and the browser: the words, the seeded random function and one way to run d3-cloud.
import CloudLayout from "d3-cloud";

export const FAMILY = "VCR Cloud";
export const BOX = [1280, 720];

const LINES = [
  [118, "Motion"], [92, "Typography"], [84, "Rhythm"], [72, "Colour"], [66, "Pacing"], [60, "Frames"],
  [54, "Contrast Easing Story"], [46, "Light Texture Camera Layout"], [38, "Depth Shadow Timing Grid Kerning"],
  [32, "Sequence Palette Overlap Anticipation Baseline Jagged"], [27, "Parallax Vector Spline Loop Weight Glyph Quick"],
  [23, "Keyframe Dissolve Montage Focus Aperture Grain Highlight Stagger"],
  [19, "Tracking Leading Ligature Serif Counter Ascender Italic Gamut Dither Bloom Matte Alpha"],
  [15, "Bezier Seed Noise Shader Codec Caption Subtitle Safe Margin Export Preview Render Hinge Orbit"],
];
export const WORDS = LINES.flatMap(([size, line]) => line.split(" ").map((text) => ({ text, size })));

/** Mulberry32: numbers in [0, 1), the same for the same seed. */
export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export const level = () => 0;
/** Quarter turns and slants, chosen by position in the list. */
export const turned = (_word, index) => [0, 90, 0, -90, 30, 0, -30][index % 7];

/**
 * Lays words out largest first. `dropped` names every word d3-cloud returned null for:
 * the library gives no other sign that a word is missing.
 */
export function makeCloud(words, { canvas, random, box = BOX, padding = 2, rotate = level, font = `"${FAMILY}"`, overflow = false, sort = true, strategy = "archimedean" } = {}) {
  const layout = new CloudLayout().size(box).overflow(overflow).strategy(strategy);
  if (random) layout.random(random);
  if (canvas) layout.canvas(canvas);
  const placed = [];
  const dropped = [];
  const ordered = sort ? [...words].sort((a, b) => b.size - a.size) : words;
  ordered.forEach((word, index) => {
    const sprite = layout.getSprite(word.text, { font, weight: 700, size: word.size, padding, rotate: rotate(word, index) });
    const result = sprite && layout.place(sprite);
    if (result) placed.push(result);
    else dropped.push({ text: word.text, reason: sprite ? "no-room" : "no-sprite" });
  });
  return { layout, placed, dropped };
}

/** Shrinks every word by 5% at a time until none is dropped for lack of room. */
export function fitCloud(words, options) {
  for (let scale = 1; scale > 0.2; scale -= 0.05) {
    const sized = words.map((word) => ({ ...word, size: Math.floor(word.size * scale) }));
    const cloud = makeCloud(sized, { ...options, random: seeded(options.seed) });
    if (cloud.dropped.length === 0) return { ...cloud, scale: Math.round(scale * 100) / 100 };
  }
  throw new Error("the words do not fit at a fifth of their size");
}

/** What a scene needs to draw a word, as plain JSON. */
export const plain = (placed) => placed.map(({ text, size, x, y, rotate }) => ({ text, size, x, y, rotate }));
