# openmpt123 module render

## Intent and scope

- Tool: `libopenmpt`, the `openmpt123` command line player, release tag `libopenmpt-0.8.10` (commit `dc4ddcf6`), built here from the GitHub mirror `github.com/OpenMPT/openmpt`. The official site `lib.openmpt.org` was not used.
- Job and claim: `openmpt123 --render` turns a tracker module into a 48 kHz stereo WAV offline, with every note at the time, pitch, level and pan the module's numbers say, a length known in advance (35.84 s, long enough for a music bed), and the same bytes on every run.
- Excluded: whether it sounds good or faithful to real hardware (**nobody listened to anything**); envelopes, slides, vibrato, arpeggio, filters, plugins, compressed samples; IT, S3M and the other formats; real modules from other people; the C, C++ and JavaScript libraries; live playback; macOS and Windows.
- Licences, read from the shipped files on 2026-12-29: libopenmpt BSD-3-Clause (`LICENSE`), with minimp3 (CC0), miniz (MIT) and stb_vorbis (public domain or MIT) compiled in by this build. WAV output on Linux needs libsndfile 1.2.2, LGPL-2.1-or-later (`COPYING`): linked statically into a local binary in ignored `output/` and never distributed. **The licence of a real module is a separate matter**: a free player gives no right to the music.
- Input: `modules.py` writes both modules byte by byte from the score in this directory, with a 32-sample sine it computes. No third-party music or samples.
- Needs `git`, `curl`, `cmake`, `make`, `g++`, `pkg-config`, `ffmpeg` and Python 3.12 or later. Network: GitHub (source) and PyPI (numpy, Pillow). Everything goes in ignored `output/`.

## Plan, before running

Score: orders A B A B A of 64 rows, 6 ticks a row. A runs at 125 BPM, B at 150. One tick lasts 2.5 / BPM seconds, so a row is 0.12 s or 0.10 s, and the song is 3 x 7.68 + 2 x 6.40 = 35.84 s. A note starts every 4 rows and is stopped after 3: 80 notes, on channels 1 to 4 in turn, every third one at half volume.

Expected values come from the format documents, typed from memory, not from the tool:
- MOD: sample rate = 3546894.6 / period (PAL Amiga clock); pitch = that / 32. Channels 1 and 4 left, 2 and 3 right.
- XM (linear frequencies): sample rate = 8363 x 2^((note - 49) / 12); pitch = that / 32. Pan p gives left sqrt((256 - p) / 256), right sqrt(p / 256).

Checks, on the MOD and the XM, rendered with the explicit settings in `run.sh`:
1. WAV is 48000 Hz, 2 channels, 32-bit float (`ffprobe` and our own parser agree); length within 20 ms of 35.84 s.
2. A blind detector (no knowledge of the score) finds exactly 80 notes; each starts within 5 ms and stops within 10 ms of the formula.
3. Each note's pitch is within 5 cents of the formula.
4. Half-volume notes are 6.02 dB below full ones, within 0.5 dB.
5. Pan: MOD opposite side at least 60 dB down; XM pans 0x00, 0x40, 0x80, 0xFF give the formula's difference within 0.5 dB (0x00 at least 60 dB, 0xFF at least 23 dB).
6. Three renders are byte-identical, as float and as 16-bit with `--dither 0`.
7. Wrong inputs are caught by the same checks: one note a row late, one note a semitone up, tempo 126 for 125, two channels swapped.
8. Settings: `--stereo 50` leaves the far side of a hard-panned note 9.54 dB down (formula: (1 - s) / (1 + s)); `--samplerate 44100` gives 35.84 x 44100 frames within 20 ms; `--filter` 1 and 2 leave the first image of the sample at 1/31 and 1/31 squared of the note (-29.8 and -59.7 dB, within 1.5 dB), 8 taps lower than 2, and all four keep the pitch; `--repeat 1` gives exactly twice the length; `--subsong 0` stops at the loop point of a module with unreachable patterns.

Traps, run and written down as they come (no predicted answer, so not checks): a build without libsndfile; the default bit depth; the default 16-bit dither; an existing output file; `--force`; `--output` with `--render`; a broken, a missing and a truncated module; a module that jumps back to its start; `--repeat -1`; the default subsong; a loud 16-channel module in 16-bit; a note still sounding at the end.

Stop if the tag is not the pinned commit or a checksum differs. Any failed check stays as KNOWN FAIL and the result is partial.

## Observation, 2026-12-29

