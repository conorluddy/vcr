# SFX Kit sounds measured and placed on picture beats

`run.sh` downloads the pack at a pinned commit, measures every WAV against `sounds.json`, then builds a short beat sheet, places seven sounds by their stated sync points with FFmpeg and measures the mix.

## Intent and scope

- Tool: SFX Kit 1.0.0 (`github.com/wyzowl/sfx-kit`, tag `v1.0.0`, commit `71815349a59fd9aa157fd61fedb2ae8482c96f39`). An asset pack: nothing in it runs. Checking only: FFmpeg, numpy 2.5.5, jsonschema 4.26.0, Pillow 13.0.0.
- Claim: a sound can be chosen from `sounds.json` by metadata and, started at the beat minus its `sync.at`, its measured audible hit lands on the picture beat.
- Independent of the pack: the hit, loudness, true peak, DC and stereo measurements are made here from the samples; FFmpeg measures loudness, true peak and the mix again; the schema check uses a published validator. `sounds.json` and the files come from the same makers, so its `sha256` proves only that they belong together.
- Not covered: how anything sounds (nobody listened), whether a sound suits its moment, ducking under a voice, loops, the tuning claims, macOS, other versions.
- Licence: `LICENSE` is the CC0 1.0 text; the README applies it to "the sounds and the data", with no credit needed. CC0 waives no trademark or patent rights and gives no warranty about other people's rights. The README says every sound is synthesised by code, with "no recordings, samples or other sound libraries", that the sounds and the code were made with an AI model directed by Wyzowl, and that each was listened to before release. That code is not in the repository, so none of this can be checked here.
- Side effects: a 55 MB download and 67 MB unpacked into ignored `output/`, kept between runs. No WAV is committed.

## Plan

Written after reading the pack's documents and `sounds.json`, before measuring or decoding any sound. One 30 fps frame is 33.3 ms.

**The audible hit, defined in advance.** The envelope is the RMS of all channels in a sliding window, timed at the window's centre.

- Impact (`impacts`, `cinematic-hits`): the first moment a 2 ms envelope reaches half its maximum. Tolerance half a frame, 16.7 ms: the hit is then nearest to the right frame.
- Whoosh (`sync.meets` is `move-peak`): the centre of the loudest 50 ms. Tolerance one frame, 33.3 ms, because the top of a whoosh is broad.
- The other sounds follow what the guide says `sync.at` points at. If it equals the pack's `timing.peak`: the loudest 10 ms within half a frame, or for an `arrival` the loudest 50 ms within a frame. If it does not: the first moment within 40 dB of the maximum, within half a frame. With `parts`: the loudest 5 ms within half a frame of the sync point is at least 6 dB above the 30 ms before that.

Checks on all 320 sounds:

1. `inventory`: the records and WAV files match one to one, ids are unique, category counts and `sha256` are right, and `catalogue.md` gives the same lengths and sync points.
2. `schema`: `sounds.json` is valid under the pack's own schema.
3. `format`: FFmpeg reads pcm_s24le, 48,000 Hz and the stated channels; the lowest 8 bits are used (not padded 16-bit); no stereo file holds two equal channels.
4. `length`: within 1 ms.
5. `loudness`: the loudest 150 ms, K-weighted, within 0.3 LU of `level.lufs`. The meter written here must also agree with FFmpeg's `ebur128` momentary value within 0.2 LU on the same 100 ms grid.
6. `true-peak`: FFmpeg's value within 0.5 dB of the stated one, and none above the pack's -3 dBTP ceiling by more than 0.1 dB.
7. `sync-impact`, `sync-whoosh`, `sync-other`: as defined above.
8. `dc`: the mean of each channel is under 0.001 (-60 dBFS).
9. `edges`: first and last sample under 0.001, and the last 1 ms at least 40 dB below the peak ("starting and ending on silence, without clicks").
10. `mono`: stereo files lose at most 3 dB folded to mono, and left and right are within 1 dB ("centred and never panned").
11. `duplicates`: no two files hold the same samples, and no two sounds correlate above 0.99 when aligned on their sync points.
12. `intensity`: where siblings differ only in `intensity`, the softer one measures quieter.

Checks on the beat sheet (30 fps, seven cues, one with a sound that must lose its start, one at rate 1.1):

13. `choose`: a query on metadata fields returns exactly one sound for each moment, and it is one the pack's `GUIDE.md` names for that moment.
14. `placement`: in the mix each hit is on its beat within the tolerance for its kind, by the numpy detector and by one fed from FFmpeg's `astats`.
15. `movie`: the same after muxing to MP4 with a white flash on each beat frame, against the flash times decoded from the movie.
16. `mix-level`: the mix has no true peak above -1 dBTP.
17. `wrong-input`: placing by file start must fail `placement`. The per-file checks must also reject a sync point moved by 100 ms, a 44,100 Hz file, a 16-bit file, a 3 dB gain, a DC offset, a cut tail, an inverted right channel and a swapped file; the schema must reject a missing field and an unknown `meets`.

Recorded, not judged: how many sounds would miss by more than half a frame if placed by file start; sounds that already reach half level more than half a frame before their sync point; the true peak of the highest-peaked impact, cinematic hit and boom stacked on one beat; what `amix` does to levels by default; what the schema lets through.

