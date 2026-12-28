---
name: spessasynth-core
description: Render a MIDI file to a WAV inside Node with spessasynth_core and a SoundFont, with no native install. Load once it is chosen; four defaults silently move notes, change level or swap instruments.
---

# spessasynth_core

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- MIDI plus an SF2 bank in, sample buffers or a WAV out, in Node.
- Neighbours: `fluidsynth` for a native CLI render, `mido` or `pretty-midi` to write the MIDI, `ffmpeg` for loudness and muxing.
- Evidence: 4.4.16 on Linux x86_64, one 13-note file, one synthetic SF2 bank. Nobody listened. Untested: macOS, real General MIDI banks, SF3, DLS, drums, more notes than the voice cap.

## Capability map
[Documentation](https://spessasus.github.io/spessasynth_core)
- Tested: `BasicMIDI`, `SoundBankLoader` (SF2), `SpessaSynthProcessor`, `SpessaSynthSequencer`, `AudioFiles.writeWAV`.
- Documented, untested: MIDI, SF2 and DLS writing, `MIDIBuilder`, RMIDI, tracker modules, GS and XG effects, browser use through `spessasynth_lib`.

## Install and doctor
```sh
pnpm add spessasynth_core@4.4.16
node -e "require.resolve('spessasynth_core')"
```
Project-local; `vcr doctor` does not probe it. It asks for `stb-vorbis` at `latest`, so commit a lockfile. Apache-2.0, with BSD-3-Clause parts. A bank has its own licence: SOUND-LICENSE-RECORD.

## Smoke test
```sh
cd examples/spessasynth-midi-render && ./run.sh
# expect: OK: spessasynth-midi-render
```

## Recipe
```ts
const exact = (b: Uint8Array) => new Uint8Array(b).buffer; // copies; see Troubleshooting
const song = BasicMIDI.fromArrayBuffer(exact(midiBytes));
const synth = new SpessaSynthProcessor(48_000, { eventsEnabled: false });
synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(exact(bankBytes)), "main");
await synth.ready;
const seq = new SpessaSynthSequencer(synth);
seq.skipToFirstNoteOn = false; // before loading
seq.loadNewSongList([song]);
seq.play();
const total = Math.ceil(48_000 * (song.duration + 2.5));
const left = new Float32Array(total), right = new Float32Array(total);
for (let at = 0; at < total; at += 128) {
  seq.processTick();
  synth.process(left, right, at, Math.min(128, total - at));
}
const wav = AudioFiles.writeWAV([left, right], 48_000, { format: "s16le", normalizeAudio: false });
```
Notes began 0.5 to 4.3 ms late and within 0.7 cents. Keep 128-sample blocks: at 4096, notes came up to 97 ms late.

## Silent failures
None of these throws or warns.
- `skipToFirstNoteOn` is on by default and drops leading silence, so every note plays early against picture (0.5 s in the fixture).
- `writeWAV` normalises by default: a quiet and a loud note both came out at full scale. With it off, a mix above 1.0 clips (eight loud notes reached 1.065). Check the float peak first (SOUND-CLIP).
- A program missing from the bank plays the bank's first preset. Compare the MIDI's programs with `soundBank.presets`.
- No bank added gives a silent WAV.
- `song.duration` ends at the last note-off. Default reverb stayed above -60 dBFS for 0.79 s more, so render a tail (SOUND-TAIL-INTACT).

## Determinism
Repeat renders were byte-identical in one process and across processes, with default reverb and chorus or `effectsEnabled: false` (SOUND-SYNTH-DETERMINISM). Exception: GS random pan uses one generator for the whole module, so a second render in the same process differs. Use a fresh process per render.

## Troubleshooting
- `Invalid MIDI Header!`: a small file's `Buffer.buffer` is Node's shared pool. Copy the bytes.
- `audioToWav` is deprecated and marked for removal in 4.5.0; use `AudioFiles.writeWAV`.

## Official docs
- https://spessasus.github.io/spessasynth_core
- https://github.com/spessasus/spessasynth_core
