# Silero VAD speech spans fixture

## Claim
From a narration WAV, `silero-vad` returns the start and end of each stretch of speech, offline and repeatably, accurate enough to place captions or duck music.

## Truth and inputs
The speech is **synthetic**: eight phrases and seven single words, in four voices, from Kokoro (kokoro-onnx 0.6.0, the release models `examples/kokoro-onnx-tts` pins). One real recording is used as a probe without a pass mark: 11 s of J. F. Kennedy's 1961 inaugural address (US government work, public domain), from the openai/whisper test folder at a pinned checksum. All of it is fetched or made in ignored `output/`.

- `speech.py` measures each clean clip with a plain energy method that shares nothing with the model: 10 ms RMS windows every 1 ms, first and last window within 40 dB of the clip's loudest one. A clip with an inner pause of 100 ms or more may not be used as a phrase.
- `build.py` puts the phrases at exact sample positions, 0.4 to 3 s apart, so every true start and end is known. The same narration (speech at -20 dBFS RMS) is written over digital silence, a -60 dBFS room floor, pink noise 20 and 10 dB below the speech, and a synthesised music bed (chords, bass, plucks, hats) 20 and 10 dB below it. 16 kHz mono float.

## Limits, set before the first run
A caption two frames late or early at 24 fps (83 ms) is where `SOUND-SYNC-LAG` starts to call a miss major, and a caption or duck that holds on a little is harmless. So for each true span: start from 100 ms early to 83 ms late; end from 83 ms early to 200 ms late. "Found once" means exactly one detection overlaps the true span and that detection overlaps no other.

## Checks, written before the first run
All with default settings, except where named.
1. `clean`: over silence and over the room floor, all 8 phrases found once, inside the limits, nothing extra.
2. `noise`: the same over pink noise 20 and 10 dB down.
3. `music`: the same over the music bed 20 and 10 dB down.
4. `rejects`: no span at all in 10 s each of silence, white noise, pink noise and the music bed alone, each at -20 dBFS.
5. `pauses`: two phrases 300, 400 and 500 ms apart come back as two spans, for four phrase pairs (below 300 ms counts as inside a phrase in `SOUND-DUCK-PUMP`).
6. `short_words`: 14 single words (7 words, two voices) are all found.
7. `models_agree`: the TorchScript, ONNX and sequence-ONNX models give the same spans, to the sample, on the six conditions.
8. `rate_8k`: the six conditions at 8 kHz pass the same limits as 1 to 3.
9. `repeat`: spans and raw probabilities are identical in a second call, after another file has been processed, and in a second process.
10. `seconds`: `return_seconds=True, time_resolution=3` is within 1 ms of samples / rate.
11. `torch_free`: the packaged ONNX file run with onnxruntime and numpy alone, in a venv without PyTorch, gives the same spans as the package.
12. `controls_fail`: check 1 must fail when the truth is moved 200 ms, and when 24 kHz samples are declared as 16 kHz.

Probed and reported without a pass mark: threshold, silence and padding settings; default rounding of `return_seconds`; pauses from 100 to 250 ms; noise and music as loud as the speech; level from -20 to -80 dBFS peak; clipping; synthetic breaths and a voice-like synth lead; int16 and stereo input; undeclared sample rates; model state across files when the model is called directly; the real recording; size and speed.

**Energy gate.** The plain alternative is an RMS gate on the same 32 ms windows with the same duration rules. It is scored twice: at a fixed -40 dBFS, and at the best threshold found per file by looking at the answer, which no production could do. This is a comparison, not a check.

Stop: a check that fails stays as `KNOWN FAIL` and the result is `partial`. Limits are not moved.

## Run
`./run.sh` needs ffmpeg, Linux x86_64 and network on the first run: it downloads 354 MB of Kokoro models and builds two environments under `output/` (1.4 GB). After that about 45 to 55 s, plus 40 s when the speech has to be read again. `--record` rewrites `expected/checks.json`. Numbers go to `output/measured.json`, the picture to `output/contact.png`.

