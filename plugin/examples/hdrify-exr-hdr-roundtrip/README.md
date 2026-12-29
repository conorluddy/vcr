# hdrify: EXR, Radiance HDR, gain-map JPEG and JPEG XL against independent codecs

## Intent and scope

- Tool: `hdrify` 2.2.0 and `hdrify-cli` 2.2.0 (npm, MIT, publisher ben3d, repository bhouston/hdrify, published 2026-11-10).
- Claim: hdrify reads and writes OpenEXR, Radiance HDR and gain-map JPEG in plain JavaScript with the right linear values, so a production can convert an HDR environment map or render and get SDR previews from it.
- Judges, none of which share code with hdrify: the OpenEXR 3.5.5 Python wheel; a small RGBE codec in `rgbe.py` written from the Radiance formula `(m + 0.5) * 2^(e - 136)`, itself compared with imagecodecs; Pillow for the JPEG base; the published gain-map formula; imagecodecs 2026.11.11, which bundles libultrahdr 2.0.2 and libjxl 0.13.0; tone-mapping curves written from their published constants in `check.py`.
- Input: `make_inputs.py` draws a 387x261 environment-map-like scene (sky, sun at 5000, ground near 0.005, black patch, primaries, left-to-right alpha ramp, seeded grain). Odd in both directions, asymmetric in both directions, and tall enough for two DWAB chunks. Nothing third-party.
- Excluded: browsers and workers, resize, `hdrify-react`, HDR display, JPEG XL animation and extra channels, separate-file gain maps, speed and memory at production sizes, real camera files, macOS.

## Plan, before running

Written after reading the package source and before the first run, so some failures were expected. `./run.sh` builds the venv, makes inputs, runs `run.ts` (all hdrify calls plus the CLI), then `check.py`.

Checks:

1. **EXR read**: files written by OpenEXR in all ten compressions, half and float. None, RLE, ZIPS, ZIP, PIZ, PXR24, B44 and B44A equal OpenEXR's own read bit for bit; DWAA and DWAB within 0.1 % of `1 + value`. RGBA order, alpha and row order included.
2. **EXR write**: files written by hdrify in all ten compressions, read by OpenEXR. Uncompressed equals the float32 source; the lossless ones equal the source cast to half; B44, B44A, DWAA and DWAB have at most 1.25 times the error of OpenEXR's own encoder. Chunk reading aside, OpenEXR must open every file.
3. **Special values**: with `sanitize: false`, negatives, infinities, NaN and half subnormals survive a read and a write.
4. **Overflow**: a finite 100000 written to a compressed EXR stays finite.
5. **Data window**: a file whose data window starts at (40, 100) returns the right pixels, or an error.
6. **Primaries**: Rec.2020 and P3 files are labelled as such; an ACEScg file is converted, labelled or refused, not called Rec.709.
7. **Layouts**: tiled, multipart and layer-only (`beauty.R`) files raise an error. Luminance/chroma (Y, RY, BY) gives colour or an error.
8. **HDR read**: flat and run-length files by `rgbe.py`: every value within one mantissa step, and the mean ratio to the Radiance formula within 0.1 %.
9. **HDR write**: read by `rgbe.py`: within one mantissa step (1/128 of the brightest channel) for pixels whose brightest channel is at least 0.5, and separately for darker pixels; a file whose first pixel is a dark grey (0.0098) stays readable.
10. **Gain map**: Pillow opens the file as a two-image MPO; the base matches the tone-mapped sRGB source at 35 dB or more; the in-memory gain map and metadata put through the published formula return the source within 3 % median error; hdrify's in-memory decode equals that formula within 0.01 %; from the JPEG, both hdrify and libultrahdr return the source within 5 % median for pixels above 0.01, and the sun peak within 5 %.
11. **Reading someone else's gain map**: hdrify reads a file made by libultrahdr.
12. **Tone mapping**: Reinhard, ACES (Hill fit), Khronos Neutral and AgX at exposures 0.5, 1 and 2, within one 8-bit code of the published curves.
13. **JPEG XL**, the card's open question: float32 lossless written by hdrify equals the source in libjxl; lossless and lossy files written by libjxl read back in hdrify as libjxl reads them.
14. **CLI**: EXR to PNG equals the library's tone map; EXR to HDR and to JPEG succeed.

