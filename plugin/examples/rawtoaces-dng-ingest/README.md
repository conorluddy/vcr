# rawtoaces DNG ingest

## Intent and scope

- **Tool**: `rawtoaces` 2.3.0 (tag v2.3.0, commit `7bc9840`, 2026-11-19), Apache-2.0, with `rawtoaces-data` v1.1.0 (commit `5cfa537`), the version that tag pins.
- **Job and claim**: one `rawtoaces` command turns a camera RAW into a scene-linear ACES2065-1 EXR whose colours, exposure, orientation and crop are the ones the RAW states, ready to use as a plate.
- **No real camera file is judged.** The RAW files are small DNGs written here by `dng.py`, so the right answer is known. Real files add noise, lens shading, compression and maker notes that these do not have.
- **Excluded**: lens correction (built without lensfun), Python and C++ interfaces, demosaic quality, noise, compressed or vendor RAW formats, X-Trans, macOS and Windows, speed.
- **Built from source** by `build.sh` into ignored `output/`: source and data by commit hash from GitHub, libraries from conda-forge by `env.lock` (checksummed, solved to exclude anything newer than 2026-12-22). System g++, cmake and ninja do the build. There is no PyPI wheel and no conda-forge package.

### Colour maths

A patch is a colour XYZ under the scene white W, with W at Y = 1. The camera is a 3x3 matrix CM (the DNG ColorMatrix), scaled so that the largest channel of CM·W is 1.

- Raw fraction = CM · XYZ / 6, code = black + fraction · (white level - black). A patch that should be ACES 1.0 therefore sits at 1/6 of the sensor range, which is where the default `--headroom 6` puts it.
- AsShotNeutral = CM · W.
- Expected ACES = (XYZ to AP0) · Bradford(W to the ACES white) · XYZ · headroom / 6.

The judge takes the AP0 matrix, the Bradford adaptation, blackbody and daylight colours, the CIE 1931 observer and the ColorChecker reflectances from the `colour-science` package, not from rawtoaces. The main plate uses the ACES white itself as W, so its answer does not depend on the adaptation. The CM values are invented.

## Plan, before running

`./run.sh --record`, then `./run.sh`. Written after reading `main.cpp` and `image_converter.cpp` and before any conversion. "Default" means no option but `--data-dir` and `--output-dir`. A patch is the mean of the middle 16x16 of 48x48 pixels. "Matches" means every channel within 1 % or 0.002. EXRs are read by the OpenEXR Python package.

1. `header`: AP0 chromaticities, `acesImageContainerFlag` 1, no compression, half float, channels R, G, B.
2. `patches`: default, 24 patches match, and no other colour enters the display window.
3. `linearity`: the neutral steps keep their ratios to white within 0.5 %.
4. `headroom_is_gain`: `--headroom 1` and `--scale 2` multiply the default by 1/6 and 2.
5. `two_matrices`: a DNG with two matrices (illuminant A and D65) shot under 4000 K matches.
6. `steady_exposure_default`: raising one patch to 85 % of the sensor range leaves the other 23 as they were.
7. `steady_exposure_threshold0`: the same with `--adjust-maximum-threshold 0`.
8. `highlight_default`: a red patch below sensor saturation in every channel matches, though its red times the white balance gain is above 1.
9. `highlight_mode1`: the same with `--highlight-mode 1`.
10. `clipped_white`: a patch at the sensor limit is neutral at 6.0.
11. `baseline_exposure`: a DNG with BaselineExposure +1 comes out twice as bright, as the DNG specification asks.
12. `orientation`: DNG orientations 1, 3, 6 and 8 come out upright and the EXR says 1 or nothing.
13. `crop_soft`: default display window is the DNG default crop, data window the active area. `crop_hard`: both are the crop.
14. `crop_orientation`: a hard crop of an orientation 6 file is the right 192x288 pixels.
15. `wb_custom`: a DNG with a wrong AsShotNeutral matches with `--wb-method custom` and the right multipliers.
16. `wb_box`: the same file with `--wb-method box` on a grey patch gives neutral greys within 1 %.
17. `spectral`: raw values computed from the published sensitivities of a listed camera, 24 ColorChecker reflectances and D55 come out with `--wb-method illuminant --illuminant D55` at mean delta E 2000 of at most 2 and worst 5, greys neutral within 1 %.
18. `spectral_auto`: the same with the default command and only AsShotNeutral to go on.
19. `fallback_is_said`: an unlisted camera, and a listed one with no data folder, use the DNG matrix and say so on stderr. `spectral_refuses`: with `--mat-method spectral` both exit non-zero and write nothing.
20. `truncated_fails`: a DNG cut at 25, 50, 75 and 95 % exits non-zero with no EXR. `not_raw_fails`: text named `.dng` and text named `.txt`. `missing_fails`: a path that does not exist, alone and beside a good file. `failed_write_fails`: an output that cannot be written.
21. `overwrite`: a second run exits non-zero and leaves the EXR alone; `--overwrite` replaces it.
22. `repeatable`: two runs give identical pixels.
23. `wrong_inputs_caught`: a DNG with another colour matrix, one with another neutral and one exposed 5 % brighter all fail check 2.

