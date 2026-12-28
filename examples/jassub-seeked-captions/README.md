# ASS captions drawn by JASSUB at the seeked time

## Intent and scope

- **Claim:** JASSUB draws a hand-written ASS track at the time the scene asks for, inside a scene opened with `@vcr/capture`: cues are on screen for exactly the frames the script gives, placed and coloured where the script says, and any frame order gives the same frames.
- **Not covered:** karaoke, borders, blur, shadows, `\clip`, rotation, attached or remote fonts, a video source, multi-threaded rendering (needs cross-origin isolation headers), WebGL on a real GPU, other browsers, and other text scripts.
- **Sources and licences:** [JASSUB](https://github.com/ThaUnknown/jassub) 2.5.41 (licences under Observation); Archivo Black from `@fontsource/archivo-black` 6.0.0, OFL-1.1. Checked 2026-12-28.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04), Node 22.24.0, system FFmpeg with native libass for comparison.
- **Input:** `captions.ass`, written for this fixture. No media.
- **Side effects:** writes only `node_modules/` and the ignored `output/` here.

## Route

`@vcr/capture` serves this directory over loopback HTTP, which is enough: no extra server and no isolation headers, so JASSUB runs single-threaded. JASSUB's worker has bare and extensionless imports, so esbuild bundles the scene and the worker into `output/`; the WASM and its loader are served unbundled from `node_modules`.

`captureFrames` does not wait for a promise returned by `seek`, and JASSUB draws in a worker. `capture.ts` therefore opens the page with `openScenePage` and awaits the scene's own `whenSettled()` before each screenshot, as `examples/spark-splats-capture` does.

## Plan, before running

640x360, 25 fps, 75 frames, alpha kept. Expected values come from the script's times and coordinates by arithmetic, and from FFmpeg's `ass` filter (native libass, a separate build) drawing the same file with the same font.

1. **On and off frames.** The set of cues visible in each frame, found by colour, equals the set the script gives by integer arithmetic. Fails on any early, late or missing cue.
2. **Long-time frame.** A cue starting at 8.04 s (frame 201) is absent at 200 and present at 201. 201/25 seconds times 1000 falls just under 8040 in floating point, so a player that truncates to milliseconds would be a frame late.
3. **Position.** The drawn 100x50 rectangle covers x 420-520, y 200-250 exactly; the sliding text's centre follows `\move` within 1 px.
4. **Fade.** The rectangle's alpha follows `\fad(400,0)`, linear, within 2 of 255.
5. **Native libass.** In every frame, both have ink or neither has, and the ink boxes agree within 1 px per edge.
6. **Font.** Archivo Black is not installed on the system. libass's font log must name the pinned file for every request, and the ink must change when the font is withheld.
7. **Any order.** Shuffled frames equal sequential frames, byte for byte.
8. **What must be awaited.** The worker is slowed on purpose. Without `whenSettled()` the screenshot must show the previous frame's caption; with it, the right one. Also: a second `manualRender` made while the first is running is checked for whether its promise waits for its own frame.
9. **Wrong input.** The same script with one cue moved one frame later must fail check 1.

Stop if the worker or WASM cannot load without editing `packages/`.

Run `./run.sh --record`, inspect `output/sheet.png`, then `./run.sh`, which must print `jassub-seeked-captions: OK`.

## Observation, after running

Pass, 2026-12-28, on `vm`: JASSUB 2.5.41 (its WASM reports libass `0.17.5-113-g7c6e834…-dirty`), Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container's build, not the pinned one), FFmpeg 6.1.1 with libass 0.17.1.

- All 77 frames showed the cues the script gives. Frame 200 was empty and 201 had its caption, with `k / fps` passed straight through.
- The rectangle filled x 420-520, y 200-250. The sliding text's centre was exactly on the `\move` line in all 20 frames. Fade alpha was within 0.5 of 255.
- Native libass: ink in the same frames, ink boxes equal on every edge. Pixels were not identical: coverage differed by up to 8 of 255 on text edges.
- With the font withheld, no text was drawn at all, so no other font can be standing in.
- 75 shuffled frames equalled the sequential ones.
- Slowed by 400 ms, the unwaited capture of frame 45 still showed the white caption from the frame before the seek; the awaited one was right.
- Moving one cue a frame later made frames 15 and 35, its two edges, fail check 1 as intended.

**Found by the first run, which failed:** frame 5, the first with any ink, was blank although `manualRender`'s promise had resolved and two animation frames had passed. The caption appeared within a further 50 ms. This happened on every load tried. The promise says the worker has drawn, not that the page has received the picture, and the very first draw is slow. The scene now draws once at load and polls until the page can see that drawing. After that, 22 frames captured with eight CPU hogs running were all in time (a one-off trial, not part of `run.sh`). There is still no signal that proves a given frame has arrived. The blank frame without a warm-up is in `output/measured.json` as `firstCaptionWithoutWarmUp`; it depends on machine speed, so it is not expected output.

**A second `manualRender` during a running one** resolved in 0 ms, before anything was drawn. The scene therefore queues its renders.

**Checks changed after the first run:**

- Check 3 reads the rectangle at half coverage. Full opacity missed the outer columns, which libass antialiases to 253 of 255 with a 2 of 255 halo outside; native libass does the same.
- Check 5 compares over opaque black. FFmpeg's `alpha=1` output squares partial alpha, which made the reference wrong during the fade.
- Check 6 no longer reads JASSUB's font log, because no worker log lines reached the page. Withholding the font replaces it; the native side's log does name Archivo Black.
- Check 2 needed no allowance for floating point, so the scene has none.

**Licences as shipped.** The only licence file in the `jassub` package is `LICENSE`, plain MIT for the wrapper. The WASM's terms appear only in the `license` field of `package.json`: `LGPL-2.1-or-later AND (FTL OR GPL-2.0-or-later) AND MIT AND MIT-Modern-Variant AND ISC AND NTP AND Zlib AND BSL-1.0`. No LGPL or FreeType text or source offer comes with it. JASSUB also imports `rvfc-polyfill` 1.0.8 unconditionally, whose licence file is GPL-3.0, so a bundled scene contains GPL code. Rendered frames contain none of this; publishing the bundle or an interactive page needs a licence review.
