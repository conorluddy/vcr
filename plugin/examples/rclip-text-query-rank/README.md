# rclip: text queries rank the right image first

## Intent and scope

- Tool: rclip 5.1.5 (PyPI wheel, native binary), released 2026-12-22.
- Claim: in a folder of 11 simple generated images, each predeclared text query ranks its intended image first.
- Excluded: photographs, video frames, large libraries, ranking below top-1, quality on real
  references, score calibration, interactive UI, previews, URL queries, HEIF/RAW, Linux, Windows.
- Environment: macOS 26.6, arm64, Apple M3. Indexing uses Core ML (rclip's macOS default), queries ONNX Runtime.
- Inputs: invented shapes and words drawn by ImageMagick in `fixture.py`. No photographs.
- Model: OpenCLIP ViT-B-32-256 `datacomp_s34b_b86k`, converted files from
  `huggingface.co/yurijmikhalevich/rclip-models` at commit `17b9d074` (about 959 MB, fetched by rclip).
- Side effects: everything under `output/`. rclip is given a clean environment with `RCLIP_DATADIR`,
  `HOME`, `CFFIXED_USER_HOME` (Core ML caches) and `TMPDIR` inside `output/`.

## Plan, before running

Written after reading the v5.1.5 source (data directory, index, scoring), before rclip had run here.

- Run: `./run.sh` (`--record` writes `expected/checks.json`).
- Checks: top-1 file name equals the generator's intended name for 11 text queries (table in
  `fixture.py`; includes colour-shape swaps such as red square against red circle and blue square) and for
  2 image queries (a redrawn red circle and yellow star kept outside the folder). Limit is all correct,
  because that is the claim. Negative control: the same checker with the expected names rotated by one
  must fail.
- Observations recorded as facts, not judged against the claim: nonsense queries, empty folder, broken and
  non-image files, `--top` above the file count, index after add/replace/delete, `--no-indexing`, an edit
  keeping size and time, two large BMPs that differ only in the middle (the source hashes first MiB and
  last KiB), bare filename as query, negation, a picture of the words "RED CIRCLE".
- Offline: after the model is present every checked call runs with dead proxies; a fresh data directory
  under the same proxies must fail to download.
- Stop: any write into the real home directory, or a download over 1 GB.

Added after the first recorded run (not part of the claim): three absent-subject queries, and scoring
the second BMP against an empty index to show what its true score is.

## Observation, after running

2026-12-29, `MAC-218F58.station`, macOS 26.6 arm64 (Apple M3), rclip 5.1.5, Python 3.12.13 for the venv
and checker, ImageMagick 7.1.2-36. `./run.sh --record`, then `./run.sh` again, then once more after
deleting all of `output/` (new venv, new model download): all OK.

**Result: pass.** 11 of 11 text queries and 2 of 2 image queries ranked the intended file first; the
rotated expectation failed. Correct text scores ran 0.269 to 0.376; the nearest runner-up gap was 0.034
("a red circle": 0.309 against the blue circle's 0.275). The image queries scored 0.930 and 0.947.

Observed, and wrong or surprising without an error:

- Two 1024x1024 BMPs with equal size, first MiB and last KiB share one vector: the blue square got the
  red circle's score (0.187; 0.358 against an empty index). The bad vector was also reused for a copy of
  the square in another folder. Source: `hash_head_and_tail` in `src/index.rs`.
- An edit that keeps size and modification time is not re-read.
- `--no-indexing` lists a deleted file and omits a new one.
- A picture of the words "RED CIRCLE" outranked a red circle for "a red circle" (0.369 against 0.309).
- A bare `01.png` is a text query (top score 0.27); a file query needs `./`.
- Every query returns results. "a green square" (none present) scored 0.291, above the weakest correct
  match. The three nonsense queries stayed at or below 0.207; do not treat that as a threshold.
- Broken files are skipped with a stderr line and exit 0; the `.txt` file is ignored silently.

Behaving as expected: empty folder prints `[]` (exit 0); missing query file exit 1; unknown option and
`--top 0` exit 2; `--top 999` returns all 11; both negation forms returned the blue circle (one case
each; `--subtract` scores are on a much lower scale, 0.075).

Images were inspected on a contact sheet: shapes, words and the BMP pair are as described.

Side effects: the model directory is 959 MB downloaded and about 1.5 GB after rclip compiles the Core ML
model and writes a text-model cache. Core ML wrote `Library/Caches/rclip/` under the redirected home, so
`RCLIP_DATADIR` alone does not keep rclip out of the real home directory. No rclip path appeared under
`~/Library`, `~/.cache` or `~/.local`.

Not established: photographs or real reference material, large folders, ranking beyond these images,
the ONNX indexing path, HEIF/RAW, interactive UI, previews, URL queries, the Homebrew build, Linux, Windows.

## Model files

Downloaded by rclip from `https://huggingface.co/yurijmikhalevich/rclip-models/resolve/17b9d07433aad73f70d338d8a1c7a4cef83887e0/<path>`,
where `M` is `ViT-B-32-256-datacomp_s34b_b86k`. `run.sh` checks the five hashes below that carry weights or vocabulary.

| Path | Bytes | SHA-256 |
|---|---|---|
| `M/textual.onnx` | 254344274 | `ee267cd64f0f77362670ae0140476ed51ee8c5a761d41636e09997f2fdddcacc` |
| `M/visual.onnx` | 351826068 | `3f7e6f94e5a34bc7ee8aba84aec0f963f56974ab405fbcd334c8e1c3f832bd2c` |
| `M/visual.mlpackage/.../weights/weight.bin` | 351476352 | `9103b327578b2ad7ea82e999565b1956ffce85de1f350d6c7a6244d7a62db2ea` |
| `M/visual.mlpackage/.../model.mlmodel` | 152222 | `cba4faede8068da1d0c2a7e56cc9a5af966b2dbcb25c12e40c05ce0da42b7057` |
| `tokenizer/bpe_simple_vocab_16e6.txt.gz` | 1356917 | `924691ac288e54409236115652ad4aa250f48203de50a9e4722a6ecd48d6804a` |

Also fetched: `Manifest.json` (617 bytes), `executorch_debug_handle_mapping.json` (169836) and four
licence and readme texts.

## Licences

- rclip: MIT. The wheel's `THIRD_PARTY_NOTICES.txt` shows it bundles LibRaw 0.22.3 under CDDL-1.0 and
  libjpeg-turbo (BSD-style and IJG); this matters if the binary is redistributed.
- Model repository: MIT (OpenCLIP notice) and MIT for the OpenAI CLIP vocabulary. Its README points to the
  upstream LAION model card, which warns against untested deployment, surveillance and facial recognition.
