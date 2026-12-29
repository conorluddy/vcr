---
name: depthflow
description: Turn one still plus a supplied depth map into a looping parallax MP4 with DepthFlow from Python, headless and without PyTorch. Load before using it, because 16-bit maps, square maps, 4:3 stills and the plain command line give wrong video without an error.
---

# DepthFlow

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One still, one depth map (white is near), a small looping camera move. For your own shader use `glslviewer` or `three-js`.
- Tested: 1.0.1, Linux x86_64, llvmpipe, 640x360, flat drawn planes. Untested: macOS, GPU, photographs, larger sizes, **every depth model** (`da1`, `da2`, or no map given).
- AGPL-3.0, as is ShaderFlow; ask a person what that means for your pipeline.

## Capability map
| Area | VCR |
| --- | --- |
| Python `DepthScene`, `state` height, steady, isometric, offset, H.264 | tested |
| CLI `state`, `input`, `main` | tested: no motion |
| zoom, dolly, focus, blur, lens, vignette, colour, other codecs | untested ([docs](https://depth.tremeschin.com/)) |

## Install and doctor
```sh
python3 -m venv output/venv
output/venv/bin/pip install -r requirements.txt   # the example's pins, with shaderflow==0.13.0
output/venv/bin/pip install --no-deps depthflow==1.0.1
```
`--no-deps` skips torch, torchvision and transformers, which only depth estimation imports. `vcr doctor` does not probe it.

## Smoke test
```sh
examples/depthflow-parallax-still/run.sh
# expect: depthflow-parallax-still: OK
```
It also prints one KNOWN FAIL (colour tags).

## Wrong without an error
- **16-bit PNG map**: read as flat (llvmpipe); the picture slides as one card. Pass float32 0 to 1.
- **Map of another shape** (a square one for a 16:9 still): fitted by height, so planes tear. Resize it to the still's shape first. Half size in the same shape is fine.
- **Inverted map**: far parts move most. Look at the map: near must be white.
- **Command line only**: nothing moves. Motion needs `update` in Python.
- **No size given**: always 1920x1080; a 4:3 still gets stretched side strips. Pass `width` and `height`.
- **No colour tags**: the pixels are BT.601. Read as BT.709, patches were 10 levels off. Name them (`DELIVERY-COLOR-TAGS`):
```sh
ffmpeg -i loop.mp4 -c copy -bsf:v h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=6 tagged.mp4
```
  That names the file truthfully; a BT.709 master needs a re-encode that converts the matrix (untested).

## Recipe
```python
import math
from attrs import define
from depthflow.scene import DepthScene

@define
class Loop(DepthScene):
    def update(self):
        turn = math.tau * self.time / 2.0  # 2 s loop
        self.state.offset = (0.5 * math.cos(turn), 0.5 * math.sin(turn))

scene = Loop(backend="headless")
scene.state.steady, scene.state.isometric = 0.30, 0.60
scene.input(image="still.png", depth=depth)  # path to an 8-bit map, or a float32 array
scene.main(output="loop.mp4", width=640, height=360, fps=24, time=2.0)
```
- Shift of depth d in half picture heights: `offset * h*(d - s) / (1 - h*s) / (1 - (1 - I)*h*d)`, against the camera (h height, s steady, I isometric). Measured within 0.22 px.
- Depth equal to `steady` stands still; farther parts move with the camera. `steady` 0 pins the background.
- Uncovered strips have no new picture: the edge colour is smeared across, 24.5 px wide here. Keep `offset` and `height` small.
- The loop closed exactly (`MOTION-RHY-004`) and two runs gave equal bytes. See `A11Y-MOTION-PARALLAX`.

## Troubleshooting
- `libEGL.so not loaded`: libEGL is missing or unpacked by hand; set `GLCONTEXT_LINUX_LIBEGL=libEGL.so.1` as `run.sh` does.
- `No module named 'torch'`: no depth map reached `input`.

## Official docs
- https://github.com/BrokenSource/DepthFlow, https://depth.tremeschin.com/
