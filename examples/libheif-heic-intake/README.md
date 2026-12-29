# libheif HEIC intake

## Intent and scope

- **Tool**: `libheif` 1.23.7 (tag dated 2026-10-26), its command-line tools `heif-dec` and `heif-enc`.
- **Job and claim**: a supplied HEIC photo becomes a PNG or JPEG that a scene can use with one `heif-dec` command: right way up, right colours, nothing dropped without notice.
- **No real phone photo was tested.** Every input is made here to look like a phone file in structure (grid, `irot`, Exif orientation, Display P3 profile, thumbnail, depth). Files from real phones can differ.
- **Excluded**: encoding quality, speed, AVIF, image sequences, Live Photos, gain maps, TIFF, WebP and Y4M output, premultiplied alpha, the C library, macOS and Windows, builds other than the one below.
- **Built from source** by `build.sh` into ignored `output/build` (pinned URL and SHA-256 each, two jobs, nothing installed):

| Source | Role | Licence read from its files |
| --- | --- | --- |
| libheif 1.23.7 | the tool | library LGPL-3.0, command-line tools MIT |
| libde265 1.1.3 | HEVC decoder | LGPL-3.0 (its sample programs MIT) |
| x265 4.1 | HEVC encoder, 8 and 10 bit | **GPL-2.0 or later**, or a commercial licence |
| libjpeg-turbo 3.2.2 | JPEG output | IJG and BSD-3-Clause |
| libpng 1.6.59 | PNG output | PNG Reference Library License 2 |

  zlib comes from the system. Decoding needs only libde265; leaving x265 out avoids the GPL part. HEVC may need patent licences whatever the code licence says: ask before shipping HEIC files or an HEVC codec.
- **Inputs**: a 192x128 picture of 96 flat 16-pixel cells, all different but for a white letter F, so any turn, mirror or shift shows. `heic.py` writes the HEIC boxes itself. The HEVC data comes from the system FFmpeg's libx265 in lossless mode and is decoded back by FFmpeg's own HEVC decoder to confirm the planes before use. libheif therefore reads files it did not write.
- **Judges**: the known input planes; the BT.601 formula; Pillow 13 for orientation (`exif_transpose`) and LittleCMS for colour; libavif (inside Pillow) for which `irot` and `imir` values match each Exif orientation; FFmpeg for 16-bit PNG. The BT.601 weights and the Display P3 and sRGB constants were typed from memory.

## Plan, before running

`./run.sh --record`, then `./run.sh`. The checks below were written after reading `heif_dec.cc` and before any run. Cell colours are compared away from cell edges, so chroma smoothing does not matter. Tolerances are in 8-bit steps.

1. `orientation_pixels`: for Exif orientations 1 to 8, with the matching `irot` and `imir`, the PNG equals the picture turned by Pillow, within 1.
2. `orientation_not_applied_twice`: Pillow's `exif_transpose` on each PNG and JPEG changes nothing.
3. `jpeg_colours`: the eight JPEGs match within 5.
4. `icc_kept`: the Display P3 profile is byte-identical in PNG and JPEG.
5. `p3_to_srgb`: converting the PNG through that profile gives the sRGB colours from the formula, within 3.
6. `nclx_p3_png` and `nclx_p3_jpeg`: for a file that states Display P3 only by `nclx` numbers, the output either says so or is converted to sRGB.
7. `ten_bit_png`: a 10-bit ramp keeps all 1024 levels, exactly.
8. `hdr_png_tagged`: a BT.2020 PQ file gives a PNG tagged as such.
9. `limited_range`: a file whose only colour note is limited range inside the HEVC stream has the right colours, within 2.
10. `alpha_png`: alpha is exact and colour within 1. `alpha_jpeg_white`: with `--transparency-composition-mode white` the JPEG is blended on white, within 5.
11. `phone_like`: a 3x2 grid cropped to 180x120, with `irot`, Exif orientation 6, profile, thumbnail and depth, comes out as one upright 120x180 picture within 1.
12. `depth_with_aux`: `--with-aux` also writes the depth image, upright and within 1.
13. `multi_all_written`: three pictures in one file give three correct files.
14. `heif_enc_roundtrip`: `heif-enc -L` with 64-pixel tiles, alpha, profile and thumbnail, then `heif-dec`, returns every pixel and the profile.
15. `truncated_fails`: the phone-like file cut at ten lengths always gives a non-zero exit and no picture.
16. `damage_reported`: with bytes overwritten inside one tile, `heif-dec` exits non-zero or prints a warning.
17. `failed_write_fails`: an output path that cannot be written gives a non-zero exit.
18. `wrong_inputs_caught`: a file with the wrong `irot`, one with no profile and one with its alpha link removed must fail checks 1, 4 and 10.

