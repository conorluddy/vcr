---
name: seizurecheck
description: Gate a finished video on flash limits with the seizurecheck CLI, one pass or fail per named guideline (WCAG 2.3.1, BT.1702, Ofcom and others). Load before using its exit code as a delivery gate, because the colour encoding, transparency and default rule sets change verdicts without an error.
---

# seizurecheck

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

**A pass is no medical guarantee** and no broadcaster's certificate. A person still reviews. Never play or embed a failing clip.

## Use cases and limits
- Machine evidence for `A11Y-FLASH-GENERAL`, `A11Y-FLASH-RED` and, except under WCAG and Trace, `A11Y-PATTERN-STRIPES`. For per-frame data in Python: `iris-pse-detection`, which passed six failing cases that this tool caught.
- **Near the 10% step the MP4 can flip the verdict.** Grey 0 and 90 fails as RGB frames and passes as BT.709 H.264; 177 and 194 does the reverse. Check a lossless RGB file of the frames and the MP4, and stop if either fails.
- **Tags decide.** PQ video without its tags passed WCAG on a flash that failed with them. Check tags first (`mediainfo`, pairing untested).
- **Transparency is put on white.** White blinking over nothing passes. Composite on the real background first.
- **Loops:** 5 frames passed as a video and failed as a GIF. Check a looping video as several repeats (untested).
- **Moving flashes** can pass; scrolling credits can fail (look for `motion-counts-as-flashing`).
- Evidence: 0.4.0, Linux x86_64, partial. Interlaced, HLG, 4K and real footage untested.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| Six rule sets, exit codes, JSON | [output](https://github.com/martinfrancois/seizurecheck/blob/v0.4.0/docs/reading-the-output.md) | tested; NHK/JBA only recorded |
| `--shown-at`, `--screen` | same | tested |
| `--from`, `--to`, interlaced | same | untested |
| HTML report | same | seen once |

## Install and doctor
Linux x86_64; `vcr doctor` does not check it.
```sh
V=0.4.0; N=seizurecheck-$V-x86_64-unknown-linux-musl; mkdir -p output/tool
curl -fsSL -o output/t.tgz https://github.com/martinfrancois/seizurecheck/releases/download/v$V/$N.tar.gz
echo "2768cf3d7b9c6706486fece3db629fc99d146bb98930cf4829ff0893109ed634  output/t.tgz" | sha256sum -c
tar xzf output/t.tgz -C output/tool --strip-components=1
```
Apache-2.0, with LGPL FFmpeg inside.

## Smoke test
```sh
examples/seizurecheck-flash-verdicts/run.sh | tail -1
# expect: seizurecheck-flash-verdicts: OK
```
Three `KNOWN FAIL` lines come first.

## Gate
```sh
if output/tool/seizurecheck --standard wcag-2-3-1 --memory-mb 4000 \
  --no-html --json output/flash.json final.mp4; then echo ship; else echo "stop $?"; fi
```
- 0 pass, 1 fail, 2 no verdict (cut file, single frame, too little memory). Ship on 0 only. A pipe hides the code without `pipefail`.
- **Name the rule sets.** All six run by default, and NHK/JBA fails six whole-frame changes in a second that WCAG passes.
- **`--memory-mb`:** in a container, file cache counts as used, and a small clip got exit 2. Set it to what is really free.
- JSON: `rule_sets[].failures[]` has `start.seconds` (the seventh change, not the first) and `area.share`. The count stops at 7: no measure of severity.
- `--shown-at 960x540px` for a smaller player, a larger size for big screens; the default is 1920x1080. `--screen` with `--distance` can loosen WCAG.
- 4 s of 1080p30: 6.5 s of CPU and 470 MB for WCAG, 30.7 s and 1,753 MB for all six.

## Troubleshooting
- From 0.6.0 (changelog, untested): `--rule-set`, `--memory 4GB`, new ids, and exit 3 for a run that could not finish. Pin the version.
- HTML reports land in the working directory and hold stills of flashes.

## Official docs
- [README](https://github.com/martinfrancois/seizurecheck/tree/v0.4.0), [what a pass does not cover](https://github.com/martinfrancois/seizurecheck/blob/v0.4.0/docs/what-a-pass-does-not-cover.md)
