// Node-side checks 1 to 7 and the geometry traps.
import { g, type Shape } from "./geom.js";
import { css, mix, oklch, oklchOklab, srgb } from "@thi.ng/color";
import { ff, setPrecision } from "@thi.ng/hiccup-svg";
import { clipper2Intersect, clipper2Offset, regular, seeded, spacingError, star, starArea, starPerimeter, type Ring } from "./judges.js";

const copy = (ring: Ring): number[][] => ring.map((p) => [...p]);
const poly = (ring: Ring, attribs?: Record<string, unknown>): Shape => g.polygon(copy(ring), attribs);
const relative = (value: number, truth: number): number => Math.abs(value - truth) / Math.abs(truth);
const round = (value: number, places = 3): number => Number(value.toFixed(places));
const SQUARE: Ring = [[0, 0], [100, 0], [100, 100], [0, 100]];
const L_SHAPE: Ring = [[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]];

export function measures(scale = 1): number {
  const s = star(5, 90 * scale, 42 * scale);
  const h = regular(6, 30 * scale);
  return Math.max(
    relative(g.area(g.circle([3, 4], 7 * scale)), Math.PI * 49), relative(g.arcLength(g.circle([3, 4], 7 * scale)), Math.PI * 14),
    relative(g.area(g.rect([1, 2], [30 * scale, 20 * scale])), 600), relative(g.arcLength(g.rect([1, 2], [30 * scale, 20 * scale])), 100),
    relative(g.area(poly(s)), starArea(5, 90, 42)), relative(g.arcLength(poly(s)), starPerimeter(5, 90, 42)),
    relative(g.area(poly(h)), (3 * Math.sqrt(3) * 900) / 2), relative(g.arcLength(poly(h)), 180),
  );
}

export function resampling() {
  const wrong: { closed: number[]; open: number[] } = { closed: [], open: [] };
  let spacing = 0;
  let extraGap = 0;
  let slicedWrong = 0;
  const outlines: Ring[] = [SQUARE, star(5, 90, 42)];
  for (const [which, outline] of outlines.entries()) {
    for (let n = 3; n <= 200; n++) {
      const closed = g.resample(poly(outline), { num: n }).points;
      spacing = Math.max(spacing, spacingError(closed, outline, n));
      if (closed.slice(0, n).length !== n) slicedWrong++;
      if (closed.length !== n) {
        if (which === 0) wrong.closed.push(n);
        const last = closed[closed.length - 1]!;
        extraGap = Math.max(extraGap, Math.hypot(last[0]! - closed[0]![0]!, last[1]! - closed[0]![1]!));
      }
      if (which === 0 && g.resample(g.polyline(copy(outline)), { num: n }).points.length !== n + 1) wrong.open.push(n);
    }
  }
  return { spacing, extraGap, slicedWrong, wrong };
}

export function clipping(clipIsConcave = false) {
  const random = seeded(7);
  let worst = 0;
  let overlapping = 0;
  let joinedPieces = 0;
  let threw = 0;
  for (let i = 0; i < 400; i++) {
    const center = [random() * 60 - 30, random() * 60 - 30] as const;
    let subject: Ring = i % 2 ? star(3 + (i % 5), 30 + random() * 40, 10 + random() * 15, random() * 6, center) : regular(4, 20 + random() * 60, random() * 6, center);
    let clip: Ring = regular(3 + (i % 6), 25 + random() * 40, random() * 6);
    if (i % 4 === 0) {
      // Whole-number rectangles share edges and corners often.
      const box = (): Ring => {
        const [x, y, w, h] = [Math.floor(random() * 4) * 10, Math.floor(random() * 4) * 10, 10 + Math.floor(random() * 4) * 10, 10 + Math.floor(random() * 4) * 10] as const;
        return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      };
      subject = box();
      clip = box();
    }
    if (clipIsConcave) clip = L_SHAPE;
    if (i % 3 === 0) subject = [...subject].reverse();
    if (i % 5 === 0) clip = [...clip].reverse();
    const truth = clipper2Intersect(subject, clip);
    try {
      const result = g.clipConvex(poly(subject), copy(clip));
      const area = result ? result.reduce((sum, shape) => sum + g.area(shape), 0) : 0;
      worst = Math.max(worst, Math.abs(area - truth.area));
      if (truth.area > 0.01) overlapping++;
      if (truth.rings.length > 1 && result?.length === 1) joinedPieces++;
    } catch {
      threw++;
    }
  }
  return { worst, overlapping, joinedPieces, threw };
}