## Observation, 2026-12-28, Linux x86_64, host `vm`, Python 3.13.18
silero-vad 6.3, torch 2.15.0 (CPU), onnxruntime 1.32.0, numpy 2.5.5. Result: **partial**; 10 of 12 checks pass. Errors are in ms, negative is early, as least / median / most.

| Same narration over | Found once | Start error | End error | Verdict |
| --- | --- | --- | --- | --- |
| digital silence | 8 of 8 | -38 / -30 / 17 | 50 / 69 / 82 | pass |
| -60 dBFS room floor | 8 of 8 | -35 / -17 / 17 | 18 / 59 / 82 | pass |
| pink noise 20 dB down | 8 of 8 | -37 / -17 / 17 | **-113** / 43 / 82 | **fail**, 1 end |
| pink noise 10 dB down | 8 of 8 | -37 / 2 / 26 | **-145** / -27 / 61 | **fail**, 1 end |
| music bed 20 dB down | 8 of 8 | -37 / -10 / 17 | -46 / 59 / 93 | pass |
| music bed 10 dB down | 8 of 8 | -37 / -17 / 26 | -14 / 63 / 93 | pass |

- `noise` **fails**: the last quiet sounds of a phrase are cut off. If the truth counted only sounds within 30 dB of the loudest, not 40, both noise files would pass, so what is lost is the faint tail.
- `rate_8k` **fails**: the same noise ends, and one phrase split in two over the louder music bed. The other three files pass.
- `rejects`: no spans in silence, white noise, pink noise or the music bed. `pauses`: 4 of 4 pairs separate at 300, 400 and 500 ms. `short_words`: 14 of 14 (450 to 640 ms long).
- `models_agree`: TorchScript, ONNX and sequence ONNX spans are the same to the sample; the largest TorchScript to ONNX probability difference is 0.00002. `torch_free` gives those spans too.
- `repeat`: identical probabilities in two calls, after another file, and in a second process.
- `controls_fail` passes: truth moved 200 ms either way puts all 16 edges outside the limits, and 24 kHz samples declared as 16 kHz end 1098 ms late. So check 1 can fail.

### Changes after the first run
No check or limit was changed. The first run gave the same 12 verdicts. Then: the level and clipping probes had been scored against the wrong truth (fixed); Kokoro was found to read slightly differently in each process, because its graph draws random noise, so its seed is now fixed; and the probes on other noise, other music positions, louder edges, held ends and 200 ms words were added.

### Does it depend on the reading?
Three more readings (seeds 2, 3 and 4, run by hand) gave the same 12 verdicts. The music pass is less solid than it looks: over the same bed started at five other places, 10 dB down, one or two phrases were split in 5 of 20 files.

Over the 16 noise and music files of each reading, 64 in all:

| Settings | Files fully inside the limits | Splits | Merges |
| --- | --- | --- | --- |
| default | 31 | 12 | 0 |
| ends held 100 ms longer | 46 | 12 | 0 |
| the same and `min_silence_duration_ms=300` | 53 | 0 | 3 |

The merges are phrases 0.4 s apart. One end was still 143 ms early.

### Settings
- Threshold (room floor): 0.3, 0.5 and 0.7 pass. 0.1 merges two phrases; 0.9 cuts an end by 113 ms.
- `min_silence_duration_ms`: 0 splits phrases, 100 and 300 pass, 500 and 1000 merge phrases 0.4 to 0.8 s apart and more. A 100 ms pause was never separated at the default and a 150 ms pause always was (4 pairs).
- `speech_pad_ms` 0 moves the room-floor start errors to -5 / 14 / 47.
- `min_speech_duration_ms`: at the default 250, 2 of 14 fast words (270 to 400 ms) and 13 of 14 words cut to 200 ms disappear. At 100 all are found, with no new false spans in the no-speech files.
- `return_seconds=True` alone rounds to 0.1 s: up to 46 ms off. `time_resolution=3` is within 1 ms.

