---
name: jsfxr
description: Render short interface sounds (clicks, blips, chimes, noise) to WAV in Node from about twenty stored jsfxr parameters. Load when a scene needs sample-free UI sound effects kept as data; use Tone.js or Csound for music.
---

# jsfxr

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Interface sounds stored in scene data, rendered offline and mixed with `ffmpeg`. For scored notes use `csound` or `tone-js`; to edit or fade a WAV use `sox`.
- Partial evidence: 1.4.1, Node 22, Linux x86_64. Pitch, length, waveform, envelope and tonal peaks matched the sfxr formulas; noise peaked up to 0.30 dB above. Nobody listened. macOS is untested.

## Capability map
Reference: [README](https://github.com/chr15m/jsfxr#library).
- Tested: `Params`, `fromJSON`, `sfxr.toWave`, `toBuffer`, `b58encode`, `generate` presets, `sfxr-to-wav`; pitch, envelope, punch, pitch step, duty.
- Documented, untested: `play`, `toAudio`, `toWebAudio`, `mutate`; filter sweeps, flanger, vibrato, repeat.

## Install and doctor
`pnpm add jsfxr@1.4.1` in the project. `vcr doctor` does not probe it.

## Smoke test
```text
cd examples/jsfxr-ui-sounds && ./run.sh   # needs ffmpeg
# expect: KNOWN FAIL: hiss.peak
# expect: jsfxr-ui-sounds: OK
```

## Recipe
Copy `withSeed` and `renderWav` from the example's `render.mjs`:
```js
const p = new Params().fromJSON({ sound_vol: 0.25, sample_rate: 44100, sample_size: 16, ...stored });
const wave = withSeed(seed, () => sfxr.toWave(p)); // seeds Math.random, restores it in finally
writeFileSync(file, Buffer.from(wave.dataURI.split(',')[1], 'base64'));
```
- Pitch in Hz = 3528 * (p_base_freq² + 0.001); the top note was 15.67 cents sharp from rounding.
- Each envelope stage in samples = p² * 100000, at 44,100 per second.
- `wave_type`: 0 square, 1 saw, 2 sine, 3 noise. Type 1 is a triangle until `p_duty` is 1.
- Store parameters, not preset names: presets are random rolls. Seed every render (SOUND-SYNTH-DETERMINISM); unseeded noise changes each run.

## Level
- Check `wave.clipping === 0` (SOUND-CLIP). The `Params` default volume 0.5 clips a sine; at 0.25, 26 of 40 `explosion` rolls clipped.
- To set a peak, render once, measure `wave.buffer`, then set `sound_vol = log1p(expm1(0.25) * target / peak)` and render again with the same seed.
- Equal peaks are not equal loudness: 7.4 LU still separated the seven sounds. FFmpeg can't measure a 74 ms sound (-70 LUFS); pad it with silence and compare the loudest 400 ms.

## Silent failures
- **`sample_rate: 48000` puts every sample at full scale; 32000 plays slow and low.** Render at 44100, then `ffmpeg -ar 48000` (DELIVERY-AUDIO-SAMPLE-RATE). 22050 and 11025 are fine.
- 8-bit (the default) with zero sustain or decay has a full-scale click; the `tone` preset always does. Use 16.
- A plain object missing `p_env_decay` never returns; one missing `sound_vol` is silent. Go through `Params`.
- `p_freq_limit` above `p_base_freq` gives an empty file; a slide that reaches the limit stops dead at that level.
- `p_lpf_freq: 0` is silent.
- Narrow pulses (`p_duty` 0.8) carry DC; `p_hpf_freq: 0.1` removed it.
- Don't render twice from one `SoundEffect`: the second starts where the first ended.
- base58 strings drop volume, rate and bit depth.
- `toBuffer` returns bytes with no WAV header.

## Command line
`sfxr-to-wav out.wav < sound.json` matches the library's bytes. Noise can't be seeded, and the name must contain `.wav`.

## Troubleshooting
- `ENXIO ... /dev/stdin` from Node's `spawnSync` with `input`: pass a file on stdin.
- `ERROR: Bad wave type: NaN` (a thrown string): `wave_type` must be a number.

## Official docs
- https://github.com/chr15m/jsfxr
- https://github.com/grimfang4/sfxr (mirror of the original C++ source)
