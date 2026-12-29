# The plinkfx catalogue, rendered and measured

`run.sh` exports every named sound with its four takes through the `plinkfx` command, renders the same 1,096 takes again through the library in a second process, and runs the tool's own `check --all`. `judge.py` measures the WAV files with FFmpeg and numpy.

## Intent and scope

- Tool: `plinkfx` 0.3.0 (npm, published 2026-11-15, no runtime dependencies). Checking only: FFmpeg (loudness, true peak, mixing), numpy 2.5.5, Pillow 13.0.0 (contact sheet).
- Claim: plinkfx renders its named sound effects to WAV offline and repeatably, at the right sample rate and a safe level, with onsets that can be lined up with picture.
- Independent of the tool: FFmpeg's `ebur128` for loudness and true peak; an 8x FFT oversampled peak, onset, DC and edge measurements in `judge.py`; durations and pitch from the documented meaning of the recipe fields. The tool's own `check` is only compared, never trusted.
- Not covered: how anything sounds (nobody listened), playback in a browser (`play` and its random takes, `pan`, `rate`), OGG and sprite export, the MCP server, macOS, other versions, a full mix under a voice.
- Licence, from the two files in the package: `LICENSE` is MIT and covers engine and tooling code. `LICENSE-SOUNDS` is CC0 1.0 and covers "the sound definitions (library/*.ts, src/sounds.gen.ts, library/catalog.gen.json) and every audio file rendered from them, by the gallery, the CLI or your own code", with no credit needed. CC0 section 4 waives no trademark or patent rights and gives no warranty about other people's rights.
- Side effects: writes only ignored `output/` (about 80 MB of WAV). The first run downloads numpy and Pillow; rendering uses no network.

## Plan

Written before the fixture's first run, but after a look at the tool in a scratch directory (one export, one `check --all`, the source). So checks 4 and 5 were expected to turn out as they did.

Every take, 274 sounds x 4:

1. `catalogue`: `plinkfx list`, the shipped `catalog.json` and the exported files agree on 274 unique names, 4 takes each.
2. `format`: FFmpeg reads every file as pcm_s16le, 48,000 Hz, one channel.
3. `repeat`: the library in another process, in reverse order, gives byte-identical files. The four takes of each sound all differ.
4. `level`: no sample at full scale, and no true peak above the documented worst case of -0.4 dBTP, by FFmpeg and by numpy.
5. `check-lists-takes`: the card and README say `check --all` lists the takes above -1 dBTP. The sounds, and then the takes, it names must equal the ones numpy finds.
6. `edges`: a one-shot starts and ends on a zero sample, and its last millisecond is at least 40 dB below its peak. The four loops are left out: each must instead wrap with a step no larger than its own 99.9th percentile step.
7. `dc`: the mean is within 0.01 of zero.
8. `loudness`: per sound, FFmpeg's loudest 400 ms averaged over takes agrees with `check --json` within 0.3 LU.

Recipe and timing:

9. `recipe`: a stored sine (`at` 0.25, `a` 0.002, `h` 0.2, `d` 0.1, 1000 Hz) starts at 250 ms within 1 ms, lasts 0.552 s within 5 ms, and measures 1000 Hz within 1 cent at 22,050, 44,100, 48,000 and 96,000 Hz.
10. `vary`: 40 seeds of a sine with `vary` 2 stay within 2 semitones, are not all alike, and repeat.
11. `sync`: three effects placed in one 24 fps soundtrack. With the file start on the cue the peak is late by the measured amount; with the measured peak time subtracted it lands within 1 ms.
12. `wrong-input`: the same per-file checks must reject a clipped file, a 44,100 Hz file, a cut tail, a DC offset, and one take in place of another.

Recorded, not judged: leading silence, onset and peak times, loudness spread, how 44,100 and 48,000 Hz renders differ, and what bad names, options, fields and values do.

Stop conditions: plinkfx or FFmpeg missing. A failed check stays as KNOWN FAIL.

Inspect: `output/contact.png`.

## Observation

2026-12-28, host `vm`, Linux x86_64, Node.js 22.24.0, FFmpeg 6.1.1, Python 3.13, plinkfx 0.3.0 (read from the installed package). `./run.sh --record`, then `./run.sh`: OK in 55 seconds on a busy four-core machine (66 with the venv built from nothing). Nobody listened to any sound.

