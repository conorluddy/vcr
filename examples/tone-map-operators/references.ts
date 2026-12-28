// Tone-mapping references in double precision, written from sources outside the packages under test.
// README.md lists the source of each one. All take and return linear Rec. 709 unless noted.

// === PUBLIC API ===

export type Rgb = readonly [number, number, number];
export type Operator = (colour: Rgb) => Rgb;
type Matrix = readonly [Rgb, Rgb, Rgb]; // rows

export const HDR_PEAK = 4;

export const REFERENCES: Record<string, Operator> = {
  aces: perChannel((x) => clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)),
  acesHill,
  agx: (colour) => agx(colour, 1),
  filmic: perChannel((x) => {
    const lifted = Math.max(0, x - 0.004);
    const encoded = (lifted * (6.2 * lifted + 0.5)) / (lifted * (6.2 * lifted + 1.7) + 0.06);
    return encoded ** 2.2;
  }),
  gt7: (colour) => gt7(colour, 1, 2.5),
  hejl: perChannel((x) => Math.max(0, hejlCurve(x) / hejlCurve(11.2))),
  lottes: perChannel(lottesCurve()),
  neutral,
  reinhard: perChannel((x) => x / (1 + x)),
  reinhard2: perChannel((x) => (x * (1 + x / 4 ** 2)) / (1 + x)),
  uchimura: perChannel(uchimuraCurve({ peak: 1, contrast: 1, start: 0.22, length: 0.4, black: 1.33 })),
  uncharted2: perChannel((x) => hableCurve(2 * x) / hableCurve(11.2)),
};

export const HDR_REFERENCES: Record<string, Operator> = {
  agxHdr: (colour) => agx(colour, HDR_PEAK),
  gt7Hdr: (colour) => gt7(colour, HDR_PEAK, 2.5),
};

/** GT7 as Filament ships it: the scene value is not multiplied by paper white first. */
export const gt7AsFilament: Operator = (colour) => gt7(colour, 1, 1);

/** Hejl 2015 with the constant found in BakingLab's copy. */
export const hejlAsBakingLab: Operator = perChannel(
  (x) => Math.max(0, hejlCurve(x, 1.435) / hejlCurve(11.2, 1.435)),
);

export function rec709ToRec2020(colour: Rgb): Rgb {
  return multiply(TO_REC2020, colour);
}

export function encodeSrgb(x: number): number {
  const clipped = clamp(x, 0, 1);
  return clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
}

// === PER-CHANNEL CURVES ===

function hejlCurve(x: number, scale = 1.425): number {
  const a = scale * x + 0.05;
  return (x * a + 0.004) / (x * (a + 0.55) + 0.0491) - 0.0821;
}

function hableCurve(x: number): number {
  const [a, b, c, d, e, f] = [0.15, 0.5, 0.1, 0.2, 0.02, 0.3] as const;
  return (x * (a * x + c * b) + d * e) / (x * (a * x + b) + d * f) - e / f;
}

/** z^a / (z^(ad) b + c), with b and c solved so that 0.18 gives 0.267 and 8 gives 1. */
function lottesCurve(): (x: number) => number {
  const [a, d, white, greyIn, greyOut] = [1.6, 0.977, 8, 0.18, 0.267] as const;
  const greyTerm = greyIn ** (a * d);
  const whiteTerm = white ** (a * d);
  const b = (white ** a - greyIn ** a / greyOut) / (whiteTerm - greyTerm);
  const c = white ** a - whiteTerm * b;
  return (x) => x ** a / (x ** (a * d) * b + c);
}

/** A power toe blended into a straight line, then an exponential that meets the line at equal slope. */
function uchimuraCurve(p: {
  peak: number;
  contrast: number;
  start: number;
  length: number;
  black: number;
}): (x: number) => number {
  const line = (x: number): number => p.start + p.contrast * (x - p.start);
  const shoulderStart = p.start + ((p.peak - p.start) * p.length) / p.contrast;
  const room = p.peak - line(shoulderStart);
  return (x) => {
    if (x >= shoulderStart) return p.peak - room * Math.exp((-p.contrast * (x - shoulderStart)) / room);
    const lineWeight = smoothstep(0, p.start, x);
    return (1 - lineWeight) * p.start * (x / p.start) ** p.black + lineWeight * line(x);
  };
}

