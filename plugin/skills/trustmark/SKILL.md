---
name: trustmark
description: Hide a short ID in image pixels and read it back with Adobe TrustMark in Python. Load before marking stills; `detected` can be true on unmarked images and long or non-ASCII payloads are altered without error.
---

# TrustMark

## Use cases and limits
Silent wrong answers (0.9.2, model Q, CPU; none raised):
- **Unmarked images report `detected=True`**: 4 of 200 clean, 8 of 200 half-size JPEGs, payload garbage, schema 3 or 2. Accept only `version == 1` (the default `BCH_5`) **and** a payload in your own issued list.
- **A mark can be absent right after `encode`**: one striped image of 6 decoded `('', False, -1)` and was visibly wavy. Decode every output and look at it.
- Text over 8 characters is cut and corrupted: `ID-000421234` reads `ID-000420`, detected.
- Non-ASCII is mangled: `Café-€1` reads `Cafi-,1`. Outer spaces are stripped.
- `use_ECC=False` reports detected for any image.
- With no weights and no network the constructor prints an error and returns a model of `None`.
- Over 2:1 only the centre square is marked (2400x480: columns 960 to 1439); the left half carries nothing.

For a signed, readable record use c2patool; this is a pointer that outlives metadata, not authentication. Evidence is generated images only: no photos, platform re-encoders or video.

Seen on one 1024x768 noise image: read after 50% size with JPEG q75, q50 and q20, at 25% size, after 5% and 20% centre crops and mirroring. Lost at 5 degrees rotation, and at 90 degrees unless `decode(..., ROTATION=True)`. Flat grey and white carried it, flat black and 64 px did not. RGBA and greyscale raise `RuntimeError`: convert to RGB and keep alpha yourself.

## Capability map
[Python API](https://github.com/adobe/trustmark/tree/main/python): `encode`, `decode`, `schemaCapacity` (exercised); `remove_watermark`, box detector (`DETECTFIRST`), binary mode (untested). Variants Q (tested), P (only that it does not read a Q mark), B, C. Error correction: 40, 61 (default), 68, 75 bits; the decoder reads the schema from the image.

## Install and doctor
`python3.12 -m venv .venv && .venv/bin/pip install trustmark==0.9.2` (brings PyTorch, about 1.2 GB with the fixture's output). `vcr doctor` does not check it.

Weights download from `cai-watermark.adobe.net` on first use, into the package's `models/` folder, checked by MD5 only before download. Pin SHA-256 as the example does. Code and models are MIT per the upstream README.

## Smoke test
```text
cd examples/trustmark-payload-survival && ./run.sh
# expect: five KNOWN FAIL lines, then trustmark-payload-survival: OK
```

## Recipe
```python
from PIL import Image
from trustmark import TrustMark
tm = TrustMark(verbose=False, device="cpu", model_type="Q", loadRemover=False)
payload = "ID-00042"                      # at most 8 ASCII characters
assert payload.isascii() and len(payload) <= 8 and payload == payload.strip()
out = tm.encode(Image.open("in.png").convert("RGB"), payload)
out.save("out.png")
secret, found, version = tm.decode(Image.open("out.png").convert("RGB"))
assert found and version == 1 and secret == payload
```
Decode again after your real delivery encode.

## Troubleshooting
- `Error downloading model file` printed, yet the constructor returned: that model is `None`. Restore the network and construct again.
- Visible ripple: it shows on flat areas and stripes. `WM_STRENGTH` below 1 is untested here.

## Official docs
https://github.com/adobe/trustmark
