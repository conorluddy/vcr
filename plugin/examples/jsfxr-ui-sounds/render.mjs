// The recipe under test: stored parameters -> WAV bytes. `node render.mjs <dir>` writes every sound in sounds.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import jsfxr from 'jsfxr';

const { Params, sfxr } = jsfxr;

/** Small seeded generator (mulberry32). */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Run fn with Math.random seeded, and always put the original back. */
export function withSeed(seed, fn) {
  const original = Math.random;
  Math.random = seededRandom(seed);
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

/** Params() fills every field the scene leaves out; a plain object with a gap can hang the renderer. */
export function complete(stored) {
  return new Params().fromJSON({ sound_vol: 0.25, sample_rate: 44100, sample_size: 16, ...stored });
}

export const toBytes = (wave) => Buffer.from(wave.dataURI.split(',')[1], 'base64');

export function renderWav(stored, seed) {
  const wave = withSeed(seed, () => sfxr.toWave(complete(stored)));
  return { bytes: toBytes(wave), clipped: wave.clipping, samples: wave.buffer };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  mkdirSync(dir, { recursive: true });
  const sounds = JSON.parse(readFileSync(new URL('sounds.json', import.meta.url), 'utf8'));
  for (const [name, { params, seed }] of Object.entries(sounds)) writeFileSync(`${dir}/${name}.wav`, renderWav(params, seed).bytes);
}
