# isobar patterns to a MIDI file, checked against hand-written notes

## Intent and scope

- Tool: `isobar` 0.2.1 (PyPI, sdist only, 2025-08-08), Python 3.12+ on Linux x86_64.
- Claim: isobar turns a few pattern expressions into a MIDI file offline, without waiting in real time, with the notes, times and tempo the patterns say, and the same file again for the same seed.
- Excluded: sound (no synthesiser ran and nobody listened), real MIDI ports, OSC, Ableton Link, control changes, note effects, live coding, macOS and Windows.
- Input: none; everything is in `spec.py` and `compose.py`.
- Install: `run.sh` builds `output/venv` from `requirements.txt` with `--no-deps`. That leaves out two declared dependencies, `python-rtmidi` and `LinkPython-extern`, which file output does not need (see Observation).
- Licences, read from the installed files on 2026-12-29: isobar MIT, mido MIT, numpy BSD-3-Clause, python-osc Unlicense, packaging Apache-2.0 or BSD-2-Clause, Pillow MIT-CMU. Left out: python-rtmidi MIT; LinkPython-extern says Unlicense but its binary contains Ableton Link and its licence file says to mind that library's own licence, which the wheel does not ship.

## Plan, before running

The isobar source was read and a scratch probe was run before this plan, so the traps below were known. The composition, the hand-written list and the main checks were written before this fixture first ran.

The piece: 90 BPM, 12 beats, three tracks. At 24 fps that is 8 s, 192 frames.
- Lead, channel 0: A minor degrees; a bar of eighths with one rest, a bar of eighth triplets, a bar of two half notes; gate 0.5; a four-value velocity cycle.
- Pads, channel 1: three four-beat triads, gate 0.9.
- Kick, channel 9: E(5,8) in eighths, three cycles, gate 0.25.

The judge is `midi_bytes.py`, a byte-level reader written here that uses neither isobar nor mido. `spec.py` holds the notes typed by hand as MIDI numbers and ticks.

Checks, and what would make each fail:
1. `notes_match_hand_list`: every (on, off, pitch, velocity, channel) equals the list. A wrong scale, octave, duration, gate, chord or channel fails it.
2. `mido_agrees_with_byte_reader`: a bug in our reader fails it.
3. `no_hanging_or_stray_notes`: a missing note-off fails it.
4. `length_is_192_frames_at_90_bpm`: end of track is tick 5760. A dropped rest or tail fails it.
5. `file_states_the_tempo`: the file isobar writes has a set-tempo event of 90 BPM. **Expected to fail** from the source.
6. `tempo_added_by_hand_gives_8_s`: with one mido event inserted before `write()`, byte reader and mido both give 8 s within 1 ms.
7. `separate_tracks_merge`: one device per part, merged with mido into a type-1 file, gives the same notes on three named tracks that all end at tick 5760.
8. `euclid_published`: E(3,8) and E(5,8) equal the strings in Toussaint (2005). `euclid_maximally_even`: for all 1 <= k <= n <= 16 the pattern is a rotation of onsets at floor(i*n/k), a formula that does not use Bjorklund's method.
9. `offline`: rendering the 8 s piece takes under 4 s.
10. `same_seed_same_bytes`, `other_seed_differs`: seeded random pattern in two processes.
11. `long_piece_within_one_tick`: 3000 triplet eighths and 700 septuplets, gate 0.95; every onset within one tick of the exact fraction and no note-off after the next note-on.
12. `wrong_input_is_caught`: six deliberately wrong compositions must each fail check 1.

`traps.py` also records inputs that isobar accepts and gets wrong without an error. They are facts in `expected/result.json`, not passes.

Stop: if isobar cannot be imported without system packages, report blocked. Inspection: open `output/piano-roll.png`, drawn from the byte reader's notes with 24 fps frame numbers.

## Observation, after running

Run on 2026-12-29 on host `vm`, Linux x86_64, Python 3.13.18; repeated from a clean `output/` with Python 3.12.3, which gave the same file hashes. Result: **partial**. 13 of 14 checks pass; `file_states_the_tempo` fails as expected. No check was changed after the first run; one trap fact (control changes) was added, and the piano roll now draws the lead over the pads, which had hidden some of its notes. Values are in `expected/result.json`.

**The main result.** All 45 notes match the hand list exactly, in one mixed track (channels keep the parts apart) and in the merged three-track file. The end is tick 5760, 192 frames at 90 BPM. A full run takes about 20 s, nearly all of it in the trap and long-piece tests; the 8 s piece itself renders in well under a second.

**Known fail: the tempo.** `MidiFileOutputDevice` writes no tempo event. The plain file plays at the MIDI default of 120 BPM: 144 frames, not 192. Inserting one mido `set_tempo` message before `write()` fixes it. The `tempo` given to `Timeline` is only the speed of the render clock.

**Wrong inputs.** Notes from the hand list missing after each deliberate change: major scale 7, pads an octave up 9, gate 0.6 21, E(3,8) kick 6, kick on channel 10 15, velocity 51 9.

**Accepted without an error, but wrong:**
- Amplitude 0.8 writes no notes at all: velocity is cut to a whole number, 0.
- `degree` 0 in C with no `octave` is MIDI note 0. `octave: 5` gives 60, which isobar itself calls C4.
- Program and control changes are dropped. Pitch bend, velocity over 127 and channel 16 do raise an error.
- Three notes with two velocities give two notes: the shortest pattern ends the track.
- `PWhite(0, 4, length=2000)` gives 2001 values and never a 4.
- `random.seed()` and `isobar.random_seed()` do not affect `PWhite`; only `.seed(n)` on the pattern does.
- Onsets are never more than one tick (1/480 beat) off, and do not drift. But at gate 1 a repeated pitch can get its note-off one tick after the next note-on, which on most synthesisers stops the new note: 499 of 700 septuplets, and 163 of 3000 triplets. Triplets are exact up to note 2513; 300 triplets show none. Gate 0.95 gave none in either case.
- An endless pattern never returns, and neither does a finite one unless `stop_when_done=True`. Calling `timeline.stop()` then adds 2048 note-offs to the file.

**Install.** On Python 3.13 a plain `pip install isobar==0.2.1` failed here: python-rtmidi 1.5.8 has wheels only up to 3.12 and its source build stopped at `Dependency "alsa" not found`. On Python 3.12 it installed (tried once outside this fixture); its rtmidi wheel loads the system `libasound.so.2` and bundles libjack. `import isobar` loads neither rtmidi nor any MIDI port, and works without both omitted packages. `Timeline()` with no output device tries to open the system's default MIDI port: `ModuleNotFoundError` with this install, `DeviceNotFoundException` in the full install on this machine, which has no MIDI port. isobar also installs a top-level `tests` package into site-packages.

**Euclidean source.** Only E(3,8) and E(5,8) were compared with published strings, as quoted by a web search from the 2005 paper; the host with the paper was not reachable. The other pairs rest on the evenness formula, which ignores rotation, so the starting point of other patterns may differ from the paper's.

**Inspection.** `output/piano-roll.png`: 192 frames with one line per beat; the lead rises to A5 with a gap at the rest, then four identical triplet groups, then two long notes; three triads start on the bar lines and stop just short of the next; the kick shows x.xx.xx. three times. Nobody listened to anything, no synthesiser was available here, and musical quality is not claimed.
