# textstat script readability

Plan written 2026-12-29 before the first run of this fixture; results are under Observation. The package source was read, and offline behaviour tried, before the plan was written, so several failures below were expected.

## Intent and scope

- Tool: textstat 0.7.13 (PyPI, 2026-02-18, MIT), with the versions in `requirements.txt`. The `regex` pin is ten days old on purpose: the newest release was one day old.
- Job and claim: on English scripts written for this fixture, textstat's sentence, word, syllable and letter counts equal hand counts, and its scores equal the published formulas applied to those hand counts. Its reading time is plausible for a silent reader.
- Input: four scripts in `input/`, written here, no third-party text. Each line is one sentence: the word count typed by hand, a bar, then the sentence with a dot (`·`) at each syllable break. `{n}` gives the spoken syllables of a number or abbreviation. Hyphenated compounds count as one word. Letters are counted by `str.isalnum`, not by hand.
- Published formulas, typed from memory; only the Coleman-Liau constants were then checked, through a web search (several sources agree on 0.0588, 0.296 and 15.8; the 1975 paper was not opened):
  - Flesch reading ease = 206.835 - 1.015 words/sentence - 84.6 syllables/word
  - Flesch-Kincaid grade = 0.39 words/sentence + 11.8 syllables/word - 15.59
  - SMOG = 1.0430 sqrt(30 x words of 3+ syllables / sentences) + 3.1291
  - Coleman-Liau = 0.0588 letters per 100 words - 0.296 sentences per 100 words - 15.8
- Rules: narration rate belongs to `SOUND-NARRATION-WPM`, caption rate to `TYPO-CAPTION-CPS`, plain wording to `A11Y-PLAIN-LANGUAGE`.
- Not covered: Dale-Chall, Gunning fog, Linsear, Spache and `text_standard` against published values (they rest on word lists), ARI (sources differ on whether punctuation counts), other languages beyond the probes, long texts, macOS. **A readability score is arithmetic on sentence and word length. It is not evidence that an audience understands the script.**
- Network: pip, and one CMU dictionary file from `nltk/nltk_data` pinned by commit and SHA-256, kept in ignored `output/`. The measured runs point proxies at a dead port and fail on any connection attempt.

## Checks declared before the first run

1. `prose` and `explainer`: sentences, words, syllables and letters equal the hand counts exactly.
2. The same scripts: Flesch reading ease, Flesch-Kincaid and SMOG equal the formulas on hand counts within 1e-9.
3. The same for Coleman-Liau. Expected to fail: the source has 0.058 where the formula has 0.0588.
4. `narration`, with very short sentences, a year, a decimal and "Dr.": counts equal the hand counts. Expected to fail.
5. Workaround: `narration-spoken` has numbers written as spoken; taking sentences from the line count, and words and syllables from textstat, gives Flesch-Kincaid within 0.5 grade of the hand value.
6. Reading time for `prose` and `explainer` implies 100 to 400 words a minute. This band is a loose sanity range around published silent-reading averages, not a rule. Expected to fail.
7. With no CMU dictionary and no network, English syllable scores raise an error and do not return a number.
8. Two processes with different hash seeds give identical results, and no process tries to connect.
9. Self-test: with one syllable, word or sentence added to the hand count, check 1 must reject the result.

Traps (bullets, dashes, markup, empty text, captions, language setting, cache) are recorded with a hand value beside the tool's, as observations.

Run: `./run.sh`, or `./run.sh --record` to rewrite `expected/result.json`. Clean up with `rm -rf output`.

## Observation, 2026-12-29

Host `vm`, Linux x86_64, Python 3.13, textstat 0.7.13. Result: **partial**, six checks pass and three fail as expected.

| Check | Result | Observed |
|---|---|---|
| 1 counts | pass | prose 5 sentences, 47 words, 55 syllables, 176 letters; explainer 5, 60, 100, 297; textstat the same |
| 2 Flesch, Flesch-Kincaid, SMOG | pass | prose 98.29, 1.88, 3.13; explainer 53.66, 8.76, 10.36 |
| 3 Coleman-Liau | **KNOWN FAIL** | prose 2.77 against 3.07; explainer 10.44 against 10.84. The constant in the source is 0.058, not 0.0588 |
| 4 narration counts | **KNOWN FAIL** | sentences 6 against 9, syllables 49 against 57; grade 0.91 against 2.24 |
| 5 lines as sentences | pass | grade 1.03, the hand value; textstat alone gives 2.62 |
| 6 reading time | **KNOWN FAIL** | 1055 and 801 words a minute; 14.69 ms per non-space character |
| 7 no dictionary | pass | `LookupError` from every syllable-based score; counts, Coleman-Liau and reading time still return |
| 8 repeatable, offline | pass | identical in two processes, no connection attempted |
| 9 wrong hand count | pass | one extra sentence, word, syllable or letter is rejected each time |

Causes seen in the package source: a sentence ends only at `.`, `!` or `?`, and any piece of one or two words is dropped from the count while its words stay in. A number is looked up as a word and usually counts as one syllable. In check 4 the errors partly cancel ("Dr." and "3.5" add breaks, short sentences remove them), so a plausible total proves nothing.

Traps, in `expected/result.json`: four bullets without full stops are one sentence and score 4.92 against -0.05 with them. An unspaced em dash joins two words. Tag names count as letters. Empty text scores 0.0, which on Flesch reading ease means very hard. `set_lang` lasts for the whole process; `en-US` with a hyphen skips the dictionary and gives 63.53 instead of 53.66; `pt` has no formula of its own and uses the English constants. "Abend" and "Oma" count as one syllable each in German. Two two-word captions score -3.01 and 44.19. A list returned by `difficult_words_list(unique=False)` is the cached one: clearing it empties the next call.

Changes after the first run: `run.sh` now unpacks the dictionary. With only the zip present textstat still called the downloader, and the network guard stopped the run, which also shows that the guard works. The two two-word captions were added to the traps, and check 9 covers letters as well as the three counts declared. No threshold or script changed.

Behind an HTTP proxy, nltk 3.10.4 refuses the download as a security measure; the fixture leaves that setting alone. A direct download by textstat was not observed.

Licences read from the installed packages: textstat MIT; pyphen GPL-2.0+, LGPL-2.1+ or MPL-1.1, with dictionaries under their own GPL, LGPL or MPL terms; nltk Apache-2.0; tqdm MPL-2.0 and MIT; regex Apache-2.0 and CNRI-Python; click, cloudpickle and joblib BSD; defusedxml PSF; setuptools MIT. The CMU dictionary carries a two-clause BSD-style notice. The textstat wheel also installs a top-level package called `tests`.

There are no frames, so no contact sheet; the JSON was read in full. This says nothing about macOS, longer texts, other languages or whether anyone understands a script.
