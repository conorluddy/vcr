---
name: node-web-audio-api
description: Render a Web Audio graph to samples inside Node with OfflineAudioContext, no browser or sound card, then write a WAV. VCR evidence passed for node-web-audio-api 2.3.0 on an oscillator and gain envelope, macOS arm64.
---

# node-web-audio-api

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Synthesised tones and effects made in the Node script that assembles the video. For sound inside a browser scene use web-audio or tone-js; for work on files use sox or ffmpeg.
- **Accepted without an error, and wrong:**
  - A source without `start()` renders exact silence.
  - A sample rate of 44100.5 is accepted. Only rates below 3,000 or above 768,000 throw.
  - `getChannelData()` returns a new array object on each call, so never compare by identity. It matched `copyFromChannel` on all 48,000 samples here, but the README calls it unreliable: read with `copyFromChannel`.
- Evidence: a one-second 440 Hz tone with gain ramps at 48 kHz. Every sample was within 6.2e-7 of envelope times sine, sustain RMS was 0.353553 for a half-scale sine, and two separate processes gave byte-identical samples.
- Not validated: Linux (2.3.0 needs the system library `libpipewire-0.3`; a run there was blocked), Windows, live playback, effect nodes, AudioWorklet, the polyfill and Tone.js route, equal samples across machines or versions.

## Capability map
Reference: the [README](https://github.com/ircam-ismm/node-web-audio-api#readme); the API follows the [Web Audio specification](https://webaudio.github.io/web-audio-api/).
- **Tested:** `OfflineAudioContext`, `OscillatorNode`, `GainNode`, `setValueAtTime`, `linearRampToValueAtTime`, `startRendering`, `AudioBuffer.copyFromChannel`.
- **Probed once by hand:** `createBuffer`, `copyToChannel`, `getChannelData`.
- **Documented, untested:** `AudioContext` (live output), buffer sources and `decodeAudioData`, filters, convolver, delay, compressor, panner, analyser, `AudioWorkletNode`, media streams, `node-web-audio-api/polyfill`.

## Install and doctor
```sh
pnpm add node-web-audio-api@2.3.0   # Node 22 or later
node --input-type=module -e "import('node-web-audio-api')"
```
The package ships prebuilt binaries; nothing compiles. It is a project dependency, so `vcr doctor` does not prove it.

## Smoke test
```sh
examples/node-web-audio-offline/run.sh
# expect: node-web-audio-offline: OK
```
It needs `ffprobe` on PATH. It renders 880 Hz first and requires the checks to reject it.

## Recipe: render, then write a WAV
```js
import { OfflineAudioContext } from "node-web-audio-api";
const rate = 48000;
const context = new OfflineAudioContext(1, rate, rate); // channels, length in samples, rate
const oscillator = context.createOscillator();
const gain = context.createGain();
oscillator.frequency.value = 440;
gain.gain.setValueAtTime(0, 0);
gain.gain.linearRampToValueAtTime(0.5, 0.05);
oscillator.connect(gain).connect(context.destination);
oscillator.start(0); // without this: silence, no error
// Offline renders have no wall clock: schedule in context seconds before startRendering().
const buffer = await context.startRendering();
const samples = new Float32Array(buffer.length);
buffer.copyFromChannel(samples, 0);
```
The library writes no files. `examples/node-web-audio-offline/render.mjs` writes a 16-bit WAV header by hand; or write raw float32 and convert with `ffmpeg -f f32le -ar 48000 -ac 1 -i tone.f32 tone.wav`.

## Troubleshooting
- `libpipewire-0.3.so.0: cannot open shared object file` on Linux: install that system library, or run on macOS.
- All zeros: a source was never started, or nothing is connected to `context.destination`.
- `NotSupportedError: Invalid length` or `Invalid number of channels`: length must be above 0 and channels 1 to 32.

## Official docs
- [Repository and README, 2.3.0](https://github.com/ircam-ismm/node-web-audio-api)
- [npm](https://www.npmjs.com/package/node-web-audio-api/v/2.3.0)