Controls: the EXR comparison is fed a vertically flipped file, the HDR comparison a red/blue swap, and the tone-map comparison a wrong exposure; each must fail.

Traps that are documented or defensible behaviour (default zeroing, input mutated, half output, exposure, alpha) are pinned as `facts`, not checks. A failing check is recorded as KNOWN FAIL; `run.sh` exits 0 only while the run reproduces `expected/summary.json`.

## Observation

Run 2026-12-28 on `vm`, Linux x86_64, Node, Python 3.13. Result: **partial**, 64 of 78 checks pass, about 17 s once the venv exists. All three controls failed their comparison as they should.

Works: every EXR compression in both directions, both half and float input; special values with `sanitize: false`; Rec.2020 and P3 labels and the Rec.2020 matrix; gain-map JPEG (base 48.3 dB, formula median error 1.2 %, after JPEG 3.4 % in hdrify and 3.1 % in libultrahdr); all four tone curves; JPEG XL in both directions; the CLI.

KNOWN FAIL, by consequence:

- **HDR write loses shadows.** `writeHdr` never writes an exponent below 128, so everything darker than 0.5 is stored in linear steps of 1/255. The scene's ground (about 0.005 to 0.026) keeps 6 distinct colours where the reference writer keeps 5555; median error 7.6 % against 0.2 %. Visible as bands in the last tile of the contact sheet.
- **HDR write can produce an unreadable file.** Scanlines are written flat; a scanline that starts with a grey of 0.0098 is stored as 2, 2, 2, 128, which is the marker for run-length coding. Both the reference reader and hdrify refuse the file.
- **Offset data window.** With the window at (40, 100), the picture comes back 100 rows low, the top 100 rows black and the bottom 100 lost, no error. A window starting at negative coordinates (overscan) throws `Invalid typed array length: 387`.
- **ACEScg is called Rec.709.** The CLI refuses such a file for PNG but writes the JPEG without converting the primaries.
- **100000 becomes infinity** in any compressed EXR (half float), and hdrify then reads it back as 0: the sun turns black. `compression: "none"` keeps it.
- **Luminance/chroma EXR** comes back grey, no error.
- **HDR read is 0.39 % bright** (it divides by 255 where the format divides by 256). Invisible, but it is a bias.
- **libultrahdr files are refused**: hdrify needs the XMP metadata and libultrahdr 2.0.2 writes only ISO 21496-1.
- **DWAA/DWAB read**: 35 of 404028 values differ from OpenEXR by more than 0.1 % (largest 0.86 %); overall distance to the source is the same. Harmless.
- **Half rounding**: exact ties round away from OpenEXR's choice, 15 of 404028 values. Harmless.

Changed after the first run, with the reason:

- Compression reads now pass `sanitize: false`. B44 turns some zeros into tiny negatives, and the default read had zeroed those.
- The lossless write checks (and default JPEG XL) ask for the nearest half; the tie rule is its own check, still failing. DWA reads gained the "as close to the source as OpenEXR" check beside the original one, which stays failed.
- libultrahdr clips linear output at 10000/203, so it is compared with a source clipped there. The first run compared its sun with 5000 and failed for that reason.
- The gain-map JPEG's image index is read directly: Pillow opens Ultra HDR as a plain JPEG on purpose, not as an MPO.
- `small` in `make_inputs.py` is copied: the OpenEXR wheel silently writes wrong pixels from a non-contiguous numpy slice, which first looked like a colour-matrix fault in hdrify.
- Luminance/chroma is full resolution, because the wheel refuses to write subsampled channels. Subsampled files are untested.
- Added: overscan window, ACEScg and offset window through the CLI, 100000 through `none`.

`output/contact.png`, left to right, all Reinhard unless named: source by this fixture's own formula, CLI PNG, JPEG base, gain map, ACES; Khronos Neutral, AgX, the offset-window read (black top), then the scene at 40 times exposure through the reference HDR writer and through hdrify's.

Licences: hdrify, hdrify-icc MIT; buffer, fflate MIT; jpeg-js and ieee754 BSD-3-Clause. `hdrify-cli` also installs sharp (Apache-2.0) with a prebuilt libvips under LGPL-3.0-or-later.
