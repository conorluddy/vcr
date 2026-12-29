---
name: rclip
description: Use rclip to find images in a local folder by a text description or an example image, as JSON. VCR evidence passed for rclip 5.1.5 on generated shapes and words only, macOS arm64.
---

# rclip

## Use cases and limits
Silent wrong answers first (all seen in the fixture, exit 0):
- **Large uncompressed files can get another image's vector.** Change detection hashes only the first MiB and last KiB plus size. Two BMPs differing only in the middle scored the same (0.187; true score 0.358), also when one was copied to another folder. Prefer PNG or JPEG; to recover, use a new `RCLIP_DATADIR`.
- An edit keeping size and modification time is not re-read.
- `--no-indexing` lists deleted files and misses new ones.
- Written words beat the thing: a picture of "RED CIRCLE" outranked a red circle.
- Every query returns results. "a green square" with none present scored 0.291, above a correct match at 0.269. No score threshold; open the files.
- `rclip 01.png` is a **text** query. File queries need `./`, `../`, `/` or `~/`.
- A broken image is skipped with only a stderr line.

Passed: 11 of 11 text queries and 2 of 2 image queries ranked the intended generated image first. Not tested: photographs, real references, large folders, HEIF/RAW, previews, the interactive UI. Stills only; extract video frames first. Neighbours: openverse-api for new images, odiff to compare frames.

## Capability map
[README](https://github.com/yurijmikhalevich/rclip/tree/v5.1.5#readme), `rclip --help`.
- **Tested:** text and image-file queries, `--json`, `--top`, `--subtract`, `--no-indexing`, `--index-only` (model warm-up).
- **Untested:** `--add` and multipliers, `--exclude`, URL queries, `--preview`, `--interactive`, `-f`, `-0`.

## Install and doctor
The fixture used a venv wheel (no dependencies), not Homebrew:
```sh
python3.12 -m venv output/venv && output/venv/bin/pip install rclip==5.1.5
output/venv/bin/rclip --version
```
`vcr doctor` does not check it. The first run downloads about 959 MB (OpenCLIP ViT-B/32, MIT; see its model card for use limits) and uses about 1.5 GB on disk. The binary bundles LibRaw (CDDL-1.0).

## Smoke test
```sh
examples/rclip-text-query-rank/run.sh
# expect: rclip-text-query-rank: OK
```
Needs `python3.12` and `magick`.

## Recipe: search without touching the home directory
By default the index and model go to `~/Library/Application Support/rclip`. `RCLIP_DATADIR` moves those, but Core ML also writes a cache under the home directory, so redirect that too:
```sh
S="$PWD/output"; mkdir -p "$S/home"
cd path/to/images
RCLIP_DATADIR="$S/data" HOME="$S/home" CFFIXED_USER_HOME="$S/home" \
  "$S/venv/bin/rclip" --json --top 5 "a red circle"
```
It searches the current directory and subdirectories. Output is `[{"score","filepath"}]`, absolute paths. An image query excludes that same file. After the download, text and image queries ran with dead proxies.

## Troubleshooting
- Empty folder: `[]`, exit 0.
- Missing query file: exit 1. Unknown option or `--top 0`: exit 2.
- Scores are comparable only within one query; `--subtract` gave a much lower scale (0.075).

## Official docs
- [rclip 5.1.5](https://github.com/yurijmikhalevich/rclip/tree/v5.1.5)
- [Model files and notices](https://huggingface.co/yurijmikhalevich/rclip-models)
