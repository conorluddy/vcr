# A localised store screenshot set from one HTML template set

## Intent and scope

- **Claim:** three HTML templates and one `assets.json` give a store screenshot set at every listed size in English, German and Arabic, the same each time, and `assets.lock` notices a changed template, image, font or translation.
- **Not covered:** the dev server, `deps`/`upgrade` imports, `init`, `new`, `add`, the shipped agent skill, icons, Xcode and Android outputs, JPEG, `oa-include`, per-locale screenshots, scripts and animations in templates, uploading to a store, translation quality, macOS.
- **Sources and licences:** [open-assets](https://github.com/Parra-Inc/open-assets), MIT; Puppeteer, Apache-2.0; Inter and Noto Sans Arabic from `@fontsource`, OFL-1.1. Checked 2026-12-29.
- **Store rules:** the App Store sizes used here and "no alpha channel or transparency" were read from Apple's screenshot specifications page on 2026-12-29. The Google Play sizes (1080x1920 phone, 1024x500 feature graphic, no alpha, longest side at most twice the shortest) are typed from memory; that page was not reachable.
- **Source read before the first run:** no telemetry, version check, upload or publish command. The network is used only for git `dependencies` in `assets.json` (none here) and by Puppeteer's install script, which downloads Chrome (not run; scripts were ignored at install). `dev` opens a local server; `skills` and `init` write files into a project. None of those was run.
- **Side effects:** writes only `node_modules/` and the ignored `output/`.

## Plan, before running

`run.sh` copies `project/`, the fonts and a generated picture to `output/project`, renders with the CLI, then judges the PNGs. Proxies point at a dead port. The browser is Playwright's Chromium, given through `PUPPETEER_EXECUTABLE_PATH`.

Checks (each must be true):

1. `sizes_exact`: exactly the 27 expected files, each with the listed width and height read from its PNG header. Fails on a wrong, missing or extra file.
2. `no_alpha`: every PNG has colour type 2 (RGB).
3. `pixels_equal_own_render`: each PNG has the same pixels as this fixture's own Playwright render, made from HTML with the strings already written into the source and `dir="rtl"` typed on the Arabic elements. Fails on a wrong string, a leftover placeholder, wrong direction or a late font.
4. `pixels_near_device_scale_render`: at whole-number scales (iPhone 6.9 at 3x, feature graphic at 1x) at most 1% of pixels differ by more than 32 from a render that uses the device scale factor, not CSS zoom.
5. `arabic_right_aligned`: headline ink sits nearer the right edge in Arabic and nearer the left in English and German.
6. `nothing_cropped`: the footer band is on the last row of every PNG, whatever the aspect ratio.
7. `fonts_loaded`: the same page with its fonts removed differs from the tool's PNG in all three locales.
8. `repeat_identical`: a second render in a fresh copy gives byte-identical files.
9. `lock_notices_*`: after changing one template, the picture, one font or one German string, `check` exits 1 and names exactly the outputs that use it. An unused string names none.

Wrong input: check 3 is run once with the German strings compared to the English PNGs and must fail.

Recorded facts, not checks, predicted from the source: which faults (`faults`) get through a render with exit code 0 and which of `validate` and `doctor` names them; which changes `assets.lock` misses (`lock_misses`); what is left on disk when a locale is dropped.

Run `./run.sh --record` once, inspect `output/sheet.png`, then `./run.sh`, which must print `open-assets-store-set: OK`.

## Observation, after running

Pass, 2026-12-29, on `vm`. open-assets 0.7.2, Puppeteer 25.19.0 driving Chromium 159.0.8154.112 (the container's build, not the Chrome 158.0.8127.88 that Puppeteer asks for). Run on Node 22.24.0 and on 24.24.0 with the same result; the package declares Node 24 or later, and its `doctor` fails on 22. All 14 checks are true.

- 18 PNGs, no differing pixel from this fixture's own renders. The device-scale renders differ in at most 0.6% of pixels, at letter edges. German strings against the English PNG differ in 18%, so the main check can fail.
- Every fault renders with exit code 0 and `check` then passes. `validate` names only the misspelt placeholder and the locale without strings; `doctor` adds the missing image and font, as warnings. Nothing names a missing translation (the source language is used, and `validate` says the key resolves), a placeholder in an attribute, or text cut off by its box.
- A 400x300 page with a fixed height, exported at 800x400, lost its footer. A page with a see-through part gives an RGBA PNG when no `background` is set.
- The lock misses a picture named in `srcset`, set by a script, or in an unquoted `src`. Listing the file in the collection's `inputs` fixes that (tried for `srcset`). It holds no browser version.
- `render` trusts a file's size and time: the same-length edit with its old time restored was skipped (0 to redo), while `check` reported it.
- After German was dropped from `locales`, its PNGs stayed on disk and `check --require-outputs` passed.
- Misspelt `--size`, `--locale` and `--template` render nothing with exit code 0; `--template`, and `--size` with `--json`, print no warning.
- Chromium did not start as root until `PUPPETEER_DANGEROUS_NO_SANDBOX=true` was set. With no Chrome installed the tool stops with an error; it does not download one.

Looked at `output/sheet.png`: three rows (English, German, Arabic). Text is in the right language with no placeholders, Arabic is right-aligned with its punctuation on the left and joined letters, list icons are mirrored, digits read 12,500 / 12.500 / 12,500, and the teal footer is present at every size.

Changes after the first run, none to a check's rule or tolerance:

- The first run made 27 PNGs and took 72 s, with every check true. The iPhone 6.5 size and the tablet's list template were removed to stay under a minute, the device-scale check went from 9 PNGs to 6, and the font check moved to the feature graphic.
- The old-file-time fact first showed that `render` noticed the edit, because the restored time had lost its fraction of a second. The file now has a whole-second time from the start.
- `lock_clean_when_unchanged` was added while writing the script, before the first run.
