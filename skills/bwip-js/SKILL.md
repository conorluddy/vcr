---
name: bwip-js
description: Draw QR codes and other barcodes as PNG or SVG with bwip-js in Node. Load when a frame or end card needs a scannable code; use svg for decorative patterns that need not scan.
---

# bwip-js

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Real, scannable codes as files that a scene or compositor places.
- Drawing the code is half the job. Decode it again from the final frame, after any scaling, colour change or encode.
- VCR evidence covers one QR code, 4.11.4, in Node on Linux x86_64, decoded by software. Phone scanning and compressed video are untested.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `toBuffer` (PNG), `toSVG` in Node | [README](https://github.com/metafloor/bwip-js#readme) | tested with `qrcode` |
| 100+ other symbologies | [BWIPP symbologies](https://github.com/bwipp/postscriptbarcode/wiki/Symbologies-Reference) | untested |
| Browser `toCanvas`, React Native, custom drawing | [README](https://github.com/metafloor/bwip-js#readme) | untested |

## Install and doctor
```sh
pnpm add bwip-js@4.11.4
```
Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/bwip-js-qr-roundtrip && ./run.sh
# expect: bwip-js-qr-roundtrip: OK
```

## Recipe: QR code to PNG and SVG
```js
import bwipjs from 'bwip-js/node';
const options = () => ({ bcid: 'qrcode', text: url, eclevel: 'M', scale: 8, padding: 8, backgroundcolor: 'FFFFFF', barcolor: '111111' });
const png = await bwipjs.toBuffer(options());
const svg = bwipjs.toSVG(options());
```
- **Pass a new options object every time.** Calls add scaled padding to the object they receive; with padding 4, the fixture saw a reused one grow from 528 to 976 units.
- **Check the border.** A QR code needs 4 clear modules on every side, and `padding` is not counted in modules: at `scale: 8`, a padding of 4 gave 2 modules and 8 gave 4. A software decoder read the bad one, so decoding alone will not catch it.
- Keep dark-on-light colours. A code placed on artwork still needs its border.
- Place the PNG at whole-number scale, or use the SVG, so module edges stay sharp.
- Decode the finished frame with a separate library such as `jsqr` before delivery.

## Troubleshooting
- The second code is larger than the first: a reused options object (above).
- Import from `bwip-js/node` in Node; the package has separate browser entry points.

## Official docs
- [bwip-js](https://github.com/metafloor/bwip-js)
- [BWIPP options reference](https://github.com/bwipp/postscriptbarcode/wiki)
