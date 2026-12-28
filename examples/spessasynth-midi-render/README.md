# spessasynth_core offline MIDI render

## Intent and scope

- Tool: `spessasynth-core`, npm `spessasynth_core` 4.4.16 (Apache-2.0).
- Claim: inside Node, with no native install, a Standard MIDI File renders to a 48 kHz stereo 16-bit WAV in which every note starts at the time and sounds at the pitch the file asks for, and the same input gives the same bytes on every run, in one process and across processes.
- Not covered: sound quality (nobody listened), real sound banks, SF3 and DLS banks, drums, GS/XG effects other than the default reverb and chorus sends, tracker and RMIDI files, loops, more voices than the default cap, real-time or browser playback (`spessasynth_lib`), any OS other than the one recorded, comparison with another synthesiser.
- Inputs: all made here. `score.ts` writes the MIDI bytes and `bank.ts` writes the SF2 bytes by hand, without the tool, so neither a MIDI-writing nor a bank-writing bug in it can cancel out. No sound bank is downloaded; the waveforms are sums of sines, original to this repository.
- Dependencies: npm only, inside this directory. `sharp` draws the contact sheet. Network: npm install only.

## Plan, before running

Score: format 1, 480 ticks per beat, 120 BPM changing to 80 BPM at tick 2100, first note at tick 480 (so the file starts with 0.5 s of silence). Expected time of a tick is computed from the tempo map: `ticks x 500000 / 480 us` up to 2100, then `x 750000 / 480 us`. Expected frequency is `440 x 2^((key - 69) / 12)`.

Bank: 44 000 Hz, one-cycle-per-100-samples waveforms with root key 69 (so 440 Hz by construction), looped, 0.2 s release. Program 0 has harmonics 1 and 2; program 1 has harmonics 1 and 3. The bank rate differs from the render rate on purpose.

Measurements use our own WAV reader and analysis (`analyse.ts`). Render: 128-sample blocks, `skipToFirstNoteOn` off, `normalizeAudio` off, 2.5 s after the last note-off. "Dry" is `effectsEnabled: false`; "wet" is the default.

Checks, each with what would make it fail:

1. Format: PCM, 2 channels, 16-bit, 48 000 Hz, exact frame count; peak between 1% and 99% of full scale.
2. Onsets (dry and wet): 13 notes, first sample above 20% of that note's own peak within 5 ms of the tempo-map time. Fails if the tempo change is ignored or the leading silence is dropped.
3. Pitch (dry and wet): spectral peak within 3 cents of equal temperament. Fails on a resampling or root-key error (treating the 44 kHz bank as 48 kHz would be 151 cents).
4. Tempo control: the same onsets against a map without the tempo change must be outside 5 ms for every note after tick 2100.
5. Wrong input: a second MIDI with one key a semitone up and one note 20 ticks late must fail check 3 for exactly that key and check 2 for exactly that note.
6. Velocity: 40, 80 and 120 on one key get louder in that order, and each step matches the SoundFont 2 concave curve `40 log10(v2/v1)` dB within 0.5 dB.
7. Pan: CC10 0 and 127 leave the opposite channel at least 60 dB down (dry); a centred note is equal in both channels within 0.1 dB.
8. Note-off (dry): the level holds within 1 dB until note-off and is at least 60 dB down 0.2 s after it.
9. Pitch bend: with a full upward bend (+8191/8192 of the default 2 semitones) in the middle of a note, the first part is 440 Hz and the second 493.86 Hz, both within 3 cents.
10. Program change: program 1 has harmonic 3 and not 2, program 0 the reverse, by at least 40 dB.
11. Repeatability: two renders in one process and one in each of two fresh processes have the same SHA-256, dry and wet.
12. The same, at 44 100 Hz: checks 2 and 3 hold there too.

Trap from the card (chorus and reverb modulation): check 11. Reading the shipped source first, no `Math.random` reaches the synth, but one pseudo-random generator is shared by the whole module and is used for random pan (GS part pan 0). Prediction: with random pan, two renders in one process differ while the first render of each fresh process is the same. This is recorded as an observation.

