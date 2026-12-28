# SwiftF0 pitch track fixture

## Claim
From a WAV, `swift-f0` returns pitch and voicing per 16 ms frame that are accurate enough, and placed accurately enough in time, to draw a melody or voice line in time with the picture.

## Truth and inputs
`synth.py` writes two mono 48 kHz 16-bit WAVs from a known pitch curve, with a fixed seed. Nothing is downloaded and no recording is used.

- `voice.wav` (14 s, 107 to 301 Hz): phase-accumulated harmonics shaped by moving formants, with breath noise 35 dB down. Phrases: rise and fall glides, vibrato, steps, a wavering spoken-style contour; between them digital silence, hiss ("s"-like noise) and room noise.
- `melody.wav` (36 s, 190 to 1047 Hz): the same source as a sung line: detached notes, legato steps, portamento, vibrato, and rests. It is longer than 30 s on purpose, because the package works in 30 s windows.

The truth is the curve the audio was built from. `librosa.pyin` runs on the same files as a second, independent tracker: if it did not find the same pitch, the synthesis would be suspect.

## Checks, written before the first run
Frames within 40 ms of an onset, an offset or a pitch step are left out of 1 to 4: the model reads a 128 ms window, so both answers are present there. Their share is reported.

1. `pitch`: on each file at least 95 % of truly voiced frames are called voiced and lie within 50 cents, and the median error is at most 10 cents.
2. `octave`: at most 0.5 % of voiced frames are off by 600 cents or more.
3. `voicing`: at least 95 % of truly voiced frames are called voiced; at most 5 % of unvoiced frames are (silence, hiss and room noise together).
4. `picture`: sampled at 30 fps picture times by interpolating between voiced frames, at least 95 % of voiced picture frames are within 50 cents.
5. `time_offset`: the shift of the time axis that best aligns the track to the truth over glides and vibrato is within 8 ms (half a frame), so timestamps are frame centres; and the same in the last 6 s of `melody.wav`, past the 30 s window join.
6. `vibrato`: 5.5 Hz, +/-50 cent vibrato comes back with at least 80 % of its depth.
7. `range`: steady harmonic tones from 48 to 2080 Hz are voiced and within 50 cents in at least 95 % of frames.
8. `out_of_range`: tones at 30, 40, 2300, 2800 and 3500 Hz are not reported as voiced in more than 5 % of frames.
9. `formats`: the voice file as 16 and 44.1 kHz audio, int16 array and stereo array gives the same voicing on at least 99 % of frames and a median pitch difference of at most 5 cents.
10. `repeat`: the raw pitch and confidence bytes are the same in two calls, two processes, and with 1, 2 and 4 threads.
11. `pyin_agrees`: `pyin` finds the synthesised pitch with a median error of at most 10 cents (a check on the fixture, not on the tool).
12. `controls_fail`: check 1 must fail when 48 kHz samples are declared as 44.1 kHz, and check 5 must fail when the audio is delayed by 40 ms.

Probed and reported without a pass mark: level from -20 to -70 dBFS, noise at 20 to 0 dB SNR, pure sine against harmonic tones, missing fundamental, two notes at once, clips from 1 sample to 100 ms, stereo in opposite phase, unscaled samples, wrong sample rate, channels-first arrays, voicing edge error, latency of a step.

Stop: a check that fails stays as `KNOWN FAIL` and the result is `partial`. Tolerances are not moved.

## Not covered
Real speech or singing, polyphony, reverb, music beds, `segment_notes`, MIDI and CSV export, plots, streaming, other machines. Nobody listened to the audio. No picture is animated: the line is drawn as a still chart.

## Run
`./run.sh` builds `output/venv` from `requirements.txt` (about 30 s), then takes about 25 s. `--record` rewrites `expected/checks.json`. Numbers go to `output/measured.json`, the picture to `output/contact.png`.

## Observation, 2026-12-28, Linux x86_64, host `vm`, Python 3.13.18
swift-f0 0.3.0, onnxruntime 1.32.0, numpy 2.5.5. Result: **partial**; 4 of 12 checks fail. No check or tolerance was changed after the first run; the two pitch ranges quoted under Truth and inputs were corrected to the computed ones.

| Check | Voice line | Melody line | Verdict |
| --- | --- | --- | --- |
| pitch: voiced and within 50 cents; median error | 100 %; 1.9 cents | 89.9 %; 2.5 cents | **fail** (melody) |
| octave: 600 cents or more off | 0 % | 10.1 %, all an octave up | **fail** (melody) |
| voicing: voiced found; false voiced | 100 %; 0 of 202 | 100 %; 0 of 361 | pass |
| picture: 30 fps samples within 50 cents | 100 % | 89.6 % | **fail** (melody) |
| time_offset (0.5 ms search step) | 0 ms | 0 ms, also after 30 s | pass |
| vibrato depth kept | 90 % | 95 to 100 % | pass |
| pyin_agrees: median error | 3.1 cents | 1.6 cents, no octave errors | pass |

