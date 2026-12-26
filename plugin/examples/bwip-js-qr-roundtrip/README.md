# QR code drawn by bwip-js and read back

## Intent and scope

- **Claim:** bwip-js draws a QR code that an independent decoder reads back exactly, as PNG and as SVG, the same way every time.
- **Not covered:** the other barcode types, decoding the SVG, scanning by a phone, codes over moving or busy backgrounds, and survival of video compression.
- **Sources and licences:** [bwip-js](https://github.com/metafloor/bwip-js), MIT; [jsQR](https://github.com/cozmo/jsQR), Apache-2.0, checks the result. Checked 2026-12-26.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04, kernel 6.18), Node 22.24.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- Encode an example.com link at error level M, scale 8, padding 8.
- Checks: PNG size; a light border of at least the 4 modules QR codes need; jsQR decodes the PNG to the exact text; PNG pixels and SVG text repeat identically with fresh options; record whether a call changes the options object.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `bwip-js-qr-roundtrip: OK`.

## Observation, after running

Pass, 2026-12-26, on `vm`. bwip-js 4.11.4, jsQR 1.4.0. PNG 592x592, border exactly 4 modules, decoded exactly.

Deviations: padding was 4 at first. Padding is not counted in modules, and at this scale it gave a border of 2, half of what is required; the software decoder read it anyway. It is now 8, with a check.

Also, the first run reused one options object and the repeats differed (at padding 4, the SVG was 976 units wide instead of 528). `toSVG` adds scaled padding fields to the object it is given, so a second call scales them again. The fixture now passes a fresh object each time and records that the object changes. Inspected the PNG: a clean code with an even border.
