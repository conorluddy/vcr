// output/contact.png: waveform and spectrogram of each sound, plus two broken renders.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { decode, spectrum } from './measure.mjs';

const W = 620, H = 130, GAP = 10, TOP = 26, FULL = 0.7;
const rows = [...Object.keys(JSON.parse(readFileSync('sounds.json', 'utf8'))).map((n) => [n, `output/a/${n}.wav`]),
  ['TRAP: soft rendered at 48,000 Hz', 'output/probe/rate-48000.wav'], ['TRAP: soft, 8-bit, zero decay (click at the end)', 'output/probe/trap-zero-decay-8.wav']];
const layers = [];
let svg = '';
for (const [r, [name, file]] of rows.entries()) {
  const { x, rate } = decode(file), y = r * (H + TOP + GAP) + TOP, right = W + GAP * 2, span = FULL * rate * (name === 'hiss' ? 2 : 1);
  svg += `<text x="${GAP}" y="${y - 8}" font-family="sans-serif" font-size="15" fill="#fff">${name}: ${(x.length / rate).toFixed(3)} s, axis ${(span / rate).toFixed(1)} s, full height = full scale | spectrogram 0 to ${(rate / 4000).toFixed(1)} kHz</text>`;
  svg += `<rect x="${GAP}" y="${y}" width="${W}" height="${H}" fill="#161b22"/><path stroke="#555" d="M${GAP} ${y + H / 2}h${W}"/>`;
  let d = '';
  for (let c = 0; c < W; c++) {
    const part = x.slice(Math.floor((c * span) / W), Math.floor(((c + 1) * span) / W));
    if (!part.length) break;
    d += `M${GAP + c + 0.5} ${y + (H / 2) * (1 - Math.max(...part)) - 0.5}V${y + (H / 2) * (1 - Math.min(...part)) + 0.5}`;
  }
  svg += `<path stroke="#58a6ff" d="${d}"/>`;
  const px = Buffer.alloc(W * H * 3);
  for (let c = 0; c < W; c++) {
    const at = Math.floor((c * span) / W) - 512, p = at < x.length ? spectrum(Float32Array.from({ length: 1024 }, (_, i) => x[at + i] ?? 0), 0, 1024, 1024) : null;
    for (let j = 0; j < H; j++) {
      const v = p ? Math.max(0, Math.min(1, (10 * Math.log10(p[Math.floor((j / H) * 256)] + 1e-9) + 30) / 75)) : 0, o = ((H - 1 - j) * W + c) * 3;
      px[o] = 255 * Math.min(1, v * 1.6); px[o + 1] = 255 * v ** 2; px[o + 2] = 90 * Math.sin(v * Math.PI);
    }
  }
  layers.push({ input: await sharp(px, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer(), left: right, top: y });
}
const width = W * 2 + GAP * 3, height = rows.length * (H + TOP + GAP) + GAP;
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#0d1117"/>${svg}</svg>`)).composite(layers).png().toFile('output/contact.png');
