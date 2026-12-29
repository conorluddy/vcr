"""Hand counts and published formulas against what textstat returned."""
import json
from pathlib import Path

from scripts import flesch_kincaid, load, published

OUT = Path(__file__).parent / "output"
got = json.loads((OUT / "measured.json").read_text())
missing = json.loads((OUT / "no-dictionary.json").read_text())
KEYS = ("sentences", "words", "syllables", "letters")
KNOWN_FAIL = {"3_coleman_liau", "4_narration_counts", "6_reading_time"}
checks, detail = {}, {}


def same(hand, tool):
    return all(hand[k] == tool[k] for k in KEYS)


for name, tool in got["scripts"].items():
    _, sentences, hand = load(name)
    want = published(hand)
    detail[name] = {
        "hand": {k: hand[k] for k in KEYS},
        "textstat": tool["counts"],
        "published_formula_on_hand_counts": {k: round(v, 2) for k, v in want.items()},
        "textstat_scores": {k: round(v, 2) for k, v in tool["scores"].items()},
        "reading_time_s": round(tool["reading_time_s"], 2),
        "reading_time_implies_words_per_minute": round(hand["words"] / tool["reading_time_s"] * 60),
        "grade_range_scoring_each_sentence_alone": [round(min(tool["grade_by_sentence"]), 1), round(max(tool["grade_by_sentence"]), 1)],
    }

plain = ("prose", "explainer")
hands = {n: load(n)[2] for n in detail}
tools = {n: got["scripts"][n] for n in detail}
checks["1_counts"] = all(same(hands[n], tools[n]["counts"]) for n in plain)


def score_ok(names):
    return all(abs(published(hands[n])[k] - tools[n]["scores"][k]) < 1e-9 for n in plain for k in names)


checks["2_flesch_kincaid_smog"] = score_ok(("flesch_reading_ease", "flesch_kincaid_grade", "smog_index"))
checks["3_coleman_liau"] = score_ok(("coleman_liau_index",))
checks["4_narration_counts"] = same(hands["narration"], tools["narration"]["counts"])
spoken, tool = hands["narration-spoken"], tools["narration-spoken"]
want = published(spoken)["flesch_kincaid_grade"]
rescued = flesch_kincaid(spoken["sentences"], tool["counts"]["words"], tool["counts"]["syllables"])
detail["workaround"] = {"hand_grade": round(want, 2), "lines_as_sentences": round(rescued, 2), "textstat_alone": round(tool["scores"]["flesch_kincaid_grade"], 2)}
checks["5_lines_as_sentences"] = abs(rescued - want) <= 0.5
checks["6_reading_time"] = all(100 <= detail[n]["reading_time_implies_words_per_minute"] <= 400 for n in plain)
checks["7_no_dictionary_raises"] = all(
    missing[k] == "LookupError" for k in ("syllable_count", "flesch_reading_ease", "flesch_kincaid_grade", "smog_index", "text_standard")
)
checks["8_repeatable_offline"] = got == json.loads((OUT / "measured-again.json").read_text())
checks["9_wrong_hand_count_rejected"] = all(
    not same({**hands["prose"], k: hands["prose"][k] + 1}, tools["prose"]["counts"]) for k in KEYS
)

HAND_TRAPS = {
    "bullets_no_full_stop": {"sentences": 4}, "bullets_with_full_stop": {"sentences": 4}, "short_sentences": {"sentences": 4},
    "abbreviation_mid_sentence": {"sentences": 1}, "decimal": {"sentences": 1}, "year": {"syllables": 8},
    "hyphen": {"words": 5}, "em_dash_unspaced": {"words": 7}, "em_dash_spaced": {"words": 7},
    "straight_apostrophe": {"syllables": 4}, "curly_apostrophe": {"syllables": 4}, "markup": {"letters": 22},
}
traps = {}
for name, tool in got["traps"].items():
    hand = HAND_TRAPS.get(name, {})
    traps[name] = {**{k: f"hand {v}, textstat {tool[k]}" for k, v in hand.items()}, "grade": round(tool["grade"], 2)}
    if not hand:
        traps[name] = {k: round(v, 2) for k, v in tool.items()}


def rounded(value):
    if isinstance(value, dict):
        return {k: rounded(v) for k, v in value.items()}
    return round(value, 2) if isinstance(value, float) else value


result = {
    "version": ".".join(map(str, got["version"])),
    "checks": {k: "pass" if v else ("KNOWN FAIL" if k in KNOWN_FAIL else "FAIL") for k, v in checks.items()},
    "scripts": detail,
    "traps": traps,
    "empty_text_standard": got["empty_text_standard"],
    "language": rounded(got["language"]),
    "rounding": rounded(got["rounding"]),
    "cached_list": got["cached_list"],
    "no_dictionary": missing,
}
(OUT / "result.json").write_text(json.dumps(result, indent=2) + "\n")
for name, verdict in result["checks"].items():
    print(f"{verdict:10} {name}")
wrong = [k for k, v in checks.items() if v == (k in KNOWN_FAIL)]
if wrong:
    raise SystemExit(f"not as declared: {', '.join(wrong)}")
