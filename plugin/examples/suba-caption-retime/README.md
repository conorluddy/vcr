# suba caption retime fixture

## Claim
suba moves an existing caption file so that it fits a video, or another caption file that is already right, when the difference is a fixed offset, a steady drift, a frame-rate change (23.976 against 25) or a removed or added scene. It refuses a file that belongs to something else. All of it offline, without the whisper extra.

## Truth and inputs
All speech is **synthetic**: `speech.py` reads generated English lines with espeak-ng (the library inside `espeakng-loader` 0.2.4, the package `examples/silero-speech-spans` pins) in three voices, and places each at a known sample. A cue's true start and end are the first and last samples of its line within 40 dB of the line's peak. Gaps are 0.25 to 1.5 s, with a pause of 3 to 8 s about every twelfth line. Under it lies noise at -60 dBFS.

- *Clip*: the first 8 minutes of the programme. *Long*: about 45 minutes. *Other*: another programme with its own lines and gaps.
- The clip is an MP4 (H.264, AAC) and the captions are written by the fixture, wrong in a known way.

## Limit, set before the first run
**Every** cue that should be in the output starts and ends within **0.25 s** of the truth, and no other cue is there. This is the limit `examples/ffsubsync-offset-correction` uses. Cues are matched by their text, which is unique per line, and read back with pysubs2.

## Checks, written before the first run
The source of 0.8.3 was read first, so three failures are expected and marked (e).
1. `offset`: clip, captions 7.3 s late and 3.5 s early (the first line is at 4 s).
2. `frame_rate`: clip and long, captions made for 23.976 on a 25 fps video and the reverse, 5 s late as well.
3. `drift_clip`: clip, captions 0.2% slow, 1 s over the clip (e: the source corrects a drift only from about 660 lines).
4. `drift_long`: long, captions 0.1% slow (24 against 23.976), about 2.7 s in all.
5. `scene_removed`: a scene of about 40 s mid-clip is missing from the video. Its captions, and only those, are dropped.
6. `scene_added`: 40 s of the other programme inserted mid-clip.
7. `music`: check 1 again with a synthesised music bed 10 dB below the speech.
8. `reference`: `offset`, `frame_rate`, `scene_removed` and `scene_added` on the clip against a right caption file with other words and edges up to 0.15 s off, in place of the audio.
9. `refuses`: other programme's captions on the clip and against the reference; the clip's captions on music only, on silence, and on a caption file that stops halfway. Exit code not 0 and no output file.
10. `text`: SRT, WebVTT and ASS each come back with the same cues in the same order and the same words, line breaks and accents, two overlapping cues included.
11. `srt_tags`: `<i>` and `{\an8}` kept. (e: angle-bracket tags are stripped)
12. `vtt_settings`: cue settings, cue ids, `<v>` and the STYLE block kept. (e)
13. `ass_styles`: every line of the ASS file is the same, except the times of its Dialogue lines. (e: a repair is in 0.8.4)
14. `offline`: with the proxies at a dead port, no Python process of a full run opens a socket, and no whisper module is loaded.
15. `repeat`: two runs give the same bytes, with and without the cache.
16. `controls_fail`: check 1 must fail on the uncorrected captions, on suba's own output moved 0.3 s, and on output with one cue missing.

Recorded without a pass mark: shortest length that works, `--min-coverage 0`, cues that land before 0 or after the end, right times with shuffled words, output over the input, a refusal beside an older output, byte-order mark, CRLF and Latin-1 input, a video whose audio starts late, captions that linger, and ffsubsync 0.5.1 on the same cases.

Not covered: real recordings, films, several speakers at once, the whisper route, `suba batch`, tracks inside a video, ad breaks (four or more cuts), other systems.

Stop: a check that fails stays as `KNOWN FAIL` and the result is `partial`. The limit is not moved.

## Run
`./run.sh` needs ffmpeg and Python 3.12 or later, with network on the first run only (PyPI). The first run took about 3 minutes, mostly making 54 minutes of speech and the films; they are kept in `output/` until their source changes, and a run then takes about a minute on a busy 4-core machine. `--record` rewrites `expected/checks.json`. `--sweep` repeats the length, scene and wrong-file tables below by hand (about 5 minutes). Numbers go to `output/measured.json`, the picture to `output/contact.png`.

## Observation, 2026-12-29, Linux x86_64, host `vm`, Python 3.13
suba 0.8.3, av 19.1.0, numpy 2.5.5, webrtcvad-wheels 2.0.14.post1, no whisper. Result: **partial**; 9 of 16 checks pass. 0.8.4 was six days old and was not run; where a repair is mentioned, it was read in its source.