Stop conditions: the download is refused or its checksum differs. A failed check stays as KNOWN FAIL.

Inspect: `output/contact.png`.

## Observation

2026-12-29, host `vm`, Linux x86_64, FFmpeg 6.1.1, Python 3.13.18, SFX Kit 1.0.0 (read from its `sounds.json`). `./run.sh --record`, then `./run.sh` from an empty `output/`: OK in 48 seconds with the download, on a four-core machine at a load of 9. Nobody listened to any sound.

Result: **partial**. 14 checks pass, seven are kept as KNOWN FAIL.

The files against `sounds.json`:

- 320 records, 320 files, all checksums right. All are 48,000 Hz with real 24-bit samples; 92 are stereo. The data is valid under the pack's schema.
- Length is right for all. True peak is within 0.1 dB everywhere; the highest is -3.2 dBTP (`celebration-fireworks`). The two loudness meters agree within 0.001 LU.
- Largest DC 0.00003. Every file starts and ends on a zero sample, and the last millisecond is at least 57 dB below the peak. Folding to mono costs at most 1.12 dB (`celebration-fireworks`).
- No duplicate files. The closest pair is `bass-808-long` and `bass-808-medium`, correlation 0.987. All 95 intensity pairs are in the right order.
- **Known fail, `loudness`**: `data-countup-short` measures -24.63 LUFS, stated -25. The other 319 are within 0.3 LU. The cause was not isolated.
- **Known fail, `format`**: `move-bounce` and `move-spring` are stereo files with two equal channels.
- **Known fail, `mono-centred`**: 15 stereo sounds are more than 1 dB louder on one side over the whole file, up to 3.47 dB (`sting-tech-short`), eight of them stings. The pack says "centred and never panned".

Sync points:

- All 12 whooshes are within 20.4 ms of the measured peak.
- **Known fail, `sync-impact`**: 16 of 20 impacts are within 12.1 ms. Four bass-heavy ones hit early if placed by `sync.at`: `cinematic-slam-massive` 79.7 ms, `impact-deep-soft` 40.8, `cinematic-drum-massive` 30.4, `cinematic-metal-big` 26.1. Their stated point is a later, louder part of the body; the sheet shows the attack at full height at the start of the file. All 20 reach half level within 7.9 ms of the file start.
- **Known fail, `sync-other`**: 275 of 288 pass. Not all 13 are the pack's fault. The message sounds and `notification-success-bubble` have a very quiet lead-in that my 40 dB rule picks up; on the sheet the stated point of `notification-message-in-soft` is just before the hit. The three 808s and `riser-4s-strong` have a flat top where a 10 or 50 ms window finds another maximum. `time-timer` has two parts almost equally loud, the first 131.4 ms before the stated one. `sting-warm-short` and `sting-bold-short` are loudest 24.0 and 34.5 ms after it.
- 30 `instant` sounds reach half level more than half a frame before their sync point, from 18.2 ms to 424.2 ms (`digital-decrypt`). The writing ticks, `celebration-confetti` and `money-card-tap` are over 100 ms.
- Placed by file start, 91 of 320 would miss by more than half a frame, `riser-4s-soft` by 3.9 s.

Beat sheet:

- Each query found one sound, and `GUIDE.md` names it for that moment.
- **Known fail, `placement` and `movie`**: six of seven land, by both detectors and in the MP4 against its own flashes. Errors: riser -12.9 ms, whoosh 7.2, impact -7.8, reverse whoosh -15.3, drum -7.9, whoosh at rate 1.1 16.3. `sting-warm-short` is 24.0 ms late against 16.7, the same error as in its file. The sound was chosen before anything was measured and was not replaced.
- Wrong input: with file starts on the beats only the two impacts land (they start at once); the others are 131 to 275 ms late. All 32 impact and whoosh sync points moved by 100 ms are rejected, and so are the seven damaged files.
- The mix peaks at -9.2 dBTP. Three of the highest-peaked hits on one beat (`impact-deep-hard`, `cinematic-thunder-massive`, `boom-hit-strong`) reach -4.7, so nothing clipped at the levels supplied.
- `amix` with its default settings lowers this mix by 16.9 dB at the first beat and 2.5 dB at the last: it divides by the inputs still running, so the level climbs as sounds end. `normalize=0` keeps the supplied levels.
- The schema rejects a missing `sync` and an unknown `meets`. It accepts a misspelt `fits_second`, a sync point past the end of the file and a true peak of +6.

Changed after the first run: the `catalogue.md` comparison failed on three lengths ending in 5 (0.125 s printed as 0.13), a rounding mistake in the check, so it now allows 0.005 s. `mono` was split into `mono-fold` and `mono-centred`, because only the second fails. The stream format is read from FFmpeg's own report instead of a separate ffprobe call, for speed. No tolerance or sound was changed.

Looked at: `output/contact.png`, eight waveforms and the two mixes. In the second mix the riser, both whooshes and the reverse whoosh peak on the green beat lines, and the riser is already under way at the first frame. In the first mix they peak after them.

GitHub does not promise that a generated archive keeps the same bytes. If the checksum stops matching, `git clone --depth 1 --branch v1.0.0` gave the same files at the same commit.
