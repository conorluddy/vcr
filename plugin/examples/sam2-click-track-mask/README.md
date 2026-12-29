# SAM 2 one-click video mask fixture

## Intent and scope

Claim: one positive click on frame 0 lets SAM 2.1 hiera-tiny follow that object through a 24-frame clip, with a mask per frame that matches the generator's exact mask (IoU).

Exclusions: no real footage or people, no still-image predictor, boxes, mask prompts, corrections on later frames, multiple tracked objects, MP4 input, larger checkpoints, CUDA, MPS gating, speed, or matte quality (soft edges, hair, motion blur).

Sources and licences, checked 2026-12-29:

- Code: https://github.com/facebookresearch/sam2 at commit `2b90b9f5ceec907a1c18123530e92e794ad901a4` (2024-12-16), Apache-2.0 (`LICENSE`); `LICENSE_cctorch` (BSD-3-Clause) covers the CUDA-only component, not built here. Source tarball https://codeload.github.com/facebookresearch/sam2/tar.gz/2b90b9f5ceec907a1c18123530e92e794ad901a4, 55,645,345 bytes, SHA-256 `1f2fbfad3ffa38110368abac76c6ef9df9c282a66d5c2807bc94abf4d2fb30f8`. The PyPI package `sam2` is a third party's and is not used.
- Weights: https://dl.fbaipublicfiles.com/segment_anything_2/092824/sam2.1_hiera_tiny.pt, 156,008,466 bytes, SHA-256 `7402e0d864fa82708a20fbd15bc84245c2f26dff0eb43a4b5b93452deb34be69`, Apache-2.0 per the repository README ("model checkpoints").
- Bundled in the tarball and not used: `demo/` and `notebooks/` media (the README names licences for the demo code and its fonts, OFL-1.1, and none specifically for the sample videos and images) and the `sav_dataset/` tools.
- Dependencies: see `requirements.txt`; all BSD, MIT, Apache-2.0, PSF or MPL-2.0 (tqdm) by package metadata.

Environment: macOS arm64, CPU, Python 3.12 venv in `output/venv`. `SAM2_BUILD_CUDA=0`, so the CUDA hole-filling step is absent. Network is needed once (pip, source, weights); `HOME`, `TORCH_HOME`, `HF_HOME` and `XDG_CACHE_HOME` point into `output/`.

Input: `generate.py` draws 384x288 JPEG frames (quality 95, antialiased by 4x supersampling): a three-lobed, rotating, pulsing striped shape on value-noise background. Truth is coverage of 50 % or more. Cases: `clean`; `occlusion` (a textured bar hides up to 64 % of the shape); `distractor` (a second shape with the same colours and texture passes in front, hiding up to 39 %); `leave` (gone for frames 9 to 14, then returns; probe only). The click is the centroid of the frame-0 truth mask.

## Plan, before running

Before this plan the package was built and imported and the generated frames were looked at; the model had not been run.

Command: `./run.sh --record`, then `./run.sh`.

Floors. The shape is about 84 px across with a boundary of about 280 px and an area of about 5600 px, so a 1 px error all round costs about 0.05 IoU. The model decodes a 256x256 mask, one cell being 1.5 x 1.1 px here.

1. `clean_iou`: every frame at least 0.90 (about 2 px all round), mean at least 0.93 (about one mask cell).
2. `occlusion_iou` and `distractor_iou`: every frame at least 0.80, mean at least 0.90 (less visible area per boundary pixel, plus an occluder edge).
3. `distractor_not_taken`: on no frame do more than 10 % of predicted pixels lie on the other shape outside the target.
4. `clean_rerun_masks_identical`: a second process returns the same masks.
5. Negative controls: the same floors must reject the other shape's truth, and truth shifted 10 px.
6. All tracking runs with offline variables and dead proxies, and a download with the same proxies must fail.

A failed check stays in `expected/`, prints `KNOWN FAIL` and makes the evidence partial. Stop if a download exceeds 1 GB.

## Observation, after running

2026-12-29, `MAC-218F58.station`, macOS 26.6 arm64, Apple M3, CPU, Python 3.12.13, torch 2.15.0, torchvision 0.29.2, numpy 2.5.5. **Partial**: `occlusion_iou` is a KNOWN FAIL; the other checks pass.

| Case | Mean IoU | Worst frame |
| --- | --- | --- |
| clean | 0.9938 | 0.9909 (frame 4) |
| distractor | 0.9913 | 0.9763 (frame 12); at most 0.26 % of predicted pixels on the other shape |
| occlusion | 0.5074 | 0.000 (frames 14 to 23) |

- Occlusion: IoU holds at 0.978 or more to frame 10, then 0.751, 0.395, 0.120, 0.0. The bar splits the shape; the mask stays with the trailing piece and shrinks with it. The piece emerging on the other side is never picked up, even when the whole shape is clear of the bar (frames 20 to 23, mask empty). No error is raised.
- A second click on frame 18, added with the first before propagating, gave mean 0.9917, minimum 0.9827 over all 24 frames.
- Leaving the frame did not lose the object: empty masks while absent, IoU at least 0.99 from frame 18.
- Controls: truth shifted 10 px scored mean 0.73 and the other shape's truth 0.0002; both rejected.
- Reruns in a second process gave identical clean masks. Tracking ran with offline variables and dead proxies; `curl` of the weights through them failed.
- `run.sh` passed twice against the final `expected/`, once with everything in `output/` removed except `venv` and `dl`; the venv and downloads had also been rebuilt from an empty `output/` earlier the same day.
- `output/sheet.png` (cyan prediction over white truth) was looked at: outlines coincide in `clean`, `distractor` and `leave`; in `occlusion` only the left piece is outlined, and nothing after the bar.

### Probes (exploratory, not predeclared; `expected/probes.json`)

One probe was reworded after a first recording: it expected an empty mask from untrained weights, and a rebuild returned a non-empty one.

- A click on the background selected 94 % of the frame. A click outside the frame and a negative-only click each returned an empty mask. `ckpt_path=None` (untrained, randomly initialised weights) ran and returned a wrong mask: empty in one run, 29,585 px at IoU 0.13 in another. None raised an error.
- The output is logits. `logits.astype(bool)` selects over 90 % of the frame; use `logits > 0`.
- A PNG among JPEGs is skipped, giving fewer masks than files. Gaps in frame numbers are accepted, so mask index is list position. PNG-only folders and `frame_00000.jpg` names raise.
- `frame_idx=-1` is accepted.
- A one-frame folder and a 383x287 frame worked.

Outside `run.sh`, once: MPS returned the same mask pixels as CPU for `clean` and `occlusion` (0 differing), in about 43 s for both clips against several minutes on a busy CPU. Not gated, so no MPS claim is made.

Does not establish: behaviour on footage, soft edges, motion blur or small objects; other prompts, checkpoints or platforms; speed.
