# jsfxr interface sounds from scene data

`sounds.json` holds seven interface sounds as stored jsfxr parameters. `render.mjs` turns them into WAV files in Node; `check.mjs` decodes those files with FFmpeg and measures them against the original sfxr formulas.

## Intent and scope

- Tool: `jsfxr` 1.4.1 (npm). Checking only: FFmpeg/ffprobe (decode, format, loudness, resample), `sharp` 0.35.5 (contact sheet).
- Claim: interface sounds stored as parameters in scene data render in Node to repeatable WAV files with the pitch, length, waveform, envelope and peak level the parameters ask for.
- Where the expected numbers come from: the parameter meanings of DrPetter's original sfxr (http://www.drpetter.se/project_sfxr.html, unreachable from this machine), written out again in `expect.mjs`. After the run they were compared with the C++ source in the grimfang4/sfxr mirror (https://github.com/grimfang4/sfxr) and match: period, envelope lengths, punch, pitch step. jsfxr's own `convert` table is not used. With 44,100 Hz output and 8x supersampling:
  - pitch = 8 * 44100 * (p_base_freq^2 + 0.001) / 100 Hz; the period is cut to a whole number of supersamples, so the played pitch is 352800 / floor(100 / (p^2 + 0.001))
  - each envelope stage = p^2 * 100000 samples; the whole sound = attack + sustain + decay
  - pitch step: time = (1 - p_arp_speed)^2 * 20000 + 32 samples, ratio = 1 / (1 - 0.9 * p_arp_mod^2)
  - peak = 2 * A * (e^sound_vol - 1) * (1 + 2 * punch), with A = 0.5 for square and 1 for the others. The factor 2 is the flanger adding the signal to itself at offset 0. The e^v - 1 gain is jsfxr's, read from its source, not from the original.
  - noise holds 32 random steps per period, so its spectrum has its first null at 32 * pitch.
- Not covered: how the sounds sound (nobody listened), true peak, filter, flanger, vibrato and repeat accuracy, the browser route (`play`, `toAudio`, `toWebAudio`), macOS, other versions, a real mix under a voice.
- Licence: Unlicense (`UNLICENSE` in the package); its bundled `riffwave.js` declares itself public domain. No runtime dependencies, no assets.
- Side effects: writes only ignored `output/`. Needs `ffmpeg` and `ffprobe` on PATH. No network, no browser.

## Plan, before running

Tolerances are fixed here before the first run.

Main check, per sound, on the FFmpeg-decoded file:

1. `format`: ffprobe says pcm_s16le, 44,100 Hz, mono.
2. `length`: within 3 samples of the formula. Fails on a wrong envelope or rate.
3. `pitch`: zero crossings within 5 cents and an FFT peak within 10 cents of the whole-period formula (not for noise). For the two-note sound, both notes, plus the step time within 5 ms.
4. `shape`: 2nd and 3rd harmonic against the Fourier series, within 1 dB, or below -40 dB where the series has none. For noise: the first spectral null within 5% of 32 * pitch.
5. `peak`: within 0.3 dB of the formula. For noise, no higher than the formula and within 1 dB of it.
6. `envelope`: middle of attack, start and middle of sustain, middle of decay, each within 5% of full level (square with attack and punch only).
7. `clean`: nothing clipped; last sample at most 1 step from zero.

The main check must reject wrong input: a pitch parameter off by 0.003, a sustain off by 0.01, a triangle in place of a saw, and a file rendered at 48,000 Hz.

Repeatability and randomness:

8. The seven files are byte-identical from two separate processes (seeded).
9. Unseeded noise differs run to run; unseeded square does not. Seeded noise repeats, another seed differs, and `Math.random` is the original function again afterwards, also when the render throws.

Traps (predictions from reading the source; each records what happens):

10. 8-bit and 16-bit give the same length and pitch. 22,050 and 11,025 Hz keep pitch and length.
11. 48,000 Hz and 32,000 Hz are accepted but wrong. Rendering at 44,100 and resampling with FFmpeg to 48,000 keeps pitch and length.
12. Peak level: default `new Params()` volume clips a sine; peak-normalising by measured peak lands within 0.1 dB of a target.
13. Zero sustain or decay, a frequency limit above the start frequency, a closed low-pass filter, a missing parameter, a bad waveform name, reusing one `SoundEffect`, a base58 string, DC offset from a narrow pulse.
14. `sfxr-to-wav`: stdin JSON gives the library's bytes; base58 loses volume, bit depth and rate; what a wrong file name or a truncated string does.
15. Loudness spread across the sounds and across 40 seeded rolls of each preset.

Stop conditions: jsfxr fails to load, or FFmpeg is missing. A failed check stays as KNOWN FAIL.

Inspect: `output/contact.png`, waveform and spectrogram per sound.

## Observation, after running

2026-12-28, host `vm`, Linux x86_64, Node.js 22.24.0, FFmpeg 6.1.1, jsfxr 1.4.1 (read from the installed package). `./run.sh --record`, then `./run.sh` from a cleaned `output/`: OK in about 20 seconds.

Result: **partial**. One predeclared check fails and is kept as KNOWN FAIL.

