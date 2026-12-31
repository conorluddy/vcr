---
name: resvg
description: Rasterise static SVG to PNG deterministically with the resvg CLI. Use for title cards, logos and any SVG source that must become a bitmap frame before FFmpeg; for SVG with animation, script or heavy filters use `playwright` (browser capture), and for editable vector authoring see `svg`.
---

# resvg


`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`. Run it from the workspace (the directory holding `vcr.json`).
## Use cases and limits
- Static SVG to PNG at any size with correct anti-aliasing and alpha. Deterministic output for a given resvg version.
- No animation, no scripting, no CSS beyond presentation attributes and inline styles. Animated SVG goes through browser capture instead.
- Fonts resolve from the system; embed outlines or ship font files to make renders portable. Font files, licences and the manifest travel with the project (TYPO-FONT-SHIP; `vcr rules info TYPO-FONT-SHIP`), and family count and synthesised styles follow TYPO-FONTS. The fixture's SVG text is not shown to exercise either rule.
- Output is PNG, a lossless format, which suits text-heavy stills (TYPO-STILL-FORMAT). Scaling a composited text layer afterwards softens it (TYPO-RASTER-SCALE); set the size at rasterisation instead (`--width`), not downstream.
- Neighbours: `svgo` to optimise the SVG first, `graphviz`, `mermaid-cli` and `satori` as SVG sources, `playwright` for anything animated.

## Capability map
The documented command-line surface exposes input/output plus sizing (`--width`, `--height`, `--zoom`), background, font discovery/selection, and rendering controls such as `--dpi`, `--query-all`, and `--skip-system-fonts`; see the [resvg CLI documentation](https://github.com/linebender/resvg#command-line-interface) and the [versioned 0.47.0 release](https://github.com/linebender/resvg/tree/v0.47.0). The Rust `resvg`/`usvg` crates are a separate programmatic surface and are not covered by this CLI guide.

VCR evidence covers one static SVG rasterized to PNG at a requested width, with a retained hash and media metadata check. Other sizing, font, background and rendering options, SVG feature classes, and Rust APIs remain untested in VCR; documented availability does not mean validated VCR support.

## Install and doctor
```text
brew install resvg
resvg --version   # expect: 0.47.x
```
Validated: 0.47.0 on macOS arm64 only (2026-10-26), see `examples/native-svg`. Homebrew now offers a newer release (0.49.0); other versions and other operating systems are untested.

## Smoke test
```text
vcr example create native-svg && examples/native-svg/run.sh
# expect: native-svg: OK  (PNG hash and ffprobe metadata match expected/)
```
Evidence command `examples/native-svg/run.sh`: `title-card.svg` rasterised at `--width 1080` and looped into a 3 s MP4 with FFmpeg; the PNG hash and ffprobe metadata match `expected/`. Hashes are version-specific.

## Recipes
Only `--width` is exercised by the fixture; the other flags below are documented by upstream for 0.47.0 and untested in VCR.
```text
resvg --width 1080 title-card.svg title-card.png          # scale by width, keeps aspect
resvg --zoom 2 icon.svg icon@2x.png                        # scale factor
resvg --background '#111410' card.svg card-opaque.png      # flatten alpha
resvg --list-fonts                                         # what font names will resolve
```

## Troubleshooting
- Text renders in a fallback face: the `font-family` is not installed; use `--use-font-file` or convert text to paths in the source.
- Output hash changed after an upgrade: expected; re-record `expected/` and note the version in validation evidence.

## Official docs
https://github.com/linebender/resvg
