---
name: isobar
description: Generate a MIDI file in Python from isobar patterns (scale degrees, chords, Euclidean rhythms, seeded random notes) without real-time waiting. Load when a MIDI bed should be generated, not typed; the tempo must be added by hand.
---

# isobar

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Patterns in, MIDI file out. For known notes use `mido` or `pretty-midi`; for notation use `music21`.
- Evidence is partial: isobar 0.2.1, Linux x86_64, 45 notes on three channels. The missing tempo is the failed check.
- Untested: any sound (nobody listened; rendering with `fluidsynth` was not run), live MIDI, macOS.
- Rules: `SOUND-BPM-FRAME-GRID`, `SOUND-BEAT-ALIGN`, `SOUND-SYNTH-DETERMINISM`.

## Silent failures
- **No tempo in the file.** It plays at 120 BPM: a 192-frame piece at 90 BPM ran 144 frames. Insert the tempo as below.
- **Program and control changes are dropped.** Add programs with mido.
- **`amplitude` is velocity 1 to 127.** 0.8 writes no notes.
- **`degree` needs an `octave`.** Degree 0 in C is MIDI note 0; `octave: 5` gives 60 (C4 here).
- **Channels are zero-based.** Drums are 9.
- **Seed each pattern:** `iso.PWhite(60, 73).seed(7)`. `random.seed()` and `iso.random_seed()` do nothing to it.
- **`PWhite` with whole numbers** never returns the maximum and gives `length` + 1 values.
- **The shortest pattern ends the track.** Two velocities for three notes give two notes.
- **Repeated pitches at gate 1** can be cut: the note-off lands one tick after the next note-on (499 of 700 septuplets, 163 of 3000 triplets). Gate 0.95 gave none.
- **Endless patterns never return.** `PSequence` repeats forever unless given a count, so pass `count` or repeats, and `stop_when_done=True`.

## Capability map
- Tested: `Timeline`, `MidiFileOutputDevice`, `PSequence`, `PConcatenate`, `PEuclidean`, `PWhite`, `Key`, tuples as chords, `gate`, `count`.
- Documented, untested: Markov chains, L-systems, other random patterns, note effects, LFOs, OSC, SuperCollider, Ableton Link, reading MIDI files.

## Install and doctor
In a project venv, without the two dependencies that file output does not need (a plain install failed on Python 3.13, Linux: python-rtmidi has no wheel):
```sh
python -m pip install --no-deps isobar==0.2.1 mido==1.3.3 numpy==2.5.5 packaging==26.4 python-osc==2.3.0
python -c "import isobar"
```
`vcr doctor` does not check it.

## Smoke test
```sh
examples/isobar-pattern-midi/run.sh
# expect: KNOWN FAIL: file_states_the_tempo (isobar writes no tempo event, so the plain file plays at 120 BPM)
# expect: OK isobar-pattern-midi
```

## Recipe
```python
import isobar as iso, mido
device = iso.MidiFileOutputDevice("bed.mid")
timeline = iso.Timeline(iso.MAX_CLOCK_RATE, output_device=device)  # render speed, not the tempo
timeline.schedule({"degree": iso.PSequence([(0, 2, 4), (5, 7, 9)], 1), "key": iso.Key("A", "minor"),
                   "octave": 4, "duration": 4, "gate": 0.9, "amplitude": 50, "channel": 1})
timeline.schedule({"note": iso.PEuclidean(5, 8) * 36, "duration": 1 / 2, "gate": 0.25,
                   "amplitude": 90, "channel": 9}, count=16)
timeline.run(stop_when_done=True)
device.miditrack.insert(0, mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(90), time=0))
device.write()
```
- All parts share one track. For separate tracks use one device per part and merge with mido, as `compose.py` in the example does.
- Trailing rests count towards the length.

## Troubleshooting
- `No module named 'rtmidi'` or `Could not find MIDI device`: `Timeline` got no `output_device` and tried a real port.
- `no attribute 'pitch_bend'`: the file device has no pitch bend.

## Official docs
- [Repository](https://github.com/ideoforms/isobar)
- [Documentation](https://ideoforms.github.io/isobar/)