Result: **partial**. Eleven checks pass and two are kept as KNOWN FAIL.

- Catalogue: 274 names, 1,096 takes, 0.024 to 3.167 s, all 48,000 Hz 16-bit mono. Every file is byte-identical from the command and from the library in another process. The four takes of a sound always differ.
- Level: nothing clipped. The highest true peak is `gunshot-3`, -0.73 dBTP by numpy and -0.8 by FFmpeg, so the documented worst case of -0.4 was not reached. Five takes are above -1 dBTP: `card-deal-1`, `card-deal-3`, `card-flip-4`, `enemy-hit-1`, `gunshot-3`.
- **Known fail, `check-lists-takes`**: `check --all` names the four sounds, but only the first hot take of each, so `card-deal-3` (the louder of its two) is missing. It exits 0 with "7 with warnings". `check` on the exported WAV files names both `card-deal` takes. Its take numbers start at 0; exported file names start at 1.
- **Known fail, `edges`**: `glitch-2` is 38.6 dB below its peak in its last millisecond, against the 40 dB I asked for. It does end on zero, and the tool's check passes it. The other 1,079 one-shot takes pass.
- The two true-peak meters differ by up to 1.19 dB on `ka-ching`, 0.6 dB or more on three takes of it. The cause was not isolated. All are far below the ceiling.
- Loops: the four loop sounds wrap cleanly, but their files start and end at level, up to 0.336 of full scale for `wind-loop`. Used once without a fade they start with a step.
- DC: largest mean 0.0057.
- Loudness: FFmpeg and the tool agree within 0.04 LU. Sounds run from -26.2 (`step-carpet`) to -14.0 LUFS (`shockwave`), because categories have different targets and spiky sounds stop at the peak ceiling: 33 sounds are over 2 LU under their target. `ui` runs from -22.5 to -20.0.
- Timing: 24 takes are inaudible (below -50 dBFS) for more than 10 ms, at most 34.9 ms. The hit, taken as the first sample at half the peak, is later than one 24 fps frame in 143 of 1,080 one-shot takes, at most 958.9 ms (`tree-fall-1`). In 12 sounds it moves by more than a frame between takes.
- Placement: with file starts on the cues, `tree-fall-1` hit 958.62 ms late, `loot-rare-1` 251.33 and `coin-1` 0.17. With the measured hit time subtracted all three were within 0.65 ms, by a different detector.
- Recipe: the stored sine started at 250.0 to 250.1 ms, lasted 0.549 s and was within 0.001 cents of 1000 Hz at all four rates. `vary` 2 gave -1.97 to 1.91 semitones over 40 seeds; seed 0 is exact.
- Sample rate: tonal sounds are the same at 44,100 and 48,000 Hz (correlation 1.0 for `confirm` and `coin`). Noise is a new take (0.036 for `whoosh`, 0.641 for `step-grass`). The four hot sounds stay at or below -1.04 dBTP rendered at 44,100 Hz, also after FFmpeg resamples them to 48,000.
- Silent in the library: `variant` instead of `seed` returns take 0; an unknown wave is a sine; a misspelt field is ignored; text where a number belongs gives an empty file. `wav(samples)` without the rate labels a 48 kHz render 44,100 Hz: 1000 Hz becomes 918.8.
- In the command, unknown names, options and waves exit 1. A misspelt field exits 0. So does a recipe that clips 13,703 samples; only the printed peak (9.6 dBTP) shows it. `check` exits 1 on that recipe, and `level --target -16` fixed it (-11.55 dBTP). `-o coin.mp3` writes a WAV.
- Wrong input: all five files were rejected by the check they were made for (level, edges, dc, format, repeat).

Changed after the first run: `edges` failed on `glitch-2` and became a KNOWN FAIL; the limit was not moved. The first `sync` check put the highest sample on the cue. The contact sheet showed that was wrong: `coin` starts at once but peaks 26.4 ms in, so it would play early. The check now places the first sample at half the peak and measures the mix with a 2 ms RMS detector, within 5 ms. Two cues moved so the effects do not overlap. `check` on the `card-deal` files was added.

Looked at: `output/contact.png`, waveforms and spectrograms of nine takes and the two soundtracks. `click` and `gunshot` start at full level, `whoosh` swells, `loot-rare` and `tree-fall` have a long quiet lead-in, `wind-loop` is a solid band from edge to edge. In the second soundtrack all three hits stand on the green cue lines.
