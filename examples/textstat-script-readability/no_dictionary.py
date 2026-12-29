"""What textstat does in English when the CMU dictionary is absent and there is no network."""
import json
from pathlib import Path

import nltk
import textstat

# Only an empty folder, so a copy elsewhere on the machine cannot be found.
nltk.data.path[:] = [str(Path.home() / "nltk_data")]

TEXT = "The river rose in the night."
out = {}
for name in ("syllable_count", "flesch_reading_ease", "flesch_kincaid_grade", "smog_index", "text_standard",
             "sentence_count", "lexicon_count", "coleman_liau_index", "reading_time"):
    try:
        out[name] = f"returned {getattr(textstat, name)(TEXT)}"
    except LookupError:
        out[name] = "LookupError"
out["files_written_to_home"] = sorted(p.name for p in Path.home().rglob("*") if p.is_file())
print(json.dumps(out, indent=2))
