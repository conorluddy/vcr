---
name: proper-pixel-art
description: Recover one clean pixel per cell from enlarged, blurred or JPEG-damaged pixel art, or a short GIF or MP4 of it, with the proper-pixel-art Python CLI (ppa). VCR evidence is partial, 2.0.0 on Linux x86_64; it returns wrong grids without a warning.
---

# proper-pixel-art

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- **It never says the grid is wrong.** Compare the output size with the size you expect and look at it enlarged. Wrong sizes are near misses: 50x34 for 48x32.
- Exact on whole-number enlargements with cells of 6 px or more, also when blurred, JPEG-coded or cropped (x12). A sprite with large flat areas failed on fractional, noisy and uneven input.
- True size known? A nearest-neighbour resize got more cells right overall (20859 against 19734), but keeps noise in the colours.
- Silent damage: clean 20x26 art became 8x8; a smooth gradient became 73x56; two colours of equal grey became 1x1; single pixels among 2x2 blocks vanished. Cells under 5 px are unreliable.
- New sprites: `pixelbolt`.

## Capability map
[README](https://github.com/KennethJAllen/proper-pixel-art#usage)
- Tested: stills, `-c`, `-s`, `-t`, `-w`, `-u`, `merge_distance`, GIF and MP4 clips.
- Untested: `--config` files, `--intermediate-dir`, other mesh settings, `ppa web`.

## Install and doctor
```sh
python3 -m venv venv && venv/bin/pip install proper-pixel-art==2.0.0
venv/bin/ppa --version
# expect: ppa 2.0.0
```
A project dependency; `vcr doctor` does not check it. The PyAV wheel bundles GPL libx264 and libx265: mind that when redistributing.

## Smoke test
```sh
examples/proper-pixel-art-grid/run.sh | tail -n 1
# expect: proper-pixel-art-grid: OK
```
OK means the recorded result repeated, 11 known failures included.

## Stills
```sh
ppa in.png -o out.png        # one pixel per cell
ppa in.png -o big.png -s 5   # exact 5x5 blocks
```
- Keep the default colours. After JPEG, `-c 16` left no colour of a 9-colour sprite within 16 units; the default kept all 9. With transparency, allow one extra in `-c`.
- The default merges close shades: greys 5 levels apart went from 8 to 4. Set `colors.dominant.merge_distance` to 0 to keep them.
- `-t` clears every cell of the border colour, also inside the drawing. Partial alpha becomes on or off.
- Wrong size: `-u 4` helped sharp fractional upscales and ruined soft or noisy ones. Giving the nominal `-w` did not beat the default.

## Clips
- One grid and palette served all frames: no unchanging cell flickered in GIF or MP4 at `-s 8`. With each frame recovered alone, 15 of 289 did.
- MP4 to GIF folded a held pose (48 frames to 36) and ran 1930 ms for 2000.
- MP4 at x1 smears colour and pads odd sizes (25x19 to 26x20). Use `-s 8`; x2 still varied slightly.
- MP4 output has one frame rate; it warns when GIF delays vary.
- `-o x.png` is refused. For PNG frames use the parts below (not exported at the package root); all 48 frames were right:

```python
from proper_pixel_art.video import FramePipeline, compute_video_mesh
# frames: RGBA PIL images; sample: 8 spread over the clip
mesh, factor = compute_video_mesh(sample)
pipe = FramePipeline(mesh, factor, frames[0].size, sample)
small = [pipe.process(f) for f in frames]
```

## Determinism
A second process gave identical stills, GIF and MP4 files. There is no seed to set.

## Troubleshooting
- `ValueError: Unsupported output format 'png'`: clip input; see Clips.
- `No module named 'gradio'`: `ppa web` needs the `web` extra (untested).

## Official docs
- [Changelog](https://github.com/KennethJAllen/proper-pixel-art/blob/main/CHANGELOG.md), [2.0.0 on PyPI](https://pypi.org/project/proper-pixel-art/2.0.0/)
