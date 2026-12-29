// Second process: every take through the library, in reverse order, plus the library's quiet mistakes.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { names, render, wav } from 'plinkfx';

const RATE = 48000;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

const hashes = {};
for (const name of [...names].reverse()) {
  for (const seed of [3, 2, 1, 0]) hashes[`${name}-${seed + 1}`] = sha(wav(render(name, { sampleRate: RATE, seed }), RATE));
}

mkdirSync('output/probe', { recursive: true });
// The same stored recipe at four rates, and 40 seeds of a varied one.
const tone = { layers: [{ wave: 'sine', freq: 1000, at: 0.25, a: 0.002, h: 0.2, d: 0.1 }], gain: 0.5 };
for (const rate of [22050, 44100, 48000, 96000]) writeFileSync(`output/probe/tone-${rate}.wav`, wav(render(tone, { sampleRate: rate }), rate));
const varied = { layers: [{ wave: 'sine', freq: 1000, h: 0.2, d: 0.1 }], vary: 2, gain: 0.5 };
for (let seed = 0; seed < 40; seed++) writeFileSync(`output/probe/vary-${seed}.wav`, wav(render(varied, { sampleRate: RATE, seed }), RATE));
// Named sounds at the library's default rate, for comparison with the 48 kHz export.
for (const name of ['confirm', 'coin', 'whoosh', 'step-grass', 'gunshot', 'enemy-hit', 'card-deal', 'card-flip']) {
  for (const seed of [0, 1, 2, 3]) writeFileSync(`output/probe/${name}-${seed + 1}-44100.wav`, wav(render(name, { seed })));
}
// A 48 kHz render written with wav()'s default rate.
writeFileSync('output/probe/wrong-header.wav', wav(render(tone, { sampleRate: RATE })));

const quiet = {
  'render(name, { variant: 2 }) returns take 0': same(render('coin'), render('coin', { variant: 2 })),
  'unknown wave renders as a sine': same(render({ layers: [{ wave: 'sawtooth' }] }), render({ layers: [{ wave: 'sine' }] })),
  'misspelt field is ignored': same(render({ layers: [{ freqency: 880 }] }), render({ layers: [{}] })),
  'text as a number gives an empty file': render({ layers: [{ freq: 'x' }] }).length <= 1,
};
let unknownName = '';
try { render('nosuch'); } catch (error) { unknownName = error.message; }
const { version } = createRequire(import.meta.url)('plinkfx/package.json');
writeFileSync(process.argv[2], JSON.stringify({ version, names, hashes, quiet, unknownName, catalogue: JSON.parse(readFileSync('node_modules/plinkfx/dist/catalog.json', 'utf8')) }));