| Check | Worst error of any cue | Verdict |
| --- | --- | --- |
| `offset`, `music` | 0.021 s | pass, 127 of 127 cues |
| `frame_rate`, clip and long | 0.026 s | pass, 127 of 127 and 712 of 712 |
| `scene_added` (44.8 s) | 0.021 s | pass, 127 of 127 |
| `drift_clip` | 0.497 s, 62 cues outside the limit | **fail**, exit 0 |
| `drift_long` | 1.049 s, 451 of 712 outside | **fail**, exit 0: the drift is taken for a cut |
| `scene_removed` (43.4 s, 12 cues) | 8 real cues dropped, 12 cues of the missing scene kept | **fail**, exit 0 |
| `reference` | 0.014 s, but `scene_removed` as above (7 dropped, 11 kept) | **fail**, 5 of 6 cases right |
| `refuses` | | pass, 5 of 5 with exit 1 and no file |
| `text` | | pass in all three formats |
| `srt_tags`, `vtt_settings`, `ass_styles` | | **fail**: see below |
| `offline`, `repeat`, `controls_fail` | | pass |

- **A removed scene.** Both offsets are found (-0.020 and +43.420 s), but the cut is put at 180.1 s, not 222.8 s. The summary says "8 lines belong to footage this video doesn't have"; they do belong. The likely cause, from the source: placing the cut weighs the speech against the number of lines that collide, and with a scene gone lines collide wherever the cut goes. With suba's two offsets and the cut time known from the edit, all cues are right.
- **Drift.** On the long programme a drift of 0.02, 0.03, 0.05 and 0.07% was corrected to within 0.043 s (by hand). At 0.1% suba wrote the wrong cut above; with `--no-cuts` it refused. ffsubsync corrected the same file to 0.010 s, because 24 against 23.976 is one of the rates it tries.
- **Formats.** SRT loses `<i>` and `<b>` (`{\an8}` stays). WebVTT loses the STYLE block, notes, cue ids, cue settings, `<v>` and classes. ASS loses every style, position, tag and speaker name and comes back as plain Arial, although the README of 0.8.3 says styles are kept. The source of 0.8.4 repairs the ASS loss only.
- **Offline.** No Python process opened a socket (the same hook does see a deliberate request), and a run in a network namespace without a network gave a file too (by hand).
- The three wrong inputs to the judge fail as they should: uncorrected 7.301 s, moved 0.3 s 0.321 s, one cue missing.

### Changes after the first run
No limit was changed. The first run gave `text` and `offline` as failures, both faults of the fixture: pysubs2 reads a WebVTT cue id as text of the cue before, so the output is now compared with the fixture's own list; and the import hook counted suba's *attempt* to import whisper, so the check now is that no socket opens and whisper is not installed. The two probes with known offsets and the ffsubsync run on `drift_long` were added.

### Sweep (by hand: five stretches of speech, scenes against both the sound and a right caption file)
| Case | Right | Refused | Written and wrong |
| --- | --- | --- | --- |
| offset or frame rate, 20 s clip | 0 | 10 | 0 |
| offset or frame rate, 30 to 240 s clips | 70 | 0 | 0 |
| scene of 5 s added or removed, 8-minute clip | 0 | 20 | 0 |
| scene of 10 to 80 s added | 40 | 0 | 0 |
| scene of 10 to 80 s removed | 0 | 4 | 36 |
| wrong file, clips of 30, 45, 60 and 90 s | | 43 of 60 | 17 of 60 (6, 6, 4, 1) |
| wrong file, clips of 120, 240 and 480 s | | 45 of 45 | 0 |

All 36 kept at least one line of the missing scene and 33 also lost real lines. A 40 s scene removed from the 45-minute programme was also misplaced in five of five positions. So the shortest length that works is 30 s (the source refuses less), but under two minutes suba no longer tells a wrong file from a right one.

### Accepted without an error
- Right times with the words shuffled: written. Words are never compared, so neither is the language.
- Five intro cues for footage before the video's start: written as 0:00:00 to 0:00:00. Five credit cues after its end: written there.
- A video whose audio track starts 1.94 s after the picture: every cue 1.91 s early. `--no-pyav` and ffsubsync do the same.
- `If 3 < 5 and 7 > 2 then go` comes back as `If 3  2 then go`.
- `-o` on the input replaces it, without a warning or a copy. After a refusal, an older output file is still there. Without `-o` nothing is written and the exit code is 0.
- Byte-order mark and CRLF are read, and not written back. Latin-1 and UTF-16 stop with a Python traceback, exit 1.
- `--min-coverage 0`: half a file is aligned (63 cues right); the other programme's file is still refused.
- Captions held up to 0.8 s after the words: starts still within 0.125 s.

### ffsubsync 0.5.1 on the same files, default settings
Right on the 7.3 s offset, 23.976 on 25 and the long drift. Wrong with exit 0 on the added scene (71 cues), the removed scene (59 cues) and the other programme's captions. 0.257 s at worst on the clip's drift, just outside the limit.

### Licences, read from the installed packages
suba Apache-2.0, numpy BSD-3-Clause and others, webrtcvad-wheels and pysubs2 MIT. **PyAV** ships a BSD licence for itself only. The FFmpeg 9.1 in its wheel reports "LGPL version 3 or later", but is built with `--enable-libx264 --enable-libx265` and the wheel carries both libraries, which are GPL; no licence text for them is in the wheel. Treat the wheel as GPL when redistributing it. `espeakng-loader` (espeak-ng, GPL-3.0) ships no licence file; it and ffsubsync's auditok (GPLv3) are used by this fixture only.
