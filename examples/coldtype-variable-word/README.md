# Animate a word's font weight and tracking per frame with Coldtype, headless

## Intent and scope

- **Tool:** Coldtype 0.13.11 (PyPI `coldtype`, which installs `coldtype-core` of the same version).
- **Claim:** on a machine with no display, a Python script gives a word's variable-font weight and tracking per frame, and Coldtype writes one SVG per frame whose outlines and spacing are right for that weight. Each frame depends only on its number.
- **Not covered:** Coldtype's own PNG and PDF output (it needs skia-python, see Observation), the viewer window, MP4 or GIF export, rich text, colour fonts, gradients beyond one trap, right-to-left text, fonts other than Inter, the width axis, speed, and macOS.
- **Independent of Coldtype:** fontTools' instancer makes a static font at each weight and its `glyf`, `hmtx` and `GPOS` tables are read directly. Coldtype shapes with HarfBuzz, so HarfBuzz is not used as the judge. FreeType (through Pillow) draws the original variable font for the pixel check. resvg rasterises Coldtype's SVG; it is a consumer, not the subject.
- **Font:** Inter variable, latin subset, weight 100 to 900, from npm `@fontsource-variable/inter` 6.0.1, OFL-1.1 per the tarball's `LICENSE`. Downloaded into `output/` and checked by sha512; not committed.
- **Side effects:** writes only `output/`, with `HOME` pointed there because the CLI creates `~/.coldtype`. The CLI also runs a temporary copy of the script in the system temp directory, and leaves it behind if killed; `check.py` points `TMPDIR` into `output/`.

## Plan, before running

Written after reading the package source and trying the commands by hand, and before the first run of this fixture.

The scene is "Waveform" at 160 px on 960x240, 25 frames. Weight goes from 100 to 900 and tracking from 120 to 0 font units, both linear in the frame number.

| Check | What would make it fail |
| --- | --- |
| 1. Every outline point of all 25 frames is within 1 font unit of fontTools' static instance at weight 100 + 800 i/24 | wrong axis value, ignored `avar` table, wrong glyph |
| 2. Each step from one glyph to the next is within 1 font unit of advance + kerning + tracking read from the instance, and the word does contain kerned pairs | wrong advances, missing kerning, tracking in another unit |
| 3. In the SVG files every point is within 0.25 px of the position worked out from the instance | export rounding or flipping errors |
| 4. resvg's picture of the SVG overlaps FreeType's picture of the variable font by more than 0.98 (intersection over union of coverage), five frames | right numbers, wrong picture |
| 5. Wrong inputs: the instance one frame later must fail check 1; kerning switched off in Coldtype must fail check 2; FreeType three frames later must fall below 0.98 | checks 1, 2 and 4 being unable to fail |
| 6. Frames in shuffled order, in a second process, and from the CLI all give the same SVG bytes | hidden state, random ids |
| 7. The CLI with `-nv 1 -a -of DIR` writes 25 files and exits 0 by itself | a viewer, or a watcher that never exits |
| 8. CLI traps: `-nv` without a value is refused; without `-a` it writes one frame and keeps running; a script that raises on frame 5 still exits 0 with 24 files; a script that cannot load exits 0 with none; the plain Python API exits 1 for the first | Coldtype behaving better than its source reads |
| 9. Without skia-python the default PNG route writes SVG files and exits 0; `-r svg` alone writes SVG text into `.png` files; `-s 2` does nothing to SVG | as above |
| 10. Silent wrong input: `wght=700` gives 900, because values are 0 to 1; a misspelt axis is ignored; a missing font given as a string becomes Coldtype's bundled Recursive; a character the font lacks becomes `.notdef` | an error being raised |
| 11. `tu=100` adds 100 font units (of 2048), not 100/1000 of the font size as the docstring says | tracking following the docstring |
| 12. The same gradient frame exported twice as SVG differs in bytes | stable gradient ids |
| 13. `potracer` is installed with `coldtype`; which GPL packages `import coldtype` loads, with and without Skia present | recorded as facts |

For check 9, and for the Skia half of 13, Skia is hidden or replaced by a stand-in, so the answer does not depend on the machine. Whether the real skia-python imports here goes to `output/`, with measurements and hashes. Stop and report `partial` if a check fails; do not change a tolerance to pass.

Run `./run.sh --record` once, inspect `output/contact.png`, then `./run.sh`, which must print `coldtype-variable-word: OK`.