Recorded without a pass or fail: mirrored orientations; where a relative `--output-dir` goes; what happens to the good files after a bad one; two inputs with the same base name; values past the half-float limit; a listed camera's DNG whose own matrix differs from the spectral answer; `--illuminant 3200K` on the D55 file; the two camera files shipped in rawtoaces' own test folder.

Stop if the build fails or no DNG decodes.

## Observation, after running

- 2026-12-29, host `vm`, Linux x86_64, rawtoaces 2.3.0 with OpenImageIO 3.2.3.0, LibRaw 0.22.3, Ceres 2.2.0, g++ 13.3.0; Python 3.13, OpenEXR 3.5.5, colour-science 0.4.7.
- **Result: partial, 22 of 30 checks pass.** `expected/facts.json` holds the facts; `output/measured.json` holds the distances.
- **Passed**: the 24 patches of the main plate (worst error 0.19 of the limit, 0.0005 absolute), two matrices at 4000 K (0.21), grey ratios, all four orientations, both crops, custom white balance, the container header, clipped white at exactly 6.0. The spectral route gave mean delta E 0.81 and worst 2.16, and the default command found D55 by itself from the neutral. All four truncated files, a full disk and an existing output were refused with exit 1.
- **KNOWN FAIL**:
  - `steady_exposure_default`: with one patch at 85 % of the sensor range every other patch came out 1.18 times brighter, with no message. LibRaw takes the brightest pixel as white when it lies between 75 and 100 % of the white level, so exposure can jump between frames of one shot. `--adjust-maximum-threshold 0` stops it.
  - `highlight_default`: the red patch came out 4.65 instead of 6.66. White balance gains push it over 1 and it is cut, though the sensor had not clipped.
  - `highlight_mode1`: nothing is cut, but the whole picture is 0.47 times as bright (smallest gain over largest). Adding `--headroom` 6 x largest gain / smallest gain gives the formula everywhere (`highlight_recipe`), except that clipped white turns from 6, 6, 6 into 10.9, 5.4, 9.2: pink.
  - `baseline_exposure`: +1 EV changes nothing. The source reads the tag and never uses it.
  - `wb_box`: crash, exit -11 (segmentation fault), no EXR, no message. So does `--wb-method illuminant` with `--mat-method metadata`. From the source, the DNG matrix step reads a neutral that these methods never set.
  - `not_raw_fails`: `.txt` input prints the help and exits 0. (Text named `.dng` exits 1.) `missing_fails`: a path that does not exist exits 0, alone or beside a good file; stderr says "File or directory not found".
  - `surround_stays_out`: the outermost pixel inside the crop takes colour from outside it, up to 3.4 against 1.0. It is one pixel deep, as expected of demosaicing across a hard step, and harsher here than in a photograph.
- **Recorded**:
  - A relative `--output-dir` is made beside the input file, not in the current folder.
  - A bad file ends the batch: the good file after it was not converted (exit 1).
  - `twin.dng` and `twin.DNG` share one output name: exit 1, or with `--overwrite` one silently replaces the other.
  - `--headroom 100000` writes infinities, exit 0, no message.
  - A listed camera's DNG is converted by the spectral data; its own ColorMatrix is ignored. With the data folder missing the same command uses the DNG matrix, warns on stderr and exits 0.
  - `--illuminant 3200K` on the D55 file is accepted: mean delta E 14.6.
  - The four mirrored orientations are right too.
- **Camera files**: rawtoaces' test folder holds a Nikon D200 NEF and a Blackmagic cinema DNG. They come with an Apache-2.0 repository and no notice of their own, and are fetched with the source, not committed. Both convert with exit 0; the NEF looks like a natural daylight street. Their true colours are unknown, so this shows that they decode and no more.
- **Changed after the first run** (19 of 28):
  - `linearity` failed at 0.6 % on the darkest grey. The reference was wrong: 0.03 is about 79 code values here, so rounding the DNG to whole codes alone moves it that far. The judge now compares with the codes the DNG holds; the limit is unchanged (worst now 0.17 %).
  - `patches` had two parts, and failed on the edge part only. That part is now `surround_stays_out`, still a failure.
  - Added: `highlight_recipe`, the crash with an illuminant, the depth of the edge leak. The camera files are converted once, by the default command.
- **Wrong inputs**: against a limit of 1, another matrix scored 10.5, another neutral 60.8 and 5 % more exposure 5.1.
- **Looked at** `output/contact.png`: the default chart and the formula look the same but for thin coloured lines at the outer edge; the orientation 2 and 6 charts are upright; the clipped red patch is salmon; the spectral chart matches its formula by eye.
- **Not established**: real camera colour accuracy, sensitivity data quality (the spectral test uses rawtoaces' own table for the camera, so only the solver is judged), ForwardMatrix, CameraCalibration, AnalogBalance, black level per channel, box white balance with spectral data, `--mat-method Adobe`, other compression, reading the EXR in another program.
- **Licences**: rawtoaces and its data Apache-2.0, except the CIE 1931 table (CC-BY-4.0). LibRaw LGPL-2.1. The conda-forge OpenImageIO pulls in FFmpeg (GPL-2.0 or later) with x264 and x265, and Ceres pulls in GPL parts of SuiteSparse: fine to run, look again before shipping the binaries.
- First build about 2 minutes at two jobs and 1.3 GB in `output/`; later runs 40 seconds, 70 with three cores kept busy.