export function offsets() {
  const circle = g.offset(g.circle([5, 6], 20), 8);
  const inset = g.offset(g.circle([5, 6], 20), -8);
  const box = g.offset(g.rect([10, 20], [60, 40]), 5);
  const simple = Math.max(Math.abs(circle.r - 28), Math.abs(inset.r - 12), Math.abs(box.pos[0]! - 5), Math.abs(box.pos[1]! - 15), Math.abs(box.size[0]! - 70), Math.abs(box.size[1]! - 50));
  const polygons = Object.fromEntries((Object.entries({ square: SQUARE, hexagon: regular(6, 50) }) as [string, Ring][]).map(([name, ring]) => {
    const truth = clipper2Offset(ring, 10).area;
    const got = g.area(g.offset(poly(ring), 10));
    return [name, { thing: round(got, 1), clipper2: round(truth, 1), error_percent: round(relative(got, truth) * 100, 1) }];
  }));
  // The square grown by 10 with sharp corners is 120 x 120, so Clipper2 is checked by a closed form too.
  const judge = Math.abs(clipper2Offset(SQUARE, 10).area - 14400);
  return { simple, polygons, judge };
}

/** The offset polygon for the sheet: thi.ng and Clipper2 on the same square. */
export const offsetPicture = () => ({ thing: g.offset(poly(SQUARE), 10).points, clipper2: clipper2Offset(SQUARE, 10).rings[0]! });
const both = (subject: Ring, clip: Ring) => ({ subject, clip, thing: g.clipConvex(poly(subject), clip)?.map((s) => s.points) ?? [], clipper2: clipper2Intersect(subject, clip).rings });
export const concaveClip = () => both([[10, 10], [90, 10], [90, 90], [10, 90]], L_SHAPE);
export const splitSubject = () => both([[0, 0], [30, 0], [30, 70], [70, 70], [70, 0], [100, 0], [100, 100], [0, 100]], [[-10, 10], [110, 10], [110, 50], [-10, 50]]);

/** What a careless scene would do: one polygon kept outside the frame function and offset on every call. */
const kept = poly(SQUARE);
export const sharedOffsetFrame = (): string => g.asSvg(g.offset(kept, 5));

export function changedInputs(): string[] {
  const fill = () => ({ fill: "#f00", id: "x" });
  const shapes: Record<string, () => Shape> = { square: () => poly(SQUARE, fill()), star: () => poly(star(5, 90, 42), fill()) };
  const matrix = [1, 0.1, 0.2, 1, 3, 4];
  const calls: Record<string, (s: Shape) => unknown> = {
    area: (s) => g.area(s), arcLength: (s) => g.arcLength(s), bounds: (s) => g.bounds(s), centroid: (s) => g.centroid(s), pointAt: (s) => g.pointAt(s, 0.3),
    resample: (s) => g.resample(s, 9), vertices: (s) => g.vertices(s, 9), clipConvex: (s) => g.clipConvex(s, regular(6, 50)),
    translate: (s) => g.translate(s, [3, 4]), rotate: (s) => g.rotate(s, 1), scale: (s) => g.scale(s, 2), transform: (s) => g.transform(s, matrix),
    asPath: (s) => g.asPath(s, { linear: true }), asSvg: (s) => g.asSvg(g.svgDoc({ __escape: true }, s)), offset: (s) => g.offset(s, 10),
  };
  const changed: string[] = [];
  for (const [name, call] of Object.entries(calls)) {
    for (const make of Object.values(shapes)) {
      const shape = make();
      const before = JSON.stringify(shape);
      call(shape);
      if (JSON.stringify(shape) !== before && !changed.includes(name)) changed.push(name);
    }
  }
  return changed;
}

