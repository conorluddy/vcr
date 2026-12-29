---
name: textstat
description: Score the reading level of an English narration script or on-screen copy with textstat (Python), offline. Load once textstat is chosen; short sentences, numbers, bullets and its reading time go wrong without an error.
---

# textstat

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Compare drafts of an English script on Flesch-Kincaid, Flesch reading ease or SMOG.
- A score is arithmetic on sentence and word length. It is not evidence that an audience understands the script (A11Y-PLAIN-LANGUAGE).
- Evidence is **partial**: 0.7.13, Linux x86_64, four scripts of 42 to 60 words. On two plain ones, counts and those three scores equalled hand counts. A natural narration script, Coleman-Liau and reading time failed.
- Cue timing and line length: `caption-checker`.

## Capability map
| Area ([README](https://github.com/textstat/textstat)) | VCR |
| --- | --- |
| Counts, Flesch, Flesch-Kincaid, SMOG | tested |
| `coleman_liau_index`, `reading_time` | tested, wrong |
| `set_lang` | probed: `de`, `pt` |
| Dale-Chall, Fog, ARI, Linsear, `text_standard` values, other languages' formulas | untested |

## Install and doctor
```sh
python3 -m venv .venv && .venv/bin/pip install textstat==0.7.13 nltk==3.10.4 pyphen==0.19.0
.venv/bin/python -c "import textstat; print(textstat.__version__)"   # (0, 7, 13)
```
English syllables need the CMU dictionary, which textstat tries to download, unpinned, on first use. Copy the pinned URL, SHA-256 and unpack step from the example's `run.sh` and set `NLTK_DATA`. The zip alone is not enough. Without the dictionary, syllable scores raise `LookupError`.

## Smoke test
```sh
cd examples/textstat-script-readability && ./run.sh
# expect: OK: textstat-script-readability (reproduces expected/result.json, known failures included)
```
It prints three `KNOWN FAIL` lines first.

## Recipe
One sentence per line, numbers and abbreviations written as spoken, no markup, spaces around dashes. Count the lines yourself:
```python
import textstat
lines = [l.strip() for l in open("script.txt", encoding="utf-8") if l.strip()]
text = " ".join(lines)
words, syllables = textstat.lexicon_count(text), textstat.syllable_count(text)
grade = 0.39 * words / len(lines) + 11.8 * syllables / words - 15.59
```
This gave the hand value, 1.03, where `flesch_kincaid_grade` gave 2.62. Stop if `words` is 0.

## Silent mistakes
| Input | Result |
| --- | --- |
| Sentences of one or two words ("Look up.") | not counted as sentences, but their words are |
| Bullets with no full stop | four became one sentence: grade 4.92, not -0.05 |
| "Dr. Smith", "3.5" | can split a sentence in two |
| "1969" | one syllable, not five |
| `passed—then` | one word |
| `<em>` | tag letters count |
| Empty text | 0.0, which reads as very hard on Flesch ease |
| `reading_time` | 801 to 1055 words a minute |
| `coleman_liau_index` | 0.3 to 0.4 grade low: 0.058 where the formula has 0.0588 |
| `set_lang("en-US")` | skips the dictionary: ease 63.53, not 53.66; write `en_US` |
| `set_lang("pt")` | English constants, no warning |

- Don't score captions: two two-word captions gave grades -3.01 and 44.19.
- `reading_time` is no guide to holds or voice-over. Use TYPO-CAPTION-CPS for captions, and `lexicon_count` with SOUND-NARRATION-WPM for narration.
- `set_lang` and `set_rounding_points` last for the whole process.
- Don't edit the list from `difficult_words_list(unique=False)`: it is the cached copy.

## Troubleshooting
- "refusing a proxied fetch": nltk blocks downloads behind a proxy. Supply the dictionary file; leave the setting alone.
- `KeyError` after `set_lang`: unknown code.

## Official docs
- https://github.com/textstat/textstat
- https://pypi.org/project/textstat/0.7.13/
