# drawbot-variable-title

## Intent and scope
- Tool: DrawBot 3.132 as a Python module, commit `b07456f9f57d90ebacdde1566ca0af9f875792b1` (master, 2026-12-02), installed from git into `output/venv` (Python 3.12).
- Claim: a multi-page script animates a variable-font title, one page per frame, with `wght` and `wdth` set as a function of the frame, and the glyph outlines and advances DrawBot produces are those of the requested axis location.
- Excluded: quality of design, OpenType features, CFF2, real-world fonts, more than these two axes, PDF/SVG content, GIF/MP4 as deliverables (only probed), other OS or CPU. CoreText rasterisation can differ across macOS versions, so no pixel hash is recorded.
- Licences (read 2026-12-29): DrawBot `license.txt` is BSD with two conditions. The installed package also carries prebuilt x86_64 `ffmpeg` (3.2, built `--enable-gpl --enable-version3`, so GPL), `gifsicle` (GPL-2), `potrace` and `mkbitmap` (GPL), none covered by that file. pyobjc, fonttools, booleanOperations, pyclipper: MIT; pillow: MIT-CMU; packaging: Apache-2.0 or BSD-2; uharfbuzz (check only): Apache-2.0.
- Input: no third-party font. `makefont.py` builds an original variable TrueType font (glyphs `L O T I D E` and space, 1000 units/em, `wght` 100-900 with an `avar` bend, `wdth` 75-125) with fontTools. The title `LO TIDE` is invented.
- Network: first run installs from GitHub and PyPI. Writes only under this directory's `output/`. Delete `output/` to clean up.

## Plan, before running
Run: `./run.sh` (`--record` rewrites `expected/`). Frame `f` of 9: `t = f/8`, `wght = 100 + 800t`, `wdth = 125 - 50t`. Page 960x320 pt, title at 200 pt.

Predeclared checks (`check.py`):
1. Nine pages, each 960x320.
2. At each frame's location, each title glyph from DrawBot (`BezierPath.text(FormattedString)` at 1000 pt, so 1 pt = 1 font unit) has the same contour and segment structure as HarfBuzz (`uharfbuzz` draw funcs) and every coordinate is within 1.0 unit. Reason: variation deltas are fractional and either side may round to a whole unit (at most 0.5) with 2.14 fixed-point location error well below that.
3. Each glyph advance (`FormattedString` `textSize`) is within 1.0 unit of HarfBuzz, same reason.
4. `saveImage(..., multipage=True)` writes nine PNGs, each 960x320 (read by `sips`), and the ink box of each is within 2 px per edge of the box HarfBuzz predicts (1 px antialiasing each side plus rounding).
5. All nine PNGs differ and ink width and ink area change from first to last.
6. Two separate processes give the same facts and the same decoded pixels.
7. Negative control: the same outline comparison against the next frame's location must fail.

Probes (`probes.py`) record what DrawBot does with: out-of-range and unknown axes, a missing font, axes on a static font, `fontVariations()` before `BezierPath.text`, state across `newPage`, `saveImage` without `multipage`, fractional page sizes, GIF frame durations and varying MP4 durations. They are observations kept in `expected/`, not pass criteria.

Stop: `blocked` if the pinned install or headless `import drawBot` fails; `fail` if the outlines do not follow the axes. A failed check stays and is recorded as `KNOWN FAIL`.

## Observation, after running
2026-12-29, `MAC-218F58.station`, macOS 26 (Darwin 25.6.0), Apple M3, Python 3.12.13. `./run.sh --record`, then `./run.sh` OK, including once from a deleted `output/`.

- All six checks true. 63 of 63 glyph comparisons matched HarfBuzz: largest outline difference 0.006 unit, largest advance difference 0.5 unit, largest ink box difference 1.24 px. Ink width fell from 660 to 419 px over the nine frames.
- Negative control: against the next frame's location only 9 of 63 matched (up to 386 units) and checks 2, 3 and 4 were false.
- Seen (`output/sheet.png`, frames 1, 3, 5, 7, 9): `LO TIDE` goes from hairline extended to black condensed; no clipping or missing glyph. In frame 9 the counters are nearly closed, which follows from this fixture font's masters.
- Probes (`expected/probes.json`): warnings are off by default, so clamped axes, a misspelt axis, a missing font (LucidaGrande is used) and axes on a static font all pass silently, and `fontVariations()` echoes the requested value, not the one drawn. Enabling `drawBot.misc.warnings.shouldShowWarnings` reports the missing font and unknown axis; nothing was printed for clamping or the static font. The probe's record of the warning lines was corrected after the first `--record` (it had truncated a line), and a control that 100, 400 and 900 differ was added; no check or limit changed.
- MP4 and GIF use the bundled x86_64 binaries; they ran here with Rosetta present. Without Rosetta is untested.

Result: **pass** for the claim. It does not show behaviour with a real-world or CFF2 font, PDF/SVG content, or other macOS versions.
