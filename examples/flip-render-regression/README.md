# Telling a visible defect from render noise with NVIDIA FLIP

## Intent and scope

- **Claim:** as a render-regression gate on 8-bit (LDR) frames, FLIP separates changes built to be visible from changes built not to be, where a count of changed pixels ranks them the wrong way round, and its error map points at the defect.
- **Independent of FLIP:** every defect is drawn by `scene.py`, so its place and strength are known. The changed-pixel count and largest channel difference come from NumPy on the 8-bit frames. One score is compared with a value NVIDIA publishes for its own images.
- **Not covered:** agreement with human viewers (none took part; "visible" here means built to be large and coherent), photographs, video or temporal noise, other thresholds or viewing distances as recommendations, HDR beyond one side check, the C++ and CUDA tools, other systems. This is one synthetic 640x360 frame.
- **Sources and licences:** [NVlabs/flip](https://github.com/NVlabs/flip), BSD-3-Clause (the wheel's `licenses/LICENSE`). NVIDIA's `reference.png`, `test.png` and `correct_ldrflip_cpp.png` are downloaded at commit `b475eb4` (the v1.7 commit), checked by SHA-256 and kept in the ignored `output/`. Checked 2026-12-28.
- **Environment:** Linux x86_64 cloud VM, CPU only.
- **Side effects:** writes only the ignored `output/`; needs PyPI and raw.githubusercontent.com on the first run.

## Plan, before running

Python 3.12 or newer in `output/venv` from the pinned `requirements.txt`; `check.py` does the rest. All scores use the default viewing setting, about 67 pixels per degree (ppd), unless stated.

The frame has a card, a small disc and a panel. Harmless changes: one-level dither on every channel, and Gaussian noise with a standard deviation of 2 levels. Defects, each at four strengths: the card shifted 1, 2, 4, 8 px; the disc (radius 8 px) faded 25, 50, 75, 100%; the panel's red raised and blue lowered by 5, 10, 20, 40 levels. The "small but visible" version of each is 2 px, 100% and 20 levels.

Checks, with thresholds fixed before the first run on these frames:

1. Identical frames: map and mean are exactly 0.
2. Gate: with the limit set at a map maximum of 0.15, both harmless changes pass and all three small defects fail; the weakest defect's maximum is at least twice the strongest harmless one. The changed-pixel count says the opposite: over 90% of pixels for the harmless changes, under 5% for each defect.
3. Strength: the map's mean rises strictly over the four strengths of each defect.
4. Place: for each small defect the hottest pixel is within 2 px of the known box, and at least 95% of the total error is within 10 px of it.
5. Same pixels, same size of change: the panel raised by 12 levels, against a one-pixel checkerboard of +12 and -12 on the same panel. Changed-pixel count and largest and mean absolute difference must be equal; FLIP's maximum for the raised panel must be at least twice the checkerboard's. No per-pixel threshold can separate this pair.
6. The mean hides small defects: the missing disc has a lower mean than the noise, but a higher maximum.
7. Swapping reference and test gives the same LDR map to 1e-6.
8. Viewing setting: the returned ppd is the one asked for, and the checkerboard's maximum falls from 33.5 to 67 to 134 ppd.
9. Published value: NVIDIA's pair gives a mean of 0.159691, as in the v1.7 commit's `src/tests/test.py`, and at most 0.01% of pixels differ from its published map.
10. Command line: the documented file name is written, the printed mean equals the API's to 6 decimals, the greyscale map equals the API's to one 8-bit level, and the exit code is 0 although the frames differ.
11. HDR side check: identical input scores 0; pinning the exposures that FLIP chose reproduces the map exactly; swapping the arguments changes the exposures it chooses.
12. A repeat gives the same map.

Traps, recorded as observed behaviour (all but the frames were probed before this plan, in a scratch directory):

- A: arrays in 0-255 instead of 0-1 are accepted and score 0 for a visible defect.
- B: RGBA arrays are accepted and give a different, wrong score.
- C: `vc` in Python is distance, width in pixels, width in metres. The command line's order (metres, then pixels) is accepted and gives a ppd near 0.
- D: a misspelt parameter key is ignored, and the default is used.
- E: the returned mean is summed in 32-bit floats, so on a 3840x2160 frame it is more than 1% from the map's own mean. Fixed upstream on 2026-10-12, after 1.7.

Controls that must fail, run every time: the gate fed 0-255 arrays, and the place check given a box mirrored to the other side of the frame.

NVIDIA's pair (check 9) was also scored once before this plan was written, so that check is a confirmation, not a prediction.

Stop conditions: no wheel for the interpreter, or a download whose hash differs. Run `./run.sh --record` once, inspect `output/contact.png`, then `./run.sh`, which must print `flip-render-regression: OK`.

## Observation, after running

Pass, 2026-12-28, on `vm`: flip-evaluator 1.7, NumPy 2.5.5, Pillow 13.0.0, Python 3.12.3. Every check held on the first run, with no threshold or check changed. All five traps behaved as described, and both controls failed as they must. Measurements go to `output/measured.json`.

| Change | Pixels changed | Largest channel difference | FLIP max | FLIP mean |
| --- | --- | --- | --- | --- |
| Dither, one level | 100% | 1 | 0.048 | 0.01349 |
| Noise, sigma 2 | 99.2% | 10 | 0.086 | 0.02237 |
| Card shifted 2 px | 0.34% | 193 | 0.882 | 0.01076 |
| Disc missing | 0.09% | 201 | 0.989 | 0.00149 |
| Panel colour, 20 levels | 3.1% | 20 | 0.276 | 0.00901 |
| Panel raised 12 levels | 3.1% | 12 | 0.229 | 0.00629 |
| Panel checkerboard, 12 levels | 3.1% | 12 | 0.040 | 0.00082 |

- **Where FLIP earned its place:** the last two rows. Every per-pixel figure is equal, and FLIP's maxima differ 5.8 times. For the first five rows alone, a plain limit on the largest channel difference (between 10 and 20 levels) would also have worked.
- **Where the gate stops:** the faintest colour change, 5 levels, peaked at 0.0996. That passes the 0.15 limit and is close to the noise at 0.086, so the limit is specific to this frame and noise level.
- **Mean and percentile:** by mean, every small defect ranked below both harmless changes. The missing disc's 99th percentile was 0, because it touches too few pixels. Only the maximum caught it.
- **Place:** hottest pixels at (250, 122), (463, 97) and (410, 215), each inside its defect; all the error lay within 10 px of the box.
- **Viewing setting:** the checkerboard's maximum was 0.121, 0.040 and 0.027 at 33.5, 67 and 134 ppd. The missing disc stayed near 0.99.
- **NVIDIA's pair:** mean 0.159691 as published; 1 of 2,073,600 map pixels differed.
- **Traps:** 0-255 arrays scored exactly 0 for all five changes, missing disc included. RGBA arrays put the hottest pixel at (192, 138) instead of on the disc. `vc` in the command line's order gave 0.000002 ppd. At 3840x2160 the API mean was 0.1259 against 0.1311 for the map itself, 4.0% low.
- **HDR side check:** FLIP chose 5 exposures from -1.72 to 3.19; swapped, 4 from -1.31 to 2.60.

Inspected `output/contact.png` (frame, changed pixels, FLIP map). The dither and noise frames show no visible change at this size; their changed-pixel masks are white and their maps almost black. The shifted card's map shows its two vertical edges and the ends of the text bars; the missing disc is one bright spot; the panel is a flat purple block. The raised panel is clearly lit and the checkerboard's map is almost black, although their masks are identical.

Time: about 30 s on a shared four-core machine once installed, 80 s from a clean `output/`.

**Does not establish:** that the scores match what people see, a limit to reuse elsewhere, or behaviour on photographs, video, macOS or the C++ and CUDA builds. Revisit when a release after 1.7 ships: trap E should then disappear, and check 9's value should become 0.159693.