export function geometryTraps() {
  const fill = { fill: "#f00" };
  const areaAndRings = ({ thing, clipper2 }: ReturnType<typeof both>) => ({ thing: { rings: thing.length, area: round(thing.reduce((sum, ring) => sum + g.area(g.polygon(ring)), 0), 1) }, clipper2_rings: clipper2.length });
  const attributeLost = (Object.entries({
    "offset circle": g.offset(g.circle([0, 0], 5, fill), 1),
    "offset rect": g.offset(g.rect([0, 0], [5, 5], fill), 1),
    "rotate rect": g.rotate(g.rect([0, 0], [5, 5], fill), 1),
    "resample circle": g.resample(g.circle([0, 0], 5, fill), 8),
    "clipConvex rect": g.clipConvex(g.rect([0, 0], [5, 5], fill), SQUARE)![0]!,
    "asPolygon complexPolygon": g.asPolygon(g.complexPolygon(poly(SQUARE), [], fill))[0]!,
  }) as [string, { attribs?: Record<string, unknown> }][]).filter(([, shape]) => shape.attribs?.["fill"] !== "#f00").map(([name]) => name);

  const big = g.rect([-100, -100], [200, 200]);
  const defaultCircle = g.area(g.clipConvex(g.circle([0, 0], 50), big)![0]!) / (Math.PI * 2500);
  const fineCircle = g.area(g.clipConvex(g.circle([0, 0], 50, { __samples: 180 }), big)![0]!) / (Math.PI * 2500);
  const corner = g.rect([0, 0], [100, 60], { r: 12 });
  const size = [-5, 10];
  g.rect([0, 0], size);
  const pointList = [[0, 0], [1, 0], [1, 1]];
  const first = g.polygon(pointList);
  const second = g.polygon(pointList);
  g.offset(first, 1);

  setPrecision(3);
  let threw = false;
  try {
    g.asSvg(g.group({ __prec: 0 }, [g.polygon([[1], [1, 2]])]));
  } catch {
    threw = true;
  }
  const afterThrow = ff(1 / 3);
  setPrecision(3);

  const turn = 0.0123;
  const matrix = (extra: Record<string, unknown>): number => {
    const [a, , c, , e] = g.asSvg(g.group({ ...extra, transform: [Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), 0, 0] }, [])).match(/matrix\(([^)]*)\)/)![1]!.split(" ").map(Number) as [number, number, number, number, number];
    return Math.hypot(a * 1920 + c * 1080 + e - (Math.cos(turn) * 1920 - Math.sin(turn) * 1080));
  };

  const mixed = mix(oklch(), oklch(0.7, 0.1, 350 / 360), oklch(0.7, 0.1, 20 / 360), 0.5);
  const source = oklch(0.7, 0.1, 0.2);
  oklchOklab(null, source);
  return {
    concave_clip: { ...areaAndRings(concaveClip()), clipper2_area: round(clipper2Intersect(concaveClip().subject, L_SHAPE).area, 1) },
    subject_cut_in_two: areaAndRings(splitSubject()),
    attribute_lost_by: attributeLost,
    clipped_circle_area_ratio: { default_samples: round(defaultCircle), samples_180: round(fineCircle) },
    rounded_rect_after_rotate: { type: g.rotate(corner, 0.5).type, points: g.vertices(g.rotate(corner, 0.5)).length },
    rect_constructor_changes_size_argument: size[0] !== -5,
    polygons_from_one_point_list_share_points: second.points[0]![0] !== 0,
    precision_after_throw_inside_prec_0: { threw, one_third: afterThrow },
    matrix_error_px_at_1920x1080: { default_precision: round(matrix({})), precision_6: round(matrix({ __prec: 6 })) },
    nan_point_written: g.asSvg(poly([[NaN, 0], [1, 1], [0, 1]])),
    text_default: g.asSvg(g.text([1, 2], "a<b & c")),
    text_escaped: g.asSvg(g.group({ __escape: true }, [g.text([1, 2], "a<b & c")])).replace(/<\/?g>/g, ""),
    rotate_attribute_90: g.asSvg(g.group({ rotate: 90 }, [])),
    rotate_attribute_half_pi: g.asSvg(g.group({ rotate: Math.PI / 2 }, [])),
    full_circle_arc: g.asSvg(g.arc([0, 0], 50, 0, 0, Math.PI * 2)),
    offset_ellipse: ((): string => { try { g.offset(g.ellipse([0, 0], [5, 3]), 1); return "accepted"; } catch (error) { return (error as Error).message; } })(),
    oklch_mix_350_to_20_degrees: round((mixed[2]!) * 360, 1),
    oklch_hue_250: { degrees: css(oklch(0.7, 0.15, 250)), turns: css(oklch(0.7, 0.15, 250 / 360)) },
    convert_with_null_output_changes_input: source[1] !== 0.1,
    out_of_gamut: css(oklch(0.7, 0.4, 150 / 360)),
    nan_colour: css(srgb(NaN, 0.5, 0.5)),
  };
}
