---
name: suba
description: Move an existing SRT, WebVTT or ASS file to fit a video or a right caption file with the suba CLI. Load before using it, because a removed scene is cut in the wrong place, short clips accept a wrong file, and tags and ASS styles are lost, all with exit 0.
---

# suba

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Partial evidence: suba 0.8.3 without whisper, synthetic speech, Linux x86_64. Limit 0.25 s for every cue.

- **Right** (worst 0.026 s): a fixed offset, 23.976 against 25 fps, a scene of 10 to 80 s added to the video, music 10 dB under the speech.
- **A removed scene is wrong.** 36 of 40 tries kept lines of the missing scene, 33 of them losing real lines too; 4 were refused. Use the recipe below.
- **Drift.** 0.2% on 8 minutes: ends 0.5 s out. 24 against 23.976 on 45 minutes: 1 s out, reported as a cut; `ffsubsync` got it to 0.010 s.
- **Short clips.** Under 30 s: refused. On clips of 30 to 90 s, 17 of 60 wrong files were accepted; from 120 s, none of 45.
- Words are never compared: right times with wrong words pass.

One offset: `ffsubsync` also does it, but it wrote another film's captions without complaint. Known script: `whisperx` or `echogarden`.

## Capability map
| Area | VCR |
| --- | --- |
| [`suba <captions> <video or captions> -o`](https://github.com/xy3/suba#use) | tested |
| `--min-coverage 0`, `--no-cuts`, `--no-cache`, `--no-pyav` | tested |
| Whisper route, `suba batch`, `--track`, `--reference-track`, ad breaks | untested |

## Install and doctor
```sh
python3 -m venv output/venv && output/venv/bin/pip install suba==0.8.3 pysubs2==1.9.1
```
Python 3.12 or later, FFmpeg on `PATH`. `vcr doctor` does not probe the venv. It keeps a cache in `~/.cache/suba` (`XDG_CACHE_HOME` moves it). No network call was seen. The required PyAV wheel carries x264 and x265 (GPL) without their licence texts.

## Smoke test
```sh
cd examples/suba-caption-retime && ./run.sh | tail -1
# expect: suba-caption-retime: OK
```
Seven `KNOWN FAIL` lines come before it.

## Move a file
```sh
suba late.srt film.mp4 -o fixed.srt          # against the sound
suba late.fr.srt right.en.srt -o fixed.fr.srt  # against right captions
```
1. Use a new `-o` name: the input can be overwritten without a warning, and a refusal leaves an older output in place.
2. Check the exit code (1 is a refusal), then the count of cues. Read any "cut found" line against the edit.
3. Remove cues of zero length at 0:00 and cues after the end: suba writes them.
4. Check the result with `caption-checker` (untested pairing) and `ADAPT-CAPTION-RETIME`.

## Keep styles, or cut a known scene
SRT loses `<i>` and `<b>`; WebVTT loses settings, STYLE and voices; ASS loses all styles (0.8.4 says it repairs ASS; untested). Take only suba's offset and move the original:
```python
subs = pysubs2.load("late.ass")
subs.shift(s=-7.28)   # minus the number after "SYNC OFFSET:"
subs.save("fixed.ass")
```
Only for one offset at normal speed. For a removed scene, suba's two offsets were right: drop the cues between the known cut points, and subtract the first offset before the cut and the second after it.

## Troubleshooting
- `UnicodeDecodeError`: Latin-1 or UTF-16 input. Convert to UTF-8.
- All cues early by one amount: the audio track starts late in the file. Compare `start_time` in `ffprobe`; suba ignores it (`--no-pyav` too).
- `run out at …, only 52%`: the captions stop early. `--min-coverage 0` aligns that part.
- `If 3 < 5 and 7 > 2` loses the words between the signs.

## Official docs
- [README](https://github.com/xy3/suba#readme), [PyPI 0.8.3](https://pypi.org/project/suba/0.8.3/)
