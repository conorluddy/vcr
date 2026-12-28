/** Contact sheet: waveform and spectrogram of a render, with the expected onsets and pitches drawn on top. */
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { mono, readWav } from "./analyse.js";
import { BEND_TICK, hertz, NOTES, seconds } from "./score.js";

const W = 1800, WAVE_H = 170, SPEC_H = 420, GAP = 46, MAX_HZ = 1800, N = 4096;

function fft(re: Float64Array, im: Float64Array): void {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j] ?? 0, re[i] ?? 0];
      [im[i], im[j]] = [im[j] ?? 0, im[i] ?? 0];
    }
  }
  for (let len = 2; len <= N; len <<= 1) {
    for (let k = 0; k < len / 2; k++) {
      const c = Math.cos((2 * Math.PI * k) / len), s = -Math.sin((2 * Math.PI * k) / len);
      for (let i = k; i < N; i += len) {
        const j = i + len / 2, a = re[j] ?? 0, b = im[j] ?? 0;
        const tr = a * c - b * s, ti = a * s + b * c;
        re[j] = (re[i] ?? 0) - tr; im[j] = (im[i] ?? 0) - ti;
        re[i] = (re[i] ?? 0) + tr; im[i] = (im[i] ?? 0) + ti;
      }
    }
  }
}

async function panel(file: string, title: string): Promise<Buffer> {
  const w = readWav(readFileSync(file));
  const x = mono(w), length = w.frames / w.rate;
  const px = (s: number): number => (s / length) * W;
  const py = (hz: number): number => SPEC_H * (1 - hz / MAX_HZ);
  const spec = Buffer.alloc(W * SPEC_H * 3);
  for (let col = 0; col < W; col++) {
    const centre = Math.round(((col + 0.5) / W) * w.frames);
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = (x[centre - N / 2 + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    fft(re, im);
    for (let row = 0; row < SPEC_H; row++) {
      const bin = Math.round(((1 - row / SPEC_H) * MAX_HZ * N) / w.rate);
      const level = 20 * Math.log10((4 * Math.hypot(re[bin] ?? 0, im[bin] ?? 0)) / N + 1e-9);
      const v = Math.max(0, Math.min(1, (level + 80) / 70));
      spec.set([Math.round(255 * v ** 0.8), Math.round(220 * v ** 1.6), Math.round(70 + 90 * v * (1 - v))], (row * W + col) * 3);
    }
  }
  const lanes = w.data.map((c, lane) => {
    let d = "";
    for (let col = 0; col < W; col++) {
      let lo = 0, hi = 0;
      for (let i = Math.floor((col / W) * w.frames); i < ((col + 1) / W) * w.frames; i++) { lo = Math.min(lo, c[i] ?? 0); hi = Math.max(hi, c[i] ?? 0); }
      const mid = GAP + WAVE_H * (lane ? 0.75 : 0.25);
      d += `M${col + 0.5} ${mid - hi * 260 - 0.5}V${mid - lo * 260 + 0.5}`;
    }
    return `<path d="${d}" stroke="${lane ? "#e07b39" : "#2b6cb0"}"/>`;
  }).join("");
  const specTop = GAP + WAVE_H + 8;
  const marks = NOTES.map((n) => {
    const a = px(seconds(n.tick)), b = px(seconds(n.tick + n.dur)), y = specTop + py(hertz(n.key));
    const bend = n.id === "bend" ? px(seconds(BEND_TICK)) : b;
    const bent = n.id === "bend" ? `<path d="M${bend} ${specTop + py(493.86)}H${b}" stroke="#7fffd4" stroke-width="2"/>` : "";
    return `<path d="M${a} ${GAP - 6}V${specTop + SPEC_H}" stroke="#d11" stroke-dasharray="4 4"/><path d="M${a} ${y}H${bend}" stroke="#7fffd4" stroke-width="2"/>${bent}
<text x="${a + 3}" y="${GAP - 10}" font-size="13" fill="#111">${n.id}</text>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${specTop + SPEC_H}" font-family="sans-serif"><text x="4" y="16" font-size="16" fill="#111">${title}</text>${lanes}${marks}</svg>`;
  return sharp({ create: { width: W, height: specTop + SPEC_H, channels: 3, background: "#fff" } })
    .composite([{ input: spec, raw: { width: W, height: SPEC_H, channels: 3 }, left: 0, top: specTop }, { input: Buffer.from(svg), left: 0, top: 0 }])
    .png().toBuffer();
}

const key = "red dashes: expected onsets; green: expected fundamentals; blue/orange: left/right; spectrogram 0-1800 Hz";
const panels = [await panel("output/dry.wav", `dry (effects off). ${key}`), await panel("output/wet.wav", "wet (default reverb and chorus)")];
const height = GAP + WAVE_H + 8 + SPEC_H;
await sharp({ create: { width: W, height: height * 2 + 20, channels: 3, background: "#fff" } })
  .composite(panels.map((input, i) => ({ input, left: 0, top: i * (height + 20) }))).png().toFile("output/sheet.png");
