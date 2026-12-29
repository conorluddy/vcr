"""Read the hand-annotated scripts. Nothing here uses textstat."""
import re
from pathlib import Path

INPUT = Path(__file__).parent / "input"
DOT = "·"


def load(name):
    """Return the plain script and its hand counts."""
    sentences, words, syllables, long_words = [], 0, 0, 0
    for line in (INPUT / f"{name}.txt").read_text(encoding="utf-8").splitlines():
        typed, marked = line.split(" | ", 1)
        tokens = [t for t in marked.split() if any(c.isalnum() for c in t)]
        if len(tokens) != int(typed):
            raise SystemExit(f"{name}: hand word count {typed} disagrees with the line: {marked}")
        for token in tokens:
            spoken = re.search(r"\{(\d+)\}", token)
            n = int(spoken[1]) if spoken else token.count(DOT) + 1
            syllables += n
            long_words += n >= 3
        words += int(typed)
        sentences.append(re.sub(r"\{\d+\}", "", marked).replace(DOT, ""))
    text = " ".join(sentences)
    hand = {
        "sentences": len(sentences),
        "words": words,
        "syllables": syllables,
        "letters": sum(c.isalnum() for c in text),
        "words_of_3_syllables": long_words,
    }
    return text, sentences, hand


def flesch_kincaid(sentences, words, syllables):
    return 0.39 * words / sentences + 11.8 * syllables / words - 15.59


def published(hand):
    s, w, y = hand["sentences"], hand["words"], hand["syllables"]
    return {
        "flesch_reading_ease": 206.835 - 1.015 * w / s - 84.6 * y / w,
        "flesch_kincaid_grade": flesch_kincaid(s, w, y),
        "smog_index": 1.0430 * (30 * hand["words_of_3_syllables"] / s) ** 0.5 + 3.1291,
        "coleman_liau_index": 0.0588 * 100 * hand["letters"] / w - 0.296 * 100 * s / w - 15.8,
    }