// === COLOUR OPERATORS ===

function neutral(colour: Rgb): Rgb {
  const compressionStart = 0.8 - 0.04;
  const lowest = Math.min(...colour);
  const offset = lowest < 0.08 ? lowest - 6.25 * lowest * lowest : 0.04;
  const shifted = map(colour, (x) => x - offset);
  const peak = Math.max(...shifted);
  if (peak < compressionStart) return shifted;
  const room = 1 - compressionStart;
  const newPeak = 1 - (room * room) / (peak + room - compressionStart);
  const whiteShare = 1 - 1 / (0.15 * (peak - newPeak) + 1);
  return map(shifted, (x) => lerp((x * newPeak) / peak, newPeak, whiteShare));
}

function acesHill(colour: Rgb): Rgb {
  const fitted = map(
    multiply([[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]], colour),
    (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081),
  );
  const out = multiply(
    [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]],
    fitted,
  );
  return map(out, (x) => clamp(x, 0, 1));
}

/** Godot's AgX: contrast 1.25, white 16.29 times the display peak, clamped to the display at the end. */
function agx(colour: Rgb, peak: number): Rgb {
  const contrast = 1.25;
  const grey = 0.18;
  const white = 16.29 * peak;
  const toeOffset = (1 / grey - 1) * grey ** contrast;
  const toe = (x: number): number => x ** contrast / (x ** contrast + toeOffset);
  const slope = (contrast * grey ** (contrast - 1) * toeOffset) / (grey ** contrast + toeOffset) ** 2;
  const room = peak - grey;
  const w = ((white - grey) ** 2 / room) * slope;
  const curve = (x: number): number => {
    if (x < grey) return toe(x);
    const s = slope * (x - grey);
    return Math.min(peak, grey + (s * (1 + (x - grey) / w)) / (1 + s / room));
  };
  const inset: Matrix = [
    [0.544814746488245, 0.373787398372697, 0.0813978551390581],
    [0.140416948464053, 0.754137554567394, 0.105445496968552],
    [0.0888104196149096, 0.178871756420858, 0.732317823964232],
  ];
  const outset: Matrix = [
    [1.96488741169489, -0.855988495690215, -0.108898916004672],
    [-0.299313364904742, 1.3263979646198, -0.0270845997150571],
    [-0.164352742528393, -0.238183969428088, 1.40253671195648],
  ];
  const positive = map(colour, (x) => Math.max(0, x));
  return map(multiply(outset, map(multiply(inset, positive), curve)), (x) => clamp(x, 0, peak));
}

/** Works in units of 100 nits, with paper white at 250 nits. Input is scaled by `inputScale` first. */
function gt7(colour: Rgb, peakInPaperWhites: number, inputScale: number): Rgb {
  const paperWhite = 2.5;
  const peak = peakInPaperWhites * paperWhite;
  const scene = map(multiply(TO_REC2020, colour), (x) => Math.max(0, x) * inputScale);
  const skewed = map(scene, (x) => gt7Curve(x, peak));
  const [sceneI, sceneCt, sceneCp] = toICtCp(scene);
  const [skewedI] = toICtCp(skewed);
  const [peakI] = toICtCp([peak, peak, peak]);
  const chroma = 1 - smoothstep(0.98, 1.16, sceneI / peakI);
  const scaled = fromICtCp([skewedI, sceneCt * chroma, sceneCp * chroma]);
  const mixed = zip(skewed, scaled, (a, b) => Math.min(lerp(a, b, 0.6), peak) / paperWhite);
  return map(multiply(FROM_REC2020, mixed), (x) => clamp(x, 0, peakInPaperWhites));
}

function gt7Curve(x: number, peak: number): number {
  const [alpha, grey, linear, toe] = [0.25, 0.538, 0.444, 1.28] as const;
  const k = (linear - 1) / (alpha - 1);
  if (x >= linear * peak) return peak * (linear + k) - peak * k * Math.exp((linear - x / peak) / k);
  return lerp(grey * (x / grey) ** toe, x, smoothstep(0, grey, x));
}

