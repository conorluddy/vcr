---
name: plinkfx
description: Render named sound effects (UI clicks, pickups, hits, whooshes, footsteps) offline to 48 kHz mono WAV with plinkfx in Node. Load when a scene needs a ready effect by name; use jsfxr for effects from raw sfxr parameters and Csound for music.
---

# plinkfx

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- 274 named effects, four seeded takes each. The sounds and renders are CC0, the code MIT.
- Partial evidence: 0.3.0, Linux x86_64. All 1,096 takes were byte-identical across two processes and unclipped. Nobody listened; have a person do so. macOS is untested.
- For ambience or designed layers use `csound`; to trim or fade use `sox`.

## Capability map
Reference: [README](https://github.com/maximilianfeix/plinkfx#readme).
- Tested: `list`, `render`, `export --variants`, `check`, `level`; library `render`, `wav`; recipes with `at`, `a`, `h`, `d`, `freq`, `vary`.
- Documented, untested: `play` (picks a random take), OGG, `--sprite`, `--png`, `mcp`, `plinkfx/meter`.

## Install and doctor
`pnpm add plinkfx@0.3.0` in the project. `vcr doctor` does not probe it.

## Smoke test
```text
cd examples/plinkfx-sound-effects && ./run.sh   # needs ffmpeg, python3; about a minute
# expect: KNOWN FAIL: edges
# expect: KNOWN FAIL: check-lists-takes
# expect: plinkfx-sound-effects: OK
```

## Silent failures
- **File start is not the hit.** `tree-fall` hits 958.9 ms in, `loot-rare` 251.9; 143 of 1,080 one-shot takes hit over a 24 fps frame late. Measure the take you use.
- **Library options:** the take is `seed`, not `variant`, which is ignored. `render` defaults to 44,100 Hz, and `wav(x)` without a rate labels a 48 kHz render 44,100 (1000 Hz plays at 918.8).
- `--variant` counts from 0, `export --variants` names files from 1: `--variant 1` is `coin-2.wav`.
- A misspelt recipe field is ignored everywhere. The library also turns an unknown `wave` into a sine; the command rejects it.
- `render` exits 0 on a recipe that clips. Run `check` on it (exits 1), then `level`.
- `rain-loop`, `wind-loop`, `engine-idle` and `force-field` files start and end at level. Loop them, or fade both ends (fade untested).
- `-o coin.mp3` writes a WAV.
- Noise changes with the sample rate: `whoosh` at 44,100 and 48,000 Hz are different takes. Fix the rate (DELIVERY-AUDIO-SAMPLE-RATE).

## Recipe
```js
import { writeFileSync } from 'node:fs';
import { render, wav } from 'plinkfx';
const rate = 48000;
const x = render('coin', { sampleRate: rate, seed: 0 }); // same bytes every run
writeFileSync('coin.wav', wav(x, rate));
const top = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const hit = x.findIndex((v) => Math.abs(v) >= top / 2);  // samples before the hit
```
Start the file at cue minus `hit` (SOUND-SFX-PEAK-ALIGN):
`[0:a]adelay=<cueSamples - hit>S[a];[1:a]adelay=...S[b];[a][b]amix=inputs=2:normalize=0`. Three effects landed within 0.65 ms. Don't use the highest sample: `coin` starts at once but peaks at 26.4 ms.

For repeats, step through seeds 0 to 3 (SOUND-SFX-REPEAT) and measure each hit.

## Level
- Five takes exceed -1 dBTP at 48 kHz, the highest -0.73 (SOUND-TRUE-PEAK): `card-deal-1`, `card-deal-3`, `card-flip-4`, `enemy-hit-1`, `gunshot-3`. `check --all` names one take per sound, misses `card-deal-3` and exits 0. Run `check` on the WAV files instead.
- Sounds run from -26.2 to -14.0 LUFS (loudest 400 ms). Balance them in the mix.

## Troubleshooting
- `no sound called "coins". Did you mean coin?`: names come from `plinkfx list`.
- `unknown option --seed`: the command calls it `--variant`.

## Official docs
- https://github.com/maximilianfeix/plinkfx
- https://www.npmjs.com/package/plinkfx