- 80 of 875 and 290 of 2250 frames were left out as too near an edge or step.
- range: all 11 harmonic tones from 48 to 2080 Hz pass, within 5.2 cents (median).
- out_of_range **fails**: a 30 Hz harmonic tone is voiced in 82 % of frames at 60 Hz. 40, 2300, 2800 and 3500 Hz harmonic tones are not voiced. A 3500 Hz pure sine is voiced in 76 % of frames, near 1734 Hz.
- formats, repeat pass: pitch and confidence bytes were identical over two calls, two processes and 1, 2 and 4 threads on this machine.
- controls_fail passes: 48 kHz samples declared as 44.1 kHz give 147.5 cents of error and 0 % good frames; audio 40 ms late gives an offset of -40 ms. So the pitch and time checks can fail.

### The octave jump (probe added after the first run)
The melody's steady C5 and D5 came back an octave up with a confidence of about 0.85. `pyin` got them right. The probe holds 37 notes (C3 to C6), five fixed vowels each, and changes the noise floor:

- No noise, or noise 60 dB under the note: no jumps.
- White noise 35 dB under the note: most or all frames jump at C5 and C#5 for every vowel, some to all at D5 and D#5 depending on the vowel, and a few at F4 and A#4.
- C5, vowel "a": jumps with white noise at -50 to -30 dB and pink noise at -50 to -30 dB, not at -60 or -20 dB.
- Vibrato removes it: at -35 dB, +/-5 cents still jumps, +/-10 jumps in 28 % of frames, +/-20 and +/-50 do not. The melody's vibrato and glides through the same notes are clean.
- Setting `fmin`/`fmax` turns a jump outside the band into an unvoiced gap, not a right pitch: with 180 to 1000 Hz the octave errors go to 0 and 89.5 % of frames are good.

The cause inside the model was not investigated. The breath noise in the main files is what exposed it, and it was chosen before the first run.

### Other probes (reported, no pass mark)
- Level: unchanged down to -50 dBFS peak; at -60 dBFS nothing is voiced, without a warning.
- Noise: the voice line keeps 100 % good frames down to 0 dB SNR (white noise).
- Pure sine: unreliable up to about G#4. Of 64 semitones from A1 to C7, 20 are not voiced at all, the highest being G#4, while their neighbours can be fully voiced. Test with harmonic tones.
- Missing fundamental, and missing first three harmonics, at 150 Hz: right pitch.
- Two notes at once (262 and 392 Hz): the lower one is reported as voiced, with no sign that there are two.
- Stereo in opposite phase: mixes to silence, 0 voiced frames, no warning. A channels-first array raises `ValueError`.
- A wrong `sample_rate` is accepted and shifts every pitch. int16-sized values passed as float32 gave the same result here.
- Every frame carries a pitch, voiced or not: 240 of 240 unvoiced frames had one.
- Short clips: 0 samples raises; 1 sample to 50 ms return frames, none voiced; 100 ms gives 4 of 6 voiced.
- Edges (the ramps are 15 ms): voicing starts 8 to 12 ms late and stops 10 to 14 ms early (median), at most 16 ms. Pitch steps cross over 4 to 8 ms after the step (median).
- The base install has no resampler: audio not at 16 kHz raises `ImportError` until `soxr` is installed (checked by hand, not in the fixture).

### Licences read from the installed packages
- swift-f0: MIT, one `LICENSE` for the wheel, which contains `model.onnx`; the file does not name the weights separately. The author's training repository says the training data set is CC BY-NC-SA 4.0, "research use". Whether that reaches the weights is a question for a person, not settled here.
- onnxruntime MIT, numpy BSD-3-Clause (and others), protobuf BSD-3-Clause, flatbuffers Apache-2.0, packaging Apache-2.0 or BSD-2-Clause.
- The `[audio]` extra brings LGPL-2.1 code: `soxr` (LGPL-2.1-or-later) and `libsndfile` inside `soundfile` (BSD-3-Clause wrapper).
- Used only to check: librosa ISC and its dependencies (certifi is MPL-2.0; the rest permissive; SciPy and scikit-learn wheels bundle GCC runtime libraries), Pillow MIT-CMU.

### What the sheet shows
Nine rows of 6 s: the grey true curve with blue tracked dots on it, and two bars for true and tracked voicing that line up. Red dots sit an octave above the grey line for the middle of each C5 and D5, three times over. Two more red dots are single frames on steps in the voice line. Nobody listened to the audio.

### What this does not establish
Behaviour on any real voice, instrument, room or music bed, or on macOS. The synthetic voice has no jitter, creak or real consonants, so 100 % on the voice line is a best case. Revisit when swift-f0 or onnxruntime changes version.