## Observation, after running

**Partial**, 2026-12-28, on `vm`: Linux x86_64 (kernel 6.18), no display, Python 3.13.18, Coldtype 0.13.11, fontTools 4.68.0, uharfbuzz 0.57.0, resvg_py 0.6.0, Pillow 13.0.0. Twelve of thirteen checks pass. Check 4 fails on one of its five frames, and the same shortfall appears with Coldtype taken out of the comparison.

| Check | Observed |
| --- | --- |
| 1 | 25 of 25 frames; largest outline error 0.021 font units |
| 2 | 25 of 25 frames; every step exact, including kerning such as -104 units for "Wa" |
| 3 | 25 of 25 files; largest error 0.0505 px, which is the export rounding to 0.1 px |
| 4 | KNOWN FAIL on frame 0 (weight 100): 0.968. The others are 0.989, 0.991, 0.993 and 0.994 |
| 5 | one frame late: 24 of 24 rejected, by at least 20 units; kerning off: 25 of 25 rejected, by 104 units; three frames late: 4 of 4 rejected, at most 0.822 |
| 6 | 25 of 25 shuffled frames, the second process and all 25 CLI files byte-identical |
| 7 | exit 0, 25 files, no window |
| 8 | `-nv` alone: exit 2. Without `-a`: one file, still running after 12 s. Raising script: exit 0, 24 files. Script that cannot load: exit 0, none. Python API: exit 1 |
| 9 | exit 0 with `.svg` files; exit 0 with SVG text in `.png` files; `-s 2` left all 25 files unchanged |
| 10 | all four silent, as planned. `Font("/no/such/font.ttf")` does raise |
| 11 | 100 font units, which is 48.8 thousandths of the size for this 2048-unit font |
| 12 | different bytes; identical once the ids are removed |
| 13 | see Licences |

**Check 4.** At weight 100 the strokes are about 3 px wide, so nearly every inked pixel is an edge, and two rasterisers disagree about edges. fontTools' own outlines through resvg score 0.969 on the same frame. Rasterising Coldtype's SVG at 8 times the size and averaging down gives 0.981. The error is therefore in the comparison and not in Coldtype's outlines, but the threshold was set in advance and stays.

**Skia.** `skia-python` 144.1 is installed with Coldtype but does not import on this machine: `ImportError: libEGL.so.1: cannot open shared object file: No such file or directory`. Tried by hand, 144.0.post1, 138.0 and 87.9 fail the same way. So Coldtype's PNG and PDF output, its image effects and the potrace effect could not be run. Everything above works without it.

**The viewer.** Tried by hand: `-a` with neither `-nv 1` nor `-cpu` stops with `glfw.init() failed` on a machine with no display; either flag avoids it.

**Licences.** What the files say, not legal advice.
- `coldtype` installs `potracer` (GPLv2+), `easing-functions` (GPL 3.0) and `exrex` (AGPLv3+), by their package metadata.
- `import coldtype` loads `easing_functions`, always, and does not load `potrace` or `exrex`. In the source only two of Coldtype's own tools import `exrex`.
- The CLI loads `potrace` at start-up when Skia is importable, whether or not the effect is used. This was seen with a stand-in for Skia.
- `python-bidi` (LGPL) is loaded too.
- Neither Coldtype wheel carries a licence file or licence metadata. Apache-2.0 comes from the repository.
- The `coldtype-core` wheel includes `ObviouslyVariableNoordzij_e.ttf`, whose name table says "OH no Type Company, LLC. All rights reserved." Do not use the bundled demo fonts without checking their terms.

**Inspection.** `output/contact.png` shows frames 0, 5, 10, 14, 19 and 24 in blue with fontTools' outline in orange. The word goes from hairline to Black, the outline sits on the edge of every letter, and kerning stays tight under the W. The orange lines inside W, e, f and m are overlapping contours in the font itself; they are invisible in a solid fill but would show with a stroke.

**Changes after the first run.**
- Check 4 first drew FreeType at 1x and scored 0.845 to 0.975, failing all five frames: Pillow places and hints glyphs on whole pixels. FreeType is now drawn at 8 times the size and averaged down. The threshold did not change.
- The two comparisons that locate the check 4 error were added afterwards, and are measurements rather than checks.

**Does not establish** anything under "Not covered". Only one font was used, so other units per em, CFF outlines and multi-axis fonts are untested.
