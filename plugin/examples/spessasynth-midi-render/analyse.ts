/** Our own WAV reader and measurements; nothing here calls the synthesiser. */

export interface Wav { format: number; channels: number; rate: number; bits: number; frames: number; data: [Float64Array, Float64Array] }

export function readWav(file: Buffer): Wav {
  if (file.toString("latin1", 0, 4) !== "RIFF" || file.toString("latin1", 8, 12) !== "WAVE") throw new Error("not a WAV");
  let format = 0, channels = 0, rate = 0, bits = 0;
  for (let at = 12; at + 8 <= file.length;) {
    const id = file.toString("latin1", at, at + 4);
    const size = file.readUInt32LE(at + 4);
    const body = at + 8;
    if (id === "fmt ") {
      format = file.readUInt16LE(body);
      channels = file.readUInt16LE(body + 2);
      rate = file.readUInt32LE(body + 4);
      bits = file.readUInt16LE(body + 14);
    } else if (id === "data") {
      if (bits !== 16 || channels !== 2) throw new Error(`expected 16-bit stereo, got ${bits}-bit x${channels}`);
      const frames = size / 4;
      const data: [Float64Array, Float64Array] = [new Float64Array(frames), new Float64Array(frames)];
      for (let i = 0; i < frames; i++) {
        data[0][i] = file.readInt16LE(body + i * 4) / 32_768;
        data[1][i] = file.readInt16LE(body + i * 4 + 2) / 32_768;
      }
      return { format, channels, rate, bits, frames, data };
    }
    at = body + size + (size % 2);
  }
  throw new Error("no data chunk");
}

export function mono(w: Wav): Float64Array {
  return w.data[0].map((v, i) => v + (w.data[1][i] ?? 0));
}

export function peak(x: Float64Array, from = 0, to = x.length): number {
  let p = 0;
  for (let i = Math.max(0, from); i < Math.min(to, x.length); i++) p = Math.max(p, Math.abs(x[i] ?? 0));
  return p;
}

export function rms(x: Float64Array, rate: number, from: number, to: number): number {
  const a = Math.round(from * rate), b = Math.round(to * rate);
  let sum = 0;
  for (let i = a; i < b; i++) sum += (x[i] ?? 0) ** 2;
  return Math.sqrt(sum / (b - a));
}

export const db = (ratio: number): number => (ratio > 0 ? 20 * Math.log10(ratio) : -Infinity);

/**
 * First time, from 10 ms before `expected`, that |x| passes both 20% of the note's own peak and 1.5 times whatever
 * was still sounding 40 to 10 ms before it. A note that starts more than 10 ms early raises that background and
 * gives NaN, which fails; so does a note that never appears.
 */
export function onset(x: Float64Array, rate: number, expected: number): number {
  const at = (s: number): number => Math.round((expected + s) * rate);
  const own = 0.2 * peak(x, at(0.05), at(0.2));
  if (own < 1e-4) return NaN;
  const threshold = Math.max(own, 1.5 * peak(x, at(-0.04), at(-0.01)));
  for (let i = Math.max(0, at(-0.01)); i < at(0.1); i++) {
    if (Math.abs(x[i] ?? 0) > threshold) return i / rate;
  }
  return NaN;
}

/** Hann-windowed amplitude at one frequency. */
export function amplitude(x: Float64Array, rate: number, from: number, to: number, hz: number, stride = 1): number {
  const a = Math.round(from * rate), n = Math.floor((Math.round(to * rate) - a) / stride);
  const w = (2 * Math.PI * hz * stride) / rate, h = (2 * Math.PI) / n;
  const cw = Math.cos(w), sw = Math.sin(w), ch = Math.cos(h), sh = Math.sin(h);
  let re = 0, im = 0, c = 1, s = 0, wc = 1, ws = 0; // rotating phasors instead of a cos and sin per sample
  for (let i = 0; i < n; i++) {
    const v = (x[a + i * stride] ?? 0) * (0.5 - 0.5 * wc);
    re += v * c;
    im -= v * s;
    [c, s] = [c * cw - s * sw, s * cw + c * sw];
    [wc, ws] = [wc * ch - ws * sh, ws * ch + wc * sh];
  }
  return (4 * Math.hypot(re, im)) / n;
}

/** Strongest frequency from 80 to 800 Hz: a coarse scan, then three finer ones. The coarse one reads every 8th sample. Not told what to expect. */
export function pitch(x: Float64Array, rate: number, from: number, to: number): number {
  let lo = 80, hi = 800, step = 2, best = 0;
  for (let pass = 0; pass < 4; pass++) {
    let top = -1;
    for (let hz = lo; hz <= hi; hz += step) {
      const a = amplitude(x, rate, from, to, hz, pass === 0 ? 8 : 1);
      if (a > top) { top = a; best = hz; }
    }
    lo = best - step;
    hi = best + step;
    step /= 10;
  }
  return best;
}

export const cents = (hz: number, reference: number): number => 1200 * Math.log2(hz / reference);
