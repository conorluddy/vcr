---
name: natron
description: "Unproven in VCR: Natron is a node compositor with a headless renderer; development is active again and arm64 macOS builds exist only as weekly pre-releases, none tested. Prefer blender-background's compositor, mlt-melt or ffmpeg for compositing today."
---

# Natron (unproven)

Written from official docs only. No VCR fixture has run it; every command is documentation-only, untested in VCR.

## Status
Candidate, untested. Reassessed 2026-12-30 from GitHub: development is active again (at least 100 commits on `RB-2.6` since October 2026) and the `natron-weekly` pre-release carries arm64 macOS dmgs, newest 2026-12-29. Upstream describes those as "not releases". The last stable release is 2.5.0 (2022-11-26) and the Homebrew cask is still disabled. The 2026-10-26 assessment that called the project stalled is superseded.

Next step: with the person's go-ahead, download one weekly arm64 build, check it opens under Gatekeeper, and run a fixture with `NatronRenderer`.

## Use cases and limits
- Open-source node compositor. `NatronRenderer` renders a `.ntp` project headlessly; Reader and Writer files and frame ranges can be overridden from the command line; Python can build graphs.
- Stable builds (2.5.0 and the 2.5.1 pre-releases) are x86_64 only on macOS. arm64 builds exist as weekly pre-releases of the 2.6 branch; none has been downloaded or run. Docs read were 2.3.15, not 2.6.
- Not seek-driven web capture: it consumes image sequences or video and writes image sequences or video.

## Prefer instead
- `skills/blender-background/SKILL.md` for node compositing on arm64.
- `skills/mlt-melt/SKILL.md` for layered timeline composition.
- `skills/ffmpeg/SKILL.md` for filtergraph overlays and merges.
- `skills/imagemagick/SKILL.md`, `skills/libvips/SKILL.md` for single-pass layer ops; `skills/openimageio-oiiotool/SKILL.md`, `skills/opencolorio/SKILL.md` for image ops and colour.

## Install route
No supported route is recorded: the Homebrew cask `natron` 2.5.0 is disabled (Gatekeeper, 2026-09-01) and `install.macos` was removed. The only arm64 macOS builds are the weekly pre-release dmgs on GitHub (`natron-weekly`), about 180 to 250 MB each. Check: `NatronRenderer --version`. Review Gatekeeper and provenance before installing; not done here.

## Surface (2.3.15 execution docs, unverified in VCR)
- `NatronRenderer [options] project.ntp` renders without a GUI.
- A writer option naming a Writer node with optional output path and frame range (believed `-w`; confirm syntax in the docs).
- Python script execution and a Python API for building node graphs.

## Recipe (documentation-only, untested in VCR)
```text
NatronRenderer -w Write1 out/frame_####.png 1-90 project.ntp
```
Flag spelling is unverified; read the execution page before running.

## Licence
GPL-2.0; community-maintained, no arm64 macOS build published. OpenFX plugins carry their own licences.

## Official docs
- https://natron.readthedocs.io/en/v2.3.15/devel/natronexecution.html
- https://github.com/NatronGitHub/Natron/releases
