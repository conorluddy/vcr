---
name: iccdev
description: Embed an ICC profile in a PNG or JPEG still, check the profile with iccDumpProfile, and extract it unchanged, using the iccDEV command-line tools. Load when a delivered still must carry a named profile or a supplied profile looks suspect.
---

# iccDEV

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Use it to put a profile in a finished still (`DELIVERY-STILL-SRGB`), prove which bytes are in there, and check a supplied profile.
- It tags; it does not convert. Embedding a wide-gamut profile in sRGB artwork changes how it looks.
- Tested: 2.4.2.6 on Linux x86_64, RGB matrix profiles, small synthetic stills. Evidence is partial: the validator warned about a correct P3 profile and passed a wrong white point.
- Untested: macOS, CMYK, grey, v5, TIFF, HEIF, DeviceLinks.

## Silent failures, worst first
- **`iccDumpProfile -v` exits 0 for bad profiles.** Of 12 broken ones, 5 gave 255 and 7 gave 0. Without `-v`, 11 gave 0. Read the text.
- **`iccJpegDump` embeds anything.** A text file went in with a success message and exit 0. Validate first.
- **"Valid" means well formed, not right.** An sRGB profile with red and green primaries swapped is `Profile is valid`. So is one with a D65 media white point. Convert a test patch as well.
- **`iccPngDump in.png out.icc` exits 0 with no file when there is no profile**, and leaves an old `out.icc` in place. Delete it first, then check it exists.
- **Forgetting `--output` in `iccJpegDump` extracts instead**: `out.jpg` became the old profile, exit 0.
- **`iccPngDump` dropped a cICP chunk without a message** (libpng 1.6.43).
- **`iccApplyToLink` `.cube` files have red and blue swapped.** Do not use them.

## Capability map
- Tested: `iccDumpProfile -v`, `iccPngDump` and `iccJpegDump` (embed, replace, extract), `iccApplyToLink` for the `.cube` fault only.
- Documented, untested: DeviceLinks, `iccApplyProfiles` (TIFF), `iccRoundTrip`, `iccTiffDump`, XML and JSON conversion ([tool list](https://github.com/InternationalColorConsortium/iccDEV/tree/v2.4.2.6/Tools/CmdLine)).

## Install and doctor
```text
brew install iccdev      # macOS, untested here
iccPngDump --version
vcr doctor
```
On Linux the example's `run.sh` builds four tools from the pinned source. It needs a C++ compiler, cmake and the libpng and zlib headers.

## Smoke test
```text
vcr example create iccdev-embed-validate
cd examples/iccdev-embed-validate && ./run.sh
# expect: iccdev-embed-validate: OK
```
It prints two `KNOWN FAIL` lines before OK; both are the validator limits above.

## Recipes
```text
iccDumpProfile -v p.icc | grep -E '^(Profile |Error!|NonCompliant!|Warning!)'
iccPngDump in.png --write-icc p.icc --output out.png
iccJpegDump in.jpg --write-icc p.icc --output out.jpg
rm -f back.icc; iccPngDump out.png back.icc; cmp p.icc back.icc
```
- Reject a profile on any `Error!` or `NonCompliant!` line (caught 10 of 12), and read each `Warning!`: a D65 header illuminant gave only a warning.
- `Negative Z value!` on the red colorant is normal for Display P3.
- PNG samples (8 and 16 bit) and JPEG image data stayed identical. pHYs, tEXt and eXIf were kept. An older profile was replaced.
- gAMA and cHRM are kept too, so they can still describe the old colour space.
- The PNG profile name is always `icc`; the real name is inside the profile.

## Troubleshooting
- `iccPngDump` exits 1 and writes nothing: libpng refused the profile, or the PNG is animated.
- cmake stops at TIFF, or fails with `ENABLE_INSTALL_RIM=OFF`: copy the flags in `run.sh`.

## Official docs
- [iccPngDump](https://github.com/InternationalColorConsortium/iccDEV/blob/v2.4.2.6/Tools/CmdLine/IccPngDump/Readme.md)
- [Source, tag v2.4.2.6](https://github.com/InternationalColorConsortium/iccDEV/tree/v2.4.2.6)
