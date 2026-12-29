"""Ask textstat for every number. Hand values are added in check.py."""
import json

from offline import forbid_network

forbid_network()

import textstat  # noqa: E402
from scripts import load  # noqa: E402

COUNTS = {"sentences": "sentence_count", "words": "lexicon_count", "syllables": "syllable_count", "letters": "letter_count"}
SCORES = ("flesch_reading_ease", "flesch_kincaid_grade", "smog_index", "coleman_liau_index")


def counts(text):
    return {k: getattr(textstat, f)(text) for k, f in COUNTS.items()}


out = {"version": textstat.__version__, "scripts": {}}
for name in ("prose", "explainer", "narration", "narration-spoken"):
    text, sentences, _ = load(name)
    out["scripts"][name] = {
        "counts": counts(text),
        "scores": {f: getattr(textstat, f)(text) for f in SCORES},
        "reading_time_s": textstat.reading_time(text),
        "syllables_by_sentence": [textstat.syllable_count(s) for s in sentences],
        "grade_by_sentence": [textstat.flesch_kincaid_grade(s) for s in sentences],
    }

BULLETS = ["Pack a warm coat", "Bring plenty of water", "Tell a friend your route", "Check the weather twice"]
TRAPS = {
    "bullets_no_full_stop": "\n".join(BULLETS),
    "bullets_with_full_stop": "\n".join(b + "." for b in BULLETS),
    "short_sentences": "Stop. Look up. Breathe in. Now walk on slowly.",
    "abbreviation_mid_sentence": "Please ask for Dr. Smith about the plan.",
    "decimal": "It costs 3.5 million dollars today.",
    "year": "We met in 1969.",
    "hyphen": "It is a well-known song.",
    "em_dash_unspaced": "The storm passed—then the birds sang.",
    "em_dash_spaced": "The storm passed — then the birds sang.",
    "straight_apostrophe": "They've said we're late.",
    "curly_apostrophe": "They’ve said we’re late.",
    "markup": "The <em>river</em> rose in the night.",
    "caption_two_short_words": "Pack light.",
    "caption_two_long_words": "Unbelievable opportunities!",
    "empty": "",
    "only_spaces": "   ",
}
out["traps"] = {
    k: {**counts(t), "grade": textstat.flesch_kincaid_grade(t), "ease": textstat.flesch_reading_ease(t)}
    for k, t in TRAPS.items()
}
out["empty_text_standard"] = textstat.text_standard("")

# Settings belong to the module, so they outlive the call that made them.
text, _, _ = load("explainer")
lang = {"en_US": textstat.flesch_reading_ease(text)}
for code in ("en-US", "de", "pt"):
    textstat.set_lang(code)
    lang[code] = textstat.flesch_reading_ease(text)
    lang[f"{code} syllables"] = textstat.syllable_count(text)
textstat.set_lang("de")
german = "Der Abend ist ruhig und die Oma liest."
lang["german"] = {**counts(german), "ease": textstat.flesch_reading_ease(german), "grade": textstat.flesch_kincaid_grade(german)}
textstat.set_lang("xx")
try:
    lang["xx"] = textstat.flesch_reading_ease(text)
except Exception as error:  # the type is the finding
    lang["xx"] = type(error).__name__
lang["xx coleman_liau"] = textstat.coleman_liau_index(text)
textstat.set_lang("en_US")
lang["en_US again"] = textstat.flesch_reading_ease(text)
out["language"] = lang

textstat.set_rounding_points(0)
rounded = textstat.flesch_kincaid_grade(text)
textstat.set_rounding_points(None)
out["rounding"] = {"set_to_0": rounded, "set_to_none": textstat.flesch_kincaid_grade(text)}

words = textstat.difficult_words_list(text, unique=False)
before = len(words)
words.clear()
out["cached_list"] = {"first_call": before, "second_call_after_caller_clears_it": len(textstat.difficult_words_list(text, unique=False))}
print(json.dumps(out, indent=1))
