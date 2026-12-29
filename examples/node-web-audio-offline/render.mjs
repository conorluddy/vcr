// Renders one second of a 440 Hz tone with a gain envelope, offline, in Node. Writes float samples and a 16-bit WAV.
import { writeFileSync } from "node:fs";
import { OfflineAudioContext } from "node-web-audio-api";
const [, , name, frequency = "440"] = process.argv;
const rate = 48000;
const context = new OfflineAudioContext(1, rate, rate);
const oscillator = context.createOscillator();
const gain = context.createGain();
oscillator.frequency.value = Number(frequency);
gain.gain.setValueAtTime(0, 0);
gain.gain.linearRampToValueAtTime(0.5, 0.05);
gain.gain.setValueAtTime(0.5, 0.8);
gain.gain.linearRampToValueAtTime(0, 1);
oscillator.connect(gain).connect(context.destination);
oscillator.start(0);
const buffer = await context.startRendering();
const samples = new Float32Array(buffer.length);
buffer.copyFromChannel(samples, 0); // the README calls getChannelData unreliable
writeFileSync(`output/${name}.f32`, Buffer.from(samples.buffer));
const wav = Buffer.alloc(44 + samples.length * 2);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + samples.length * 2, 4); wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(samples.length * 2, 40);
samples.forEach((sample, index) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + index * 2));
writeFileSync(`output/${name}.wav`, wav);
process.exit(0);