Linux x86_64, g++ 13.3.0, FFmpeg 6.1.1 (Ubuntu), Python 3.13.18, numpy 2.5.5. The first build took 20 minutes on a machine shared with other work (10.5 minutes of CPU time, two jobs); a run after that takes about 30 s, about a minute when the machine is busy.

**Result: partial.** 21 of the 32 planned checks pass and 11 fail; each failure stays in the run as `KNOWN FAIL`. Notes, times and pitches were right. The failures have three causes, all defaults or guesses about them:

| Failed checks | What happened | Way round, tested in "added" checks |
|---|---|---|
| length (MOD, XM), `--samplerate 44100`, `--repeat 1`, `--subsong 0` | openmpt123 plays on for 100 ms after the end, fading: 1725120 frames for 1720320 | `--ctl play.at_end=stop`: exactly 1720320 frames, exactly double with `--repeat 1`, 14.08 s for the subsong |
| three float renders identical (MOD, XM) | the samples are the same, but the WAV header holds the time of writing | compare samples, or copy with `ffmpeg -map_metadata -1 -c:a copy -fflags +bitexact`: identical |
| pan (MOD, XM), XM levels, `--stereo 50` | a MOD at the default `--stereo 100` is 9.54 dB from side to side, not hard-panned; our XM was panned by a different law | `--stereo 200` gives the hard pan; see below for the XM |

Measured on the default route:

| | MOD | XM |
|---|---|---|
| Notes found | 80 of 80 | 80 of 80 |
| Start error | 0.06 to 3.44 ms | 0.04 to 0.13 ms |
| Stop error | 0.79 to 4.25 ms | 0.71 to 0.92 ms |
| Pitch error | under 0.02 cents | under 0.01 cents |
| Level error | under 0.01 dB | -1.90 to +1.12 dB (the pan law) |

- The MOD's 3.4 ms: every note of pattern B after its first one starts that late, and the next pattern catches up. A MOD tempo change here takes effect one tick after its row (960 - 800 = 160 samples = 3.33 ms); in the XM it is immediate.
- The XM: the player guesses which tracker wrote a file from small details and picks the pan law from that. Our file padded the sample name with zero bytes and left the next byte 0; the player called it ModPlug or PlayerPRO and panned linearly. With spaces and the name's length there, as FastTracker 2 writes, it said "FastTracker 2 or compatible" and all six note checks pass. The first attempt, the length byte alone, still failed. Nothing warns that the mix has changed.
- Images: -29.83, -59.65, -83.45 and -100.03 dB for 1, 2, 4 and 8 taps.
- Wrong inputs: the late note ran into the next one and changed the note count; the semitone failed only pitch; the tempo failed only starts and stops; the swap failed only pan. These use `--stereo 200`, because at the default setting the pan check fails for the right input too. That was changed after the first run.

Traps found:

- **A broken or missing module exits 0**, prints its error to stdout, leaves stderr empty and writes a WAV with no samples. `--quiet` hides the message too. With `--force` it replaced a good 1725120-frame WAV with an empty one.
- **A module cut before its sample data renders as 35.94 s of pure silence**, exit 0, no warning, for both formats.
- **`--no-float` alone differs on every run** (random dither). `--dither 0` made it repeatable.
- **16 loud channels**: float peak 1.16; in 16-bit, 124606 of 746880 samples hit full scale and nothing was printed.
- **The default subsong is "all"**: a pattern the song never reaches was added after the end (21.86 s, not 14.18 s).
- A jump back to the start ends after one pass by default (14.18 s). `--repeat -1` in `--render` never ends: it filled our 64 MiB file limit. With `--end-time 20` it wrote 20.03 s.
- A note still sounding at the end is faded over the extra 100 ms by default, and cut dead by `play.at_end=stop`.
- Without libsndfile there is no WAV writer: `file format handler 'wav' not found`, exit 1. `--output-type raw` works and holds the same samples.
- `--render` names the file itself (`song.mod.wav`, beside the module) and refuses `--output`; `--batch --output x.wav` takes a name. An existing file is kept, exit 1.
- The WAV carries the module's title, sample names and tracker as tags.

Inspection: `output/sheet.png` (waveform per side, spectrogram, first 2 s, for both modules) was opened. The notes follow the melody on the red pitch marks, start on the red start marks, step in level every third note, and leave clean gaps. The MOD shows every note on both sides, quieter on the far one; the XM's channel 1 is absent on the right. Nobody listened.

Three facts in the run compare files written at different seconds; the fixture waits 1.1 s between renders so that the header time always differs. A run with three cores kept busy printed OK, and so did a run from an empty `output/` (12.5 minutes, build included).
