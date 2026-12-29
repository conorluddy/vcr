# Tone rendered offline in Node with the Web Audio API

## Intent and scope

- **Claim:** an offline Web Audio graph renders in Node, with no browser or sound card, to the right pitch and level, and the same samples each time.
- **Not covered:** live playback, effects, AudioWorklet, the Tone.js polyfill route, and sound quality.
- **Sources and licences:** [node-web-audio-api](https://github.com/ircam-ismm/node-web-audio-api), BSD-3-Clause. Checked 2026-12-26.
- **Environment:** planned on a Linux x86_64 cloud VM (Ubuntu 24.04, Node 22.24.0), where it was blocked; run on macOS 26.6 arm64, Node 22.19.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- One channel, 48,000 samples at 48 kHz, 440 Hz sine, gain up to 0.5 over 0.05 s, held to 0.8 s, down to 0 at 1 s.
- Checks: sample count; pitch within 2 Hz; sustain level equal to a half-scale sine within 0.002; attack, release and tail quieter than the sustain; two separate processes give identical samples; `ffprobe` reads the WAV as 16-bit mono, 48 kHz, 1 s.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `node-web-audio-offline: OK`.

## Observation, after running

**Pass, 2026-12-29**, on `MAC-218F58.station`: macOS 26.6, arm64, Node 22.19.0, node-web-audio-api 2.3.0 (prebuilt `darwin-arm64` binary), ffprobe 9.0.2. `./run.sh --record`, then `./run.sh` twice, the second from a deleted `output/`: all print `node-web-audio-offline: OK`.

- 48,000 samples. Pitch 440 Hz by zero crossings. Sustain 0.353553 RMS against 0.353553 for a half-scale sine. Attack 0.173, release 0.184, tail 0.021.
- Two separate processes gave byte-identical samples (same SHA-256 for `a.f32` and `b.f32`).
- The WAV reads as `pcm_s16le`, mono, 48 kHz, 1 s.
- Looked at: a spectrum picture of `a.wav` (`ffmpeg -lavfi showspectrumpic`) shows one line at 440 Hz for the whole second, fading in and out at the ends.

Added after the first run, so not part of the plan above:

- Every sample is compared with the closed-form envelope times sine. The largest difference was 6.2e-7; the limit is one 16-bit step (1/32768).
- `run.sh` first renders 880 Hz and requires the checks to fail on it. They do: the pitch check and the formula check both reject it.

Probed once by hand, not in `run.sh`:

- Leaving out `oscillator.start()` renders one second of exact silence with no error.
- A sample rate of 44100.5 is accepted. Below 3,000 or above 768,000 it throws `NotSupportedError`, as do zero length and zero channels.
- Lengths that are not a multiple of 128 (48,001 and 100) come back at the requested length.
- `getChannelData` matched `copyFromChannel` on all 48,000 samples, and writes through it were read back. The README's warning was not reproduced here, but each call returns a new array object, so never compare them by identity.
- The process exits on its own after an offline render; the `process.exit(0)` in `render.mjs` was not needed on this machine.

**Does not establish:** anything on Linux (blocked on 2026-12-26: the binary needs `libpipewire-0.3`) or Windows, live playback, effects, AudioWorklet, the polyfill route, or that samples match across machines or versions.
