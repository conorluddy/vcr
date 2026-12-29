// The composition under test: frame(seconds) returns one SVG string. No state is kept between calls.
import { css, oklch } from "@thi.ng/color";
import { g } from "./geom.js";

export const WIDTH = 640;
export const HEIGHT = 360;
export const DURATION = 3;
export const FPS = 8;
export const FRAMES = DURATION * FPS;
export const DOTS = 48;
export const TITLE = 'Net <b> & "gross"';
export const STAR = { x: 130, y: 190, outer: 90, inner: 42 };
export const CLIP = { x: 330, y: 190, half: 62, hexagon: 74 };
export const ARC = { x: 530, y: 120, radius: 40 };
export const RINGS = { x: 530, y: 270, radius: 14, steps: [0, 8, 16, 24] };

const TAU = Math.PI * 2;

/** Turns, 0 to 1. @thi.ng/color takes hue in turns, geom takes angles in radians. */
export const dotHue = (index: number, seconds: number): number => (index / DOTS + seconds / DURATION) % 1;
export const starAngle = (seconds: number): number => (seconds / DURATION) * (TAU / 5);
export const squareAngle = (seconds: number): number => (seconds / DURATION) * (Math.PI / 2);
export const arcSweep = (seconds: number): number => TAU * (0.05 + (0.9 * seconds) / DURATION);
export const ringGrowth = (seconds: number): number => 4 * Math.sin((seconds / DURATION) * Math.PI);

export function frame(seconds: number): string {
  // geom rotates about the origin, so shapes are built there and moved by a group.
  const star = g.rotate(g.starWithCentroid([0, 0], STAR.outer, 5, [1, STAR.inner / STAR.outer], { id: "outline", stroke: css(oklch(0.75, 0.02, 0.7)), weight: 1.5 }), starAngle(seconds));
  // resample can return one point too many (see README), hence the slice.
  const points = g.resample(star, { num: DOTS }).points.slice(0, DOTS);
  const dots = points.map((p, i) => g.circle([...p], 4.5, { id: `dot-${i}`, fill: css(oklch(0.75, 0.1, dotHue(i, seconds))), stroke: "none" }));

  const square = g.rotate(g.polygon([[-CLIP.half, -CLIP.half], [CLIP.half, -CLIP.half], [CLIP.half, CLIP.half], [-CLIP.half, CLIP.half]], { id: "clip", fill: css(oklch(0.72, 0.13, 0.12)), stroke: "none" }), squareAngle(seconds));
  const hexagon = Array.from({ length: 6 }, (_, i) => [CLIP.hexagon * Math.cos((i * TAU) / 6), CLIP.hexagon * Math.sin((i * TAU) / 6)]);
  const clipped = g.clipConvex(square, hexagon) ?? [];

  const sweep = arcSweep(seconds);
  const start = -Math.PI / 2;
  const progress = g.arc([ARC.x, ARC.y], ARC.radius, 0, start, start + sweep, undefined, undefined, { id: "arc", stroke: css(oklch(0.8, 0.12, 0.45)), weight: 7 });
  // offset() drops a circle's attributes, so they are set afterwards.
  const base = g.circle([RINGS.x, RINGS.y], RINGS.radius);
  const rings = RINGS.steps.map((step, i) => g.offset(base, step + ringGrowth(seconds)).withAttribs({ id: `ring-${i}`, stroke: css(oklch(0.55 + i * 0.1, 0.1, 0.75)), weight: 2.5 }));

  return g.asSvg(
    g.svgDoc(
      { width: WIDTH, height: HEIGHT, viewBox: `0 0 ${WIDTH} ${HEIGHT}`, __escape: true },
      g.rect([0, 0], [WIDTH, HEIGHT], { fill: "#14181f", stroke: "none" }),
      g.group({ translate: [STAR.x, STAR.y] }, [star, ...dots]),
      g.group({ translate: [CLIP.x, CLIP.y] }, [g.polygon(hexagon, { stroke: "#5b6472" }), ...clipped]),
      progress,
      ...rings,
      g.text([40, 48], TITLE, { id: "title", fill: "#f2f4f8", stroke: "none", "font-size": 26, "font-family": "sans-serif" }),
    ),
  );
}