| sound | length, samples (formula) | pitch, Hz (formula) | H2, H3 dB (series) | peak dBFS (formula) |
| --- | --- | --- | --- | --- |
| tick, square | 3252 (3250) | 1737.78 (1737.93) | -42.3, -9.7 (none, -9.5) | -10.92 (-10.93) |
| confirm, square, two notes | 21251 (21250) | 436.10 then 644.98 (436.09, 644.97), step at 137.6 ms (137.9) | -54.2, -9.6 (none, -9.5) | -10.90 (-10.93) |
| soft, triangle | 28251 (28250) | 568.12 (568.12) | -102.8, -19.1 (none, -19.1) | -5.02 (-4.91) |
| buzz, saw | 20002 (20000) | 321.31 (321.31) | -5.9, -9.5 (-6.0, -9.5) | -4.98 (-4.91) |
| ping, sine | 29002 (29000) | 3563.63 (3563.64) | -120.1, -117.8 (none) | -5.00 (-4.91) |
| hiss, noise | 58001 (58000) | spectral null 4651 (4629) | | **-4.80 (-4.91), fails** |
| swell, square | 29002 (29000) | 718.54 (718.53) | -49.9, -9.6 (none, -9.5) | -4.90 (-4.91) |

- `swell` envelope against full level: 0.501, 1.993, 1.500, 0.500 (formula 0.5, 1.993, 1.5, 0.5).
- Known fail, `hiss.peak`: I declared that noise would not go above the formula. It does: 0.11 dB here, 0.06 to 0.30 dB over 40 seeds. The likely cause is the high-pass filter jsfxr always runs, which my formula ignores; that was not isolated.
- Whole-period rounding makes high notes sharp: `ping` is 15.67 cents above the unrounded formula, `soft` 0.33.
- Wrong input: all five were rejected. Pitch off by 0.003 failed pitch and shape; sustain off by 0.01 failed length; a triangle for a saw failed shape; noise pitch off by 0.02 failed shape; the 48,000 Hz file failed format, pitch, shape, peak and clean.
- Repeats: seven files byte-identical across two processes; unseeded noise differs, unseeded square does not; seeding fixes noise; `Math.random` is restored, also after a throw.
- Rates: 16-bit, 8-bit, 22,050 and 11,025 Hz keep pitch and length. 48,000 Hz puts every sample at full scale and is 1.0884 times too high. 32,000 Hz plays at 0.7256 of the pitch and 1.3782 of the length. FFmpeg resampling to 48,000 keeps both. Cause, from the source: `floor(44100 / sample_rate)` samples are averaged, which is 0 for 48,000 and 1 for 32,000.
- Level: a sine at the `new Params()` volume of 0.5 would peak at 1.284 and clips 3354 samples; the call only reports it in `wave.clipping`. Peaks across the seven sounds spread 6.1 dB and loudest-400-ms loudness 12.4 LU. With all peaks set to -12 dBFS the loudness still spreads 7.4 LU. FFmpeg reports -70 LUFS integrated for the 74 ms `tick`, its floor, so it can't be loudness-normalised that way.
- Silent failures: zero sustain or decay divides 0 by 0, and the 8-bit file gets one full-scale sample (at the start or the end; harmless in 16-bit). The `tone` preset has zero decay, so all 40 rolls ended that way. A frequency limit above the start gives an empty file. A slide that reaches its limit stopped after 3758 of 32000 samples at 40% of peak. A closed low-pass filter or a missing volume gives silence. A plain object without `p_env_decay` never returned (3 s and 200 MB limit). A second render from one `SoundEffect` starts where the first ended (610 Hz, then 1197 Hz). A 10% pulse has a DC offset of 0.426 of its peak over the first 100 ms; `p_hpf_freq` 0.1 brings it to 0.013.
- base58 strings hold no volume, rate or bit depth: rendered directly they come out 8-bit and clip a sine. `toBuffer` returns a plain array of bytes with no WAV header, two entries per 16-bit sample.
- `sfxr-to-wav`: JSON on stdin gives the library's exact bytes; missing format fields mean 8-bit at volume 0.25. base58 gives 8-bit. An output name without `.wav` is read as a sound definition and crashes. Noise can't be seeded. It reads `/dev/stdin`, so Node's `spawnSync(..., { input })` failed with ENXIO on Linux; a file on stdin worked.
- Presets at `generate()`'s volume of 0.25, 40 seeded rolls each: clipped 18 of 40 `pickupCoin`, 26 `explosion`, 28 `synth`, 19 `random`, 5 `click`, 1 `hitHurt`, none of the other five.

Changed after the first run: the CLI probe now passes a file on stdin (the first try failed with ENXIO, now recorded as a finding); the reused-`SoundEffect` probe uses a gentler slide, because the first slide went above the audible range; added the wrong-noise input, the 40-seed noise peak range and the last-byte count for presets. No tolerance or main check changed.

Looked at, not listened to: `output/contact.png` shows seven waveforms and spectrograms. Decays end on the centre line; `confirm` steps up once; `soft` has only sparse odd harmonics where `buzz` has a dense stack; `ping` is one line; `hiss` is broadband with two dark bands; `swell` rises, jumps at the punch and falls. The 48,000 Hz trap is a solid full-height block and the zero-decay trap ends in a spike to the bottom. Nobody listened to any of these sounds.