Silent-failure probes, recorded as facts and not pass conditions: defaults left on (`skipToFirstNoteOn`), no bank, a program the bank does not have, not awaiting `ready`, stopping at the MIDI's own duration, `writeWAV` with its default normalising and without it on an overloaded mix, block sizes above 128, and passing a pooled Node `Buffer`'s `.buffer`.

Stop conditions: no WAV, or non-repeatable output with the default effects, is `partial` or `fail`; no tolerance is widened to pass.

## Observation, after running

2026-12-28, host `vm`, Linux x86_64, Node 22.24.0, `spessasynth_core` 4.4.16 with `stb-vorbis` 0.0.8. `./run.sh --record`, then `./run.sh` from a clean `output/`: `OK: spessasynth-midi-render`, about 40 s on a shared machine. **Result: pass, all 12 checks.**

- Onsets: 0.5 to 4.3 ms late across dry, wet and 44.1 kHz, never early. The sequencer plays an event at the first 128-sample block (2.67 ms) after its time, and the bank's attack takes the rest. The 5 ms tolerance is therefore close: a slower attack would not fit it. With 4096-sample blocks notes came up to 97 ms late.
- Pitch: within 0.7 cents. The full bend measured 493.31 Hz against 493.88, 2.0 cents flat.
- Velocity steps: 12.11 and 7.10 dB against 12.04 and 7.04. Hard pan left digital silence in the other channel. After note-off the level fell 480 dB/s against 500 asked for by the bank.
- Wrong input: the raised key read 100 cents sharp and the late note 34.6 ms late; nothing else failed, dry or wet.
- Repeatability: four renders each, dry and wet, one SHA-256 per setting. Random pan behaved as predicted: a second render in the same process differed, two fresh processes agreed.

Accepted without an error or a warning:

- `skipToFirstNoteOn` defaults to true: the 0.5 s of leading silence vanished and every note moved early.
- No bank: a WAV of digital silence.
- A program the bank lacks: played as the bank's first preset. It is logged only at info level, which is off by default.
- `writeWAV` normalises by default: a quiet note (peak 0.0094) and a loud one (0.1274) both came out at full scale. With normalising off, eight notes at velocity 127 reached 1.065 and were clipped, 23 samples per channel at full scale.
- The MIDI's `duration` is the last note-off. Stopping there cut the last note at full level (0.4 dB below its average); with default effects sound stayed above -60 dBFS for 0.79 s more and was non-zero for 2.02 s.
- Not awaiting `ready` made no difference with an uncompressed SF2. The types say it matters for compressed banks, which were not tested.
- Not silent: the package README passes `file.buffer`. For a small file from `readFileSync` that is Node's shared 8 KB pool, and the MIDI parser threw.

Checks changed after the first run, both because the measurement was wrong and not the render:

- Check 2 first failed for the quiet note `v40` in the wet render: the previous note's reverb already exceeded 20% of its peak. The detector now also has to rise 1.5 times above what was sounding just before, and a note more than 10 ms early gives no onset and fails. The wrong-input control (check 5) was extended to the wet render to show the new detector still catches a late note.
- Check 8 first looked 0.2 s after every note-off, but the score leaves 0.125 to 0.19 s between notes, so it measured the next note. It now compares the release slope of every channel 0 note with the bank's (SoundFont release time is the time to fall 100 dB) within 10%, and keeps the 0.2 s test for the last note.
- The pitch scan's coarse pass was briefly set to 4 Hz steps to save time, which picked the octave for one note; it is back to 2 Hz.

The contact sheet (`output/sheet.png`) was opened: waveform blocks and spectrogram lines start on the expected onsets, the lowest line sits on the expected fundamental for all 13 notes including the bend, `left` and `right` each fill one channel, `program-1` shows its third harmonic, and the wet render adds a tail. **Nobody listened to the audio.**

Licences, from the installed files: `spessasynth_core` and `stb-vorbis` Apache-2.0, `fflate` MIT; the bundled JavaScript carries BSD-3-Clause notices for parts taken from OpenMPT. `spessasynth_core` depends on `stb-vorbis` at `latest`, so only a lockfile fixes that version.

This does not establish sound quality, behaviour with a real General MIDI bank, or anything on macOS.
