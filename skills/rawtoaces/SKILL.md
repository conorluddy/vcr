---
name: rawtoaces
description: Convert camera RAW to a scene-linear ACES2065-1 EXR plate with the rawtoaces CLI. Load before running it, because its defaults can shift exposure between frames and cut coloured highlights, and a missing input exits 0.
---

# rawtoaces

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Partial evidence: 22 of 30 checks, 2.3.0 on Linux x86_64, on generated DNGs. **No real camera's colours were judged.** For a finished picture use rawtherapee-cli.

Silent failures seen:
- **Exposure depends on the picture.** If the brightest pixel is at 75 to 100 % of the sensor range it becomes white: one patch at 85 % made the rest 1.18 times brighter. Always pass `--adjust-maximum-threshold 0`.
- **Coloured highlights are cut** once white balance gains push them over 1, though the sensor did not clip (4.65 instead of 6.66).
- **BaselineExposure in a DNG is ignored.** Multiply `--scale` by 2^EV yourself.
- **Exit 0 for a missing path or an unknown extension.** Check that each EXR exists.
- **Crash (exit 139), no message**: `--wb-method box` or `illuminant` with a DNG's own matrix. Measure a grey and use `custom`.
- **Matrix choice**: `auto` uses spectral data for a listed camera and ignores the DNG matrix. Without the data folder it uses the DNG matrix, warns on stderr, exits 0. Name the method.

## Capability map
- White balance `metadata`, `custom`, `illuminant`: tested. `box`: crash with a DNG matrix, otherwise untested.
- Matrix `auto`, `spectral`, `metadata`: tested. `Adobe`, `custom`: untested.
- Crop `soft`, `hard`; `--headroom`, `--scale`, `--highlight-mode 1`: tested.
- Lens correction, denoise, demosaic choice, Python and C++: untested. [User guide](https://github.com/AcademySoftwareFoundation/rawtoaces/blob/v2.3.0/src/docs/user_guide.rst).

## Install and doctor
`brew install rawtoaces` is unverified. There is no PyPI wheel; the fixture's `build.sh` builds 2.3.0 on Linux. `rawtoaces --list-cameras` exits 1 when the spectral data is missing. `vcr doctor` does not check it.

## Smoke test
```sh
vcr example create rawtoaces-dng-ingest
cd examples/rawtoaces-dng-ingest && ./run.sh   # first run builds, about 2 minutes
# expect: 22 of 30 checks pass
# expect: rawtoaces-dng-ingest: OK
```

## Recipe
```sh
rawtoaces --mat-method metadata --adjust-maximum-threshold 0 --crop-mode hard \
  --output-dir "$PWD/plates" --create-dirs shot.dng   # plates/shot_aces.exr
```
- **Exposure**: `--headroom` (6) is plain gain. ACES 1.0 is 1/6 of the sensor range; clipped white is 6.0. Keep one value for a whole shot.
- **Keep highlights**: `--highlight-mode 1 --headroom H`, H = 6 x largest / smallest white balance gain (1 / AsShotNeutral). Values then matched, but clipped white turned pink.
- **Crop**: the default `soft` keeps the full sensor area and marks the crop as display window. Use `hard` for programs that ignore it.
- **Orientation** is applied. Do not rotate again.
- **Spectral**: `--mat-method spectral` refuses unlisted cameras (exit 1). A wrong `--illuminant` is accepted (mean delta E 14.6).
- **Paths**: a relative `--output-dir` is made beside the input. One bad file stops the batch. Existing outputs need `--overwrite`.
- The EXR is AP0, half float, uncompressed. Convert with opencolorio (untested here) and state the space and tone map: `FX-LUT-SPACE`, `LIGHT-TONEMAP-EXPLICIT`.

## Troubleshooting
- "Falling back to metadata matrix method": camera not listed, or data not found (`--data-dir`, `RAWTOACES_DATA_PATH`).
- Infinite pixels: values past 65504 overflow half float without a message.

## Official docs
[Releases](https://github.com/AcademySoftwareFoundation/rawtoaces/releases), [spectral data](https://github.com/AcademySoftwareFoundation/rawtoaces-data)
