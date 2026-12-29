---
name: sam2
description: Carry a per-frame object mask through a short clip from one click with SAM 2.1 tiny on CPU. VCR evidence is partial, on generated shapes, macOS arm64; an occluder that split the object lost it for good.
---

# SAM 2

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Silent failures first; none raised an error:
- **Lost after occlusion.** A bar that split the shape in two left the mask on one piece until it vanished; IoU 0 on frames 14 to 23, even with the shape fully clear again. Inspect every frame; add a click where it reappears (recipe).
- A click on the background masked 94 % of the frame. A click outside the frame or a negative click alone gave an empty mask.
- `ckpt_path=None` (the builder's default) runs untrained weights: a wrong mask, different between runs.
- Returned values are logits: `logits.astype(bool)` selects nearly everything. Use `logits > 0`.
- A PNG among JPEG frames is skipped; gaps in numbering are accepted, so mask `i` is the i-th JPEG, not frame number `i`. `frame_idx=-1` is accepted.

Evidence (384x288, 24 generated frames, one click on frame 0): mean IoU 0.994 clean, 0.991 with a look-alike passing in front; 0.507 with the bar (failed). Leaving the frame and returning was recovered (at least 0.99).

Not validated: footage, people, hair, soft edges, motion blur, boxes, mask prompts, several objects, MP4 input, larger checkpoints, CUDA, MPS. For one still use segment-anything or rembg; if you generate the scene, render alpha instead. Masks are hard-edged: judge the matte on a contrasting backdrop (`FX-MASK-EDGE`).

## Capability map
[Repository README](https://github.com/facebookresearch/sam2).
- **Tested:** `build_sam2_video_predictor`, `init_state` on a JPEG folder, `add_new_points_or_box` with points, `propagate_in_video`.
- **Documented, untested:** boxes, `add_new_mask`, multiple objects, reverse propagation, MP4 input (needs decord), image predictor, automatic mask generator, Hub loading, training.

## Install and doctor
Use the official repository at a pinned commit; the PyPI `sam2` is a third party's. The example's `run.sh` builds `output/venv` with `SAM2_BUILD_CUDA=0` and downloads source and weights (needs PyTorch). `vcr doctor` does not check it.

Code and weights are Apache-2.0 (README). Weights used: `sam2.1_hiera_tiny.pt`, 156,008,466 bytes.

## Smoke test
```sh
examples/sam2-click-track-mask/run.sh
# expect: sam2-click-track-mask: OK  (reproduces the recorded occlusion failure)
```

## Recipe
Frames are JPEGs named `00000.jpg` onwards (`ffmpeg -i in.mp4 -q:v 2 -start_number 0 frames/%05d.jpg`).
```py
predictor = build_sam2_video_predictor("configs/sam2.1/sam2.1_hiera_t.yaml", "sam2.1_hiera_tiny.pt", device="cpu")
state = predictor.init_state(video_path="frames")
predictor.add_new_points_or_box(state, frame_idx=0, obj_id=1, points=[[69, 130]], labels=[1])  # x, y pixels
# after an occlusion, add another click for the same obj_id where the object is back
predictor.add_new_points_or_box(state, frame_idx=18, obj_id=1, points=[[250, 165]], labels=[1])
for index, ids, logits in predictor.propagate_in_video(state, start_frame_idx=0):
    mask = (logits[0, 0] > 0).cpu().numpy()
```
With both clicks the failed clip scored mean 0.992, worst frame 0.983.

## Troubleshooting
- `cannot import name '_C'` warning: expected without CUDA; hole filling is skipped.
- `no images found`: the folder has no `.jpg`/`.jpeg`.

## Official docs
- [Source at the tested commit](https://github.com/facebookresearch/sam2/tree/2b90b9f5ceec907a1c18123530e92e794ad901a4)