Recorded without a pass or fail, because there is no single right answer: Exif orientation with no `irot`; the default JPEG of a transparent file; JPEG from 10-bit and PQ files; which names a multi-picture file gets; what is said about depth without `--with-aux`; the exit code for an unknown option.

Stop if the source build fails or the FFmpeg decode does not return the input planes.

## Observation, after running

- 2026-12-29, host `vm`, Linux x86_64, libheif 1.23.7 with the versions above, zlib 1.3, FFmpeg 6.1.1, Pillow 13.0.0 (libavif 1.4.2, LittleCMS 2.19), Python 3.13.
- **Result: partial, 13 of 20 checks pass.** `expected/facts.json` holds the facts; `output/measured.json` holds the distances.
- **Passed**: all eight orientations (worst cell 0.54 in PNG, 0.5 in JPEG) with Exif orientation reset to 1, so nothing turns twice; the profile byte for byte; managed conversion to sRGB (worst 2.15, against 91 when the profile is ignored); limited range (1.45); alpha; the phone-like grid (0.54); depth with `--with-aux` (0); three pictures; the `heif-enc` round trip.
- **KNOWN FAIL**:
  - `nclx_p3_png`, `nclx_p3_jpeg`: Display P3 values come out with no profile and no tag, exit 0, no message. The colours look dull in a viewer that assumes sRGB.
  - `hdr_png_tagged`: the PQ picture becomes a 16-bit PNG with no tag. libpng 1.6.59 can write the `cICP` tag and `heif-dec` is linked to it, but a debugger showed the call is never reached. From reading the source, the YCbCr to RGB step seems to drop the `nclx` numbers.
  - `ten_bit_png`: all 1024 levels are there and evenly spaced, but white is 65472 of 65535.
  - `truncated_fails`: at 25 and 50 % of the phone-like file, exit 0, warnings, and a picture with a flat green block or blocks for the missing tiles. With `-s`, both exit 1. From 75 % on the picture is right and nothing is said, but the Exif is gone.
  - `damage_reported`: 64 overwritten bytes in one tile give a visibly broken tile, exit 0 and no message, with or without `-s`.
  - `failed_write_fails`: "could not write image" on stderr, exit 0, for PNG and JPEG.
- **Recorded**: Exif orientation 6 with no `irot` is not turned, and the output says orientation 1, so the hint is lost; `--with-exif` writes a side file that still says 6; a transparent file becomes a JPEG with a checkerboard drawn in; 10-bit and PQ files become 8-bit JPEG silently, PQ with no profile; three pictures become `name-1.png` to `name-3.png` and `name.png` is never written, with no word on which is primary (`heif-info` shows it); depth is not mentioned without `--with-aux`; an unknown option prints the help and exits 0.
- **Changed after the first run**:
  - The first run stopped at once because the fixture's own ICC header was one step off the D50 white point. With the system's libpng 1.6.43 that left a 0-byte PNG and exit 0; the JPEG was fine. The header was fixed and the bad one kept as the `odd-profile` input. libpng 1.6.59 accepts it, so the recorded fact shows a normal file.
  - The first complete run used libpng 1.6.43. libpng was then pinned to 1.6.59 to give the `cICP` tag a fair chance; the same checks failed.
  - `limited_range` first failed at 2.44 against 2. The reference was wrong: it was the colour before rounding to limited range, not what the rounded planes stand for. The reference was corrected and the tolerance left alone.
  - Added as recorded facts only: `-s`, per-cut picture and Exif state, 16-bit white, the Exif side file, `heif-info`, `odd-profile`.
- **Wrong inputs**: the wrong `irot` gives an error of 223 where the limit is 1; the file with no profile and the one with the alpha link removed are both caught.
- **Looked at** `output/contact.png`: the F turns and mirrors as named in the eight orientation tiles, the phone tile is upright, the default JPEG of the transparent file shows a grey and white checkerboard, the damaged tile is smeared, and the half file has a solid green area.
- System FFmpeg 6.1.1 cannot open these HEIC files at all, so it judged only the HEVC data and the PNGs. No second HEIC reader checked the files as a whole.
- **Not established**: real phone photos, gain maps, premultiplied alpha, `clap` crops, 4:2:2, very large files, other builds, macOS.
- The first run builds the tool; on a busy 4-core machine that took 12 to 20 minutes at two jobs. Later runs take about 4 seconds.