// === ICtCp AND PQ (integer coefficients over 4096, as in BT.2100) ===

const PQ = { n: 2610 / 16384, m: (2523 / 4096) * 128, c1: 3424 / 4096, c2: (2413 / 4096) * 32, c3: (2392 / 4096) * 32 };

function toICtCp(colour: Rgb): Rgb {
  const lms = multiply([[1688, 2146, 262], [683, 2951, 462], [99, 309, 3688]], colour);
  const encoded = map(lms, (x) => {
    const g = (x / 4096 / 100) ** PQ.n; // 1 is 100 nits; PQ is defined to 10000
    return ((PQ.c1 + PQ.c2 * g) / (1 + PQ.c3 * g)) ** PQ.m;
  });
  const out = multiply([[2048, 2048, 0], [6610, -13613, 7003], [17933, -17390, -543]], encoded);
  return map(out, (x) => x / 4096);
}

function fromICtCp(colour: Rgb): Rgb {
  const encoded = multiply([[1, 0.00860904, 0.11103], [1, -0.00860904, -0.11103], [1, 0.560031, -0.320627]], colour);
  const lms = map(encoded, (x) => {
    const g = clamp(x, 0, 1) ** (1 / PQ.m);
    return 100 * (Math.max(g - PQ.c1, 0) / (PQ.c2 - PQ.c3 * g)) ** (1 / PQ.n);
  });
  const out = multiply(
    [[3.43661, -2.50645, 0.0698454], [-0.79133, 1.9836, -0.192271], [-0.0259499, -0.0989137, 1.12486]],
    lms,
  );
  return map(out, (x) => Math.max(0, x));
}

// === PRIMARIES ===

const D65: readonly [number, number] = [0.3127, 0.329];
const REC709_TO_XYZ = rgbToXyz([[0.64, 0.33], [0.3, 0.6], [0.15, 0.06]]);
const REC2020_TO_XYZ = rgbToXyz([[0.708, 0.292], [0.17, 0.797], [0.131, 0.046]]);
const TO_REC2020 = product(invert(REC2020_TO_XYZ), REC709_TO_XYZ);
const FROM_REC2020 = invert(TO_REC2020);

function rgbToXyz(primaries: readonly [readonly [number, number], readonly [number, number], readonly [number, number]]): Matrix {
  const toXyz = ([x, y]: readonly [number, number]): Rgb => [x / y, 1, (1 - x - y) / y];
  const columns = transpose([toXyz(primaries[0]), toXyz(primaries[1]), toXyz(primaries[2])]);
  const scale = multiply(invert(columns), toXyz(D65));
  return [zip(columns[0], scale, (a, b) => a * b), zip(columns[1], scale, (a, b) => a * b), zip(columns[2], scale, (a, b) => a * b)];
}

// === SMALL MATHS ===

function clamp(x: number, low: number, high: number): number {
  return Math.min(Math.max(x, low), high);
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smoothstep(low: number, high: number, x: number): number {
  const t = clamp((x - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}
function perChannel(curve: (x: number) => number): Operator {
  return (colour) => map(colour, curve);
}
function map(c: Rgb, f: (x: number) => number): Rgb {
  return [f(c[0]), f(c[1]), f(c[2])];
}
function zip(a: Rgb, b: Rgb, f: (x: number, y: number) => number): Rgb {
  return [f(a[0], b[0]), f(a[1], b[1]), f(a[2], b[2])];
}
function dot(a: Rgb, b: Rgb): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: Rgb, b: Rgb): Rgb {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function multiply(m: Matrix, v: Rgb): Rgb {
  return [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
}
function transpose(m: Matrix): Matrix {
  return [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];
}
function product(a: Matrix, b: Matrix): Matrix {
  const columns = transpose(b);
  return transpose([multiply(a, columns[0]), multiply(a, columns[1]), multiply(a, columns[2])]);
}
function invert(m: Matrix): Matrix {
  const determinant = dot(m[0], cross(m[1], m[2]));
  const scale = (v: Rgb): Rgb => map(v, (x) => x / determinant);
  return transpose([scale(cross(m[1], m[2])), scale(cross(m[2], m[0])), scale(cross(m[0], m[1]))]);
}
