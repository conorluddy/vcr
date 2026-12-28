# Write numbered frames to an encoder and read exact frame N back with PyAV

## Intent and scope

- **Tool:** PyAV 19.1.0 (PyPI `av`), with the FFmpeg libraries bundled in its wheel. The bundled version is read at run time.
- **Claim:** a Python step can write NumPy frames straight to an H.264 encoder at 30000/1001 fps, with no temporary images or pipe, and later fetch exact frame N of that file in any order, with colour tags that match the pixels.
- **Not covered:** audio, filters, hardware codecs, alpha, HDR, variable frame rate, open-GOP or damaged files, containers other than MP4, codecs other than libx264, speed, and byte-identical output across machines.
- **Independent of PyAV:** the system `ffmpeg` and `ffprobe` (a separate FFmpeg build), and the BT.709 formula written out in `check.py`. They are checkers, not the subject.
- **Sources and licences:** [PyAV](https://github.com/PyAV-Org/PyAV), BSD-3-Clause per the wheel's `LICENSE.txt`. The bundled libraries are reported by the run. Checked 2026-12-28.
- **Input:** generated in `check.py`; no outside asset.
- **Side effects:** writes only the ignored `output/` in this directory, including its own venv. pip downloads two wheels on the first run.

## Plan, before running

The clip is 100 frames of 320x180 at 30000/1001 fps, libx264, `yuv420p`, 3 B-frames, a keyframe every 48 frames (longer than a second). Each picture carries its own number as eight 40 px black or white blocks, with the inverted number in a second row, so a misread is detected rather than guessed. Eight saturated colour patches fill the top, and a bar moves along the bottom.

| Check | What would make it fail |
| --- | --- |
| 1. ffprobe counts 100 frames, `h264`, `yuv420p`, 320x180, both rates `30000/1001`, all colour tags `bt709`, range `tv`, `moov` before `mdat` | lost frames, a rounded rate, missing tags |
| 2. Every ffprobe timestamp equals exactly N x 1001/30000 s, compared as fractions; keyframes at 0, 48 and 96 only; B-frames present | rounding drift, or a clip too simple to test seeking |
| 3. All 100 frames fetched in shuffled order show their own number | off-by-one or keyframe-only seeking |
| 4. Each fetched frame has the same `yuv420p` bytes as system ffmpeg's decode of frame N, and the same number read from it | a wrong or damaged frame, or a pattern reader that only agrees with itself |
| 5. Trap: "seek, then take the first frame" returns the keyframe at or before N, so exactly 97 of 100 are wrong | seeking being exact after all |
| 6. Trap: leaving out the final `encode()` flush loses tail frames | the encoder flushing itself on close |
| 7. Patch centres in the file are within 2 code values of the BT.709 limited-range formula, and system ffmpeg's RGB is within 4 of the source | wrong matrix or range |
| 8. Trap: a clip tagged BT.709 but converted with PyAV's default is more than 10 away in RGB, and its planes fit BT.601 instead | PyAV choosing the matrix from the tags |
| 9. Wrong input: a clip with frame 40 left out must fail check 3 for exactly N = 40 to 99 (60 frames) | check 3 being unable to fail |
| 10. The bundled FFmpeg's own licence string and configure flags, and whether x264 and x265 ship in the wheel | recorded as facts |

Seek timing, the number of frames lost in check 6 (it depends on encoder threads) and hashes go to `output/`, not `expected/`. Stop and report `partial` if a check fails; do not change a tolerance to pass.

Run `./run.sh --record` once, inspect `output/contact.png`, then `./run.sh`, which must print `pyav-frame-access: OK`.

## Observation, after running

Pass, 2026-12-28, on `vm`: Linux x86_64 (kernel 6.18), Python 3.13.18, PyAV 19.1.0 with bundled FFmpeg 9.1, NumPy 2.5.5; checked with system ffmpeg 6.1.1.

| Check | Observed |
| --- | --- |
| 1, 2 | 100 frames, every field as planned; all 100 timestamps exact; keyframes 0, 48, 96; B-frames present |
| 3, 4 | 100 of 100 shuffled fetches correct, and all 100 byte-identical to system ffmpeg's decode |
| 5 | "seek, then first frame" was wrong for 97 of 100, always the previous keyframe |
| 6 | without the flush, 59 of 100 frames were in the file and nothing raised an error |
| 7 | planes within 0.44 of the BT.709 formula, RGB within 2 of the source |
| 8 | PyAV's default conversion used BT.601: planes within 0.48 of BT.601 but 27.63 from BT.709; RGB up to 40 off |
| 9 | the clip missing frame 40 failed for exactly N = 40 to 99 |
| 10 | see below |

**Licence.** The bundled libavcodec calls itself "LGPL version 3 or later" and has no `--enable-gpl` flag, yet it is configured with `--enable-libx264 --enable-libx265` and the wheel ships both libraries. FFmpeg's own configure refuses that combination; [pyav-ffmpeg's patch](https://github.com/PyAV-Org/pyav-ffmpeg/blob/main/patches/ffmpeg.patch) (read 2026-12-28) moves both off the GPL list. x264 and x265 are GPL projects, so FFmpeg's licence string does not settle the wheel's terms. The wheel carries only PyAV's own `LICENSE.txt` and `AUTHORS.rst`, and no text for the libraries. This is what the files say, not legal advice.

**Inspection.** `output/contact.png` is a 3 by 3 sheet. Left, from PyAV: frames 0, 47 and 48. Middle, from system ffmpeg: frame 71, then the frame naive seeking returns for 71 (it reads 48), then 99. Right: frames 0, 71 and 99 of the mistagged clip, where red leans orange, and green and blue are visibly off beside the other columns. The bits read correctly by eye and the bar moves.

**Changes after the first run.**
- The first run failed "B-frames present": x264 was given 3 B-frames but its adaptive placement chose none for this flat art. The fixture now sets `b_strategy=0` to force them; the check did not change.
- A check was added that `rate=29.97` is refused with an `AttributeError`; a `Fraction` is needed.

**Does not establish** anything under "Not covered" above, or behaviour on macOS, where the wheel is a different build.
