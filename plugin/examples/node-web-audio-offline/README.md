# Tone rendered offline in Node with the Web Audio API

## Intent and scope

- **Claim:** an offline Web Audio graph renders in Node, with no browser or sound card, to the right pitch and level, and the same samples each time.
- **Not covered:** live playback, effects, AudioWorklet, the Tone.js polyfill route, and sound quality.
- **Sources and licences:** [node-web-audio-api](https://github.com/ircam-ismm/node-web-audio-api), BSD-3-Clause. Checked 2026-12-26.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04, kernel 6.18), Node 22.24.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- One channel, 48,000 samples at 48 kHz, 440 Hz sine, gain up to 0.5 over 0.05 s, held to 0.8 s, down to 0 at 1 s.
- Checks: sample count; pitch within 2 Hz; sustain level equal to a half-scale sine within 0.002; attack, release and tail quieter than the sustain; two separate processes give identical samples; `ffprobe` reads the WAV as 16-bit mono, 48 kHz, 1 s.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `node-web-audio-offline: OK`.

## Observation, after running

Blocked, 2026-12-26, on `vm`. node-web-audio-api 2.3.0 failed to load: `libpipewire-0.3.so.0: cannot open shared object file`. The README says the Linux build needs that system library. It was not installed, because evidence runs do not install system packages without approval.

To finish: run `./run.sh --record` and `./run.sh` on a Mac, where the README lists a prebuilt binary, or on Linux with `libpipewire-0.3` installed. There is no `expected/` until then.
