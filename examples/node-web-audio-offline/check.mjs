import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const bytes = readFileSync("output/a.f32");
const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
const rms = (from, to) => { let sum = 0; const a = Math.round(from * 48000), b = Math.round(to * 48000); for (let i = a; i < b; i++) sum += samples[i] ** 2; return Math.sqrt(sum / (b - a)); };
let crossings = 0;
for (let i = 9601; i <= 33600; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
const measured = { frequency_hz: crossings / 0.5, attack: rms(0.005, 0.04), sustain: rms(0.2, 0.7), release: rms(0.85, 0.95), tail: rms(0.98, 0.999) };
const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels,duration", "-of", "json", "output/a.wav"], { encoding: "utf8" })).streams[0];
const result = {
  version: JSON.parse(readFileSync("node_modules/node-web-audio-api/package.json", "utf8")).version,
  samples: samples.length,
  frequency_within_2_hz: Math.abs(measured.frequency_hz - 440) <= 2,
  sustain_rms_matches_half_scale_sine: Math.abs(measured.sustain - 0.5 / Math.SQRT2) < 0.002,
  envelope_order: measured.attack < measured.sustain && measured.release < measured.sustain && measured.tail < 0.03,
  separate_processes_identical: bytes.equals(readFileSync("output/b.f32")),
  wav: { codec: probe.codec_name, sample_rate: probe.sample_rate, channels: probe.channels, duration: Number(probe.duration) },
};
console.log(JSON.stringify(measured));
if (Object.values(result).includes(false)) { console.error(result); process.exit(1); }
writeFileSync("output/result.json", `${JSON.stringify(result, null, 2)}\n`);
