"""Turn measure.json and the WAVs into pass/fail facts. Exit 1 if any fails. Usage: check.py DIR"""

import json
import sys
from pathlib import Path

import numpy as np

import audio

MESSAGE = "1011001110001111"
out = Path(sys.argv[1])
results = json.loads((out / "measure.json").read_text())


def snr_db(index: int) -> float:
    clean = audio.read(out / f"utt{index}.clean.wav", 16000).astype(np.float64)
    marked = audio.read(out / f"utt{index}.marked.wav", 16000).astype(np.float64)
    noise = np.sum((marked - clean) ** 2)
    return float("inf") if noise == 0 else float(10 * np.log10(np.sum(clean**2) / noise))


snrs = [snr_db(i) for i in range(len(results))]
checks = {
    "utterances": len(results),
    "marked_detected_before_aac": all(r["marked"]["before"]["fraction"] > 0.5 for r in results),
    "marked_detected_after_aac": all(r["marked"]["after"]["fraction"] > 0.5 for r in results),
    "unmarked_not_detected_before_aac": all(r["clean"]["before"]["fraction"] <= 0.5 for r in results),
    "unmarked_not_detected_after_aac": all(r["clean"]["after"]["fraction"] <= 0.5 for r in results),
    "message_exact_after_aac": all(r["marked"]["after"]["message"] == MESSAGE for r in results),
    "snr_at_least_20_db": all(s >= 20 for s in snrs),
    "aac_applied": all(r[k]["codec"] == "aac" and r[k]["samples_differ"] for r in results for k in ("clean", "marked")),
}
(out / "checks.json").write_text(json.dumps(checks, indent=2) + "\n")
for name, value in checks.items():
    print(f"{'ok  ' if value else 'FAIL'} {name}: {value}")
for kind in ("marked", "clean"):
    for when in ("before", "after"):
        fractions = [r[kind][when]["fraction"] for r in results]
        means = [r[kind][when]["mean_probability"] for r in results]
        print(f"{kind} {when} AAC: fraction {min(fractions)}..{max(fractions)}, mean p {min(means)}..{max(means)}")
print("unmarked messages after AAC:", [r["clean"]["after"]["message"] for r in results])
print(f"SNR dB: {min(snrs):.2f}..{max(snrs):.2f}")
sys.exit(0 if all(checks.values()) else 1)
