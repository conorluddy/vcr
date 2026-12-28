// Measurements on decoded audio. FFmpeg decodes; nothing here comes from jsfxr.
import { execFileSync, spawnSync } from 'node:child_process';

export function decode(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-c:a', 'pcm_f32le', '-'], { maxBuffer: 1 << 28 });
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file], { encoding: 'utf8' })).streams[0];
  return { x: new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), rate: Number(p.sample_rate), codec: p.codec_name, channels: p.channels };
}

/** Rising zero crossings, interpolated, first to last inside [from, to). */
export function crossingHz(x, rate, from, to) {
  const at = [];
  for (let i = from + 1; i < to; i++) if (x[i - 1] <= 0 && x[i] > 0) at.push(i - 1 + x[i - 1] / (x[i - 1] - x[i]));
  return at.length < 3 ? NaN : ((at.length - 1) * rate) / (at.at(-1) - at[0]);
}

/** Hann-windowed power spectrum, radix 2. */
export function spectrum(x, from, to, size) {
  const re = new Float64Array(size), im = new Float64Array(size), n = Math.min(to - from, size);
  for (let i = 0; i < n; i++) re[i] = x[from + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n));
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }
  }
  for (let len = 2; len <= size; len <<= 1) {
    const h = len / 2;
    for (let k = 0; k < h; k++) {
      const c = Math.cos((-2 * Math.PI * k) / len), s = Math.sin((-2 * Math.PI * k) / len);
      for (let i = k; i < size; i += len) {
        const j = i + h, r = re[j] * c - im[j] * s, m = re[j] * s + im[j] * c;
        re[j] = re[i] - r; im[j] = im[i] - m; re[i] += r; im[i] += m;
      }
    }
  }
  return Float64Array.from({ length: size / 2 }, (_, i) => re[i] ** 2 + im[i] ** 2);
}

/** Strongest FFT peak, refined by a parabola on the log spectrum. */
export function fftHz(x, rate, from, to) {
  const size = 65536, p = spectrum(x, from, to, size);
  let k = 1;
  for (let i = 2; i < p.length - 1; i++) if (p[i] > p[k]) k = i;
  const [a, b, c] = [p[k - 1], p[k], p[k + 1]].map(Math.log);
  return ((k + (0.5 * (a - c)) / (a - 2 * b + c)) * rate) / size;
}

/** Level of harmonics 2 and 3 against the fundamental, dB. */
export function harmonics(x, rate, from, to, hz) {
  const size = 65536, p = spectrum(x, from, to, size);
  const top = (f) => { const k = Math.round((f * size) / rate); let m = 0; for (let i = k - 20; i <= k + 20; i++) m = Math.max(m, p[i] ?? 0); return m; };
  return [2, 3].map((h) => 10 * Math.log10(top(h * hz) / top(hz)));
}

/** Averaged spectrum (Welch, 512 bins of 1024) and the frequency of its lowest point below maxHz. */
export function nullHz(x, rate, from, to, maxHz) {
  const size = 1024, sum = new Float64Array(size / 2);
  for (let i = from; i + size <= to; i += size / 2) spectrum(x, i, i + size, size).forEach((v, k) => { sum[k] += v; });
  let k = 2;
  for (let i = 3; (i * rate) / size < maxHz; i++) if (sum[i] < sum[k]) k = i;
  return (k * rate) / size;
}

export const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
export const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
export const mean = (x) => x.reduce((s, v) => s + v, 0) / x.length;
export const db = (v) => 20 * Math.log10(v);
export const cents = (a, b) => 1200 * Math.log2(a / b);
export const medianAbs = (x, at, half) => { const w = Array.from(x.slice(Math.max(0, at - half), at + half), Math.abs).sort((a, b) => a - b); return w[w.length >> 1]; };

/** FFmpeg ebur128: integrated loudness, and the loudest 400 ms after padding with silence. */
export function loudness(file, pad) {
  const chain = `${pad ? 'apad=pad_dur=1,' : ''}ebur128=framelog=verbose`;
  const log = spawnSync('ffmpeg', ['-hide_banner', '-v', 'verbose', '-i', file, '-af', chain, '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const momentary = [...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
  return { integrated: Number(log.match(/Integrated loudness:\s*I:\s*(-?[\d.]+|-inf|nan)/)?.[1]), momentaryMax: momentary.length ? Math.max(...momentary) : null };
}
