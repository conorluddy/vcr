---
name: open-assets
description: Render a localised App Store or Play Store screenshot set from HTML templates and one assets.json with the open-assets CLI, right-to-left text included. Load before writing the templates or trusting its exit code or assets.lock; use frames-cli for one framed screenshot.
---

# Open Assets

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One template set, every size and locale, stills only. Bring app screenshots from another tool.
- **Exit code 0 does not mean the set is right.** These render without an error, and `check` then passes:

| Fault | Named by |
| --- | --- |
| Missing translation: source language is shown | nothing; `validate` says it resolves |
| `{{key}}` in an attribute: printed as is | nothing |
| Text cut off by its box | nothing |
| Misspelt `{{key}}`: printed as is | `validate` |
| Locale with no strings: skipped | `validate` |
| Missing image or font | `doctor`, as a warning |

- Evidence: 0.7.2, Chromium 159, Linux x86_64.

## Capability map
| Area | VCR |
| --- | --- |
| `render`, `check`, `validate`, `doctor` | tested |
| `localizations.json`, `{{n:12500}}` numbers | tested in en, de, ar |
| `dev`, `new`, `deps`, `upgrade`, Xcode and Android icons, JPEG | untested |
| `init`, `skills` (writes agent files into the project) | not used by VCR |

All are in the [README](https://github.com/Parra-Inc/open-assets#readme).

## Install and doctor
```sh
pnpm add @open-assets/open-assets@0.7.2
export PUPPETEER_EXECUTABLE_PATH=/path/to/chromium
npx --no-install open-assets doctor
```
Needs Node 24 (22 ran, but `doctor` fails). Project-local; `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/open-assets-store-set && ./run.sh
# expect: open-assets-store-set: OK
```

## Recipe
```json
{ "name": "App", "collections": [{
  "id": "phone", "sourceSize": { "width": 440, "height": 956 },
  "background": "#111827",
  "localizations": "localizations.json", "locales": ["en", "de", "ar"],
  "templates": [{ "src": "templates/01.html", "name": "01" }],
  "export": [{ "name": "iphone-6.9", "size": { "width": 1320, "height": 2868 } }]
}] }
```
```sh
npx --no-install open-assets validate . && npx --no-install open-assets render .
```
- **Use percentage heights** (`html, body { height: 100% }`, a flex column). The page is scaled to cover the target, so a fixed height loses its bottom at a wider aspect ratio.
- **Set `background`.** Without it a see-through page gives a PNG with alpha, which Apple refuses.
- **Mirror layout yourself**, e.g. `html:lang(ar) .row { flex-direction: row-reverse }`. Only each text's own element gets `dir="rtl"`.
- Load fonts from local files, one per script. Check fit and coverage: `ADAPT-TEXT-FIT-LOCALE`, `ADAPT-FONT-COVERAGE`.
- Check every key has every locale with your own script (untested here), then look at each PNG.

## What assets.lock notices
- Noticed: template, CSS, `src` image, `url()` font, and a string, only for the outputs using it.
- **Missed:** images in `srcset`, unquoted `src` or set by a script. List them in the collection's `inputs` (tested for `srcset`). It records no browser version: use `--force` after changing browsers.
- `render` skips an edit that keeps the file's size and time; `check` finds it.
- Dropping a locale leaves its old PNGs, and `check` passes. Render into an empty folder before delivery.

## Troubleshooting
- "Running as root without --no-sandbox": set `PUPPETEER_DANGEROUS_NO_SANDBOX=true`, in a container only.
- "0 asset(s) rendered", exit 0: a misspelt `--size`, `--locale` or `--template`.

## Official docs
- [README](https://github.com/Parra-Inc/open-assets#readme)
- [Apple screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)