### Accepted without an error, and wrong
- int16 samples not divided by 32768: 8 phrases came back as 7 spans that run through the pauses, with both models.
- One NaN sample: one span from the first word to the end of the file.
- Wrong rate declared: 48 kHz as 16 kHz found 1 of 8 phrases; 16 kHz as 8 kHz gave 13 spans at twice the time; 8 kHz as 16 kHz gave 8 plausible spans at half the time.
- Interleaved stereo read as mono: 13 spans.
- Calling the model window by window without `reset_states()` after another file changed 60 windows by more than 0.01, one by 0.77. `get_speech_timestamps` resets by itself.
- Level: fine at -20 dBFS peak. At -40 one start is 94 ms late, at -50 one phrase is lost and three split, at -80 nothing is found.
- A sung-vowel synth: a false span over its first 0.32 s. Synthetic breaths at -35 dBFS: none.

These do raise an error: a 2-D stereo array, 44.1 kHz, float64. 48 kHz declared as such works by keeping every third sample, without a filter. 20 dB of clipping passes; 40 dB splits a phrase.

### Against an energy gate
- Over silence and a quiet room the gate with the best threshold passes as well. At a fixed -40 dBFS it cuts two ends, one by 145 ms.
- Over noise and music no single threshold passes, even chosen by looking at the answer. At 10 dB down the best leaves 4 (noise) and 6 (music) phrase edges outside the limits, and splits a phrase in both. With music alone, a fixed -40 dBFS calls everything speech.
- With the noise or music as loud as the speech, silero finds 7 of 8 phrases whole and splits one.

### The real recording
Five spans: 0.29-2.21, 3.27-3.84, 3.97-4.38, 5.38-7.61, 8.16-10.53 s. They sit on the visible bursts of the waveform and leave the pauses out. Its true edges are not known, so this is no accuracy result.

### Size and speed (this machine, other jobs running)
- PyPI's Linux x86_64 torch 2.16.0 requires CUDA packages: seven of the wheels alone list 2.3 GB of downloads. `download.pytorch.org` was not reachable here. The run used the CPU build of torch 2.15.0 from conda-forge, 1.2 GB installed.
- Without PyTorch: onnxruntime 73 MB, numpy 53 MB, silero-vad 8 MB.
- One run, one thread, times real time: TorchScript 108, ONNX 135, sequence ONNX 365, `torch_free.py` 181, energy gate 1871. Importing the package takes about 1 s. Speeds vary by a third between runs.
- 6.3 has a sequence module described as free of PyTorch; importing it still fails without PyTorch, because the package's `__init__` and the shared span code import it.

### Licences read from the installed packages
- silero-vad: MIT, one `LICENSE` for the wheel that holds the models; it does not name the weights or the training data. onnxruntime MIT, numpy BSD-3-Clause and others, packaging Apache-2.0 or BSD-2-Clause, PyTorch BSD-3-Clause and others.
- The conda environment also holds LGPL-3.0 gmpy2, MPFR and MPC, GMP (GPL-2.0-or-later or LGPL-3.0-or-later), GPL-3.0 readline, and GCC runtimes with their exception.
- Only to make the test speech: kokoro-onnx (MIT), its Apache-2.0 model, phonemizer (GPL-3.0) and espeak-ng (GPL-3.0; the loader wheel ships no licence file).

### What the sheet shows
Sixteen rows of waveform with true, detected and gate bars. Over silence, noise and quiet music the detected bars sit on the true ones; at equal loudness they show one gap each. The int16 row runs through the pauses, only one of the 200 ms words has a bar, and the music-only row has none while the gate fills it. Nobody listened to the audio.

### What this does not establish
Accuracy on real voices, rooms, accents or languages other than English; singing; several speakers; reverb; real breaths; `read_audio`, `VADIterator`, `max_speech_duration_s`; GPU; macOS. whisper.cpp's own speech detection was not compared.
