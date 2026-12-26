---
name: budoux
description: Split Japanese, Chinese or Thai text into phrases with BudouX so captions and titles break between phrases. Load when wrapping CJK or Thai lines; use hyphenopoly for Latin hyphenation and palt-typesetting for Japanese spacing.
---

# BudouX

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Returns phrases. Your code, or CSS, does the wrapping.
- Small and offline: the model is in the package, so results are fixed for a pinned version.
- It does not measure text. Pair it with a real width measurement when the limit is in pixels.
- VCR evidence covers the default Japanese model, 0.11.0, in Node on Linux x86_64. No native reader has reviewed the breaks, so ask for one before delivery.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `loadDefaultJapaneseParser().parse()` | [JavaScript README](https://github.com/google/budoux/tree/main/javascript) | tested |
| Simplified and Traditional Chinese, Thai parsers | same page | untested |
| HTML translation, web components, CLI | same page | untested |
| Custom model training | [repository](https://github.com/google/budoux) | untested |

## Install and doctor
```sh
pnpm add budoux@0.11.0
```
Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/budoux-phrase-breaks && ./run.sh
# expect: budoux-phrase-breaks: OK
```

## Recipe: wrap a caption without splitting a phrase
```js
import { loadDefaultJapaneseParser } from 'budoux';
const phrases = loadDefaultJapaneseParser().parse(text);
const lines = phrases.reduce((all, phrase) => {
  const last = all.at(-1);
  if (last !== undefined && last.length + phrase.length <= max) all[all.length - 1] = last + phrase;
  else all.push(phrase);
  return all;
}, []);
```
- **Get `max` from the delivery spec for that language.** VCR has no Japanese, Chinese or Thai caption profile yet, and the English figure in `TYPO-CAPTION-LINES` is far too long for full-width characters. The fixture's 13 is only an input.
- A phrase longer than `max` stays on its own over-long line. Check for that and edit the text.
- Greedy wrapping can leave a short last line (`TYPO-RUNT`); rebalance if it looks weak.

## Troubleshooting
- No failures were seen in the fixture.
- Breaks changed after an upgrade: the model changed. Pin the version and review the new breaks.

## Official docs
- [BudouX repository](https://github.com/google/budoux)
- [JavaScript package](https://github.com/google/budoux/tree/main/javascript)
