---
name: swift-f0
description: Track the pitch and voicing of one voice or instrument in a WAV with SwiftF0 (Python, bundled model), to draw a voice line in time with the picture. VCR evidence is partial (synthetic audio, Linux x86_64); held notes near C5 can jump an octave.
---

# swift-f0

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Gives a pitch, a confidence and a level every 16 ms. One voice at a time: of two notes it reported the lower as voiced, with no warning.
- Tested on synthetic audio only; nobody listened. Real speech and singing are untested.
- Voice line (107 to 301 Hz): every voiced frame within 50 cents, median 1.9, no false voicing, 0 ms time offset.
- **Octave trap:** held C5 to D#5 notes over a faint noise floor came back an octave up at about 0.85 confidence. Vibrato of 20 cents or more avoided it. Cross-check sung or played lines with librosa `pyin`, which had no octave errors on the same files.
- Onsets and beats: `aubio`, `librosa`. Sync tolerances: `SOUND-SYNC-LEAD`, `SOUND-SYNC-LAG` (`vcr rules info <ID>`).
- MIT wheel, model included. The author's training repository gives the training data as CC BY-NC-SA 4.0; ask a person before commercial use. The `[audio]` extra adds LGPL-2.1 code.

## Capability map
[README and API](https://github.com/lars76/swift-f0#api-reference) is the reference.
- **Tested:** `SwiftF0(threads=)`, `detect`, `detect_file`, `fmin`/`fmax`.
- **Documented, untested:** `stream`, `segment_notes`, `export_to_csv`, `export_to_midi`, plots.

## Install and doctor
```sh
python3 -m venv output/venv
output/venv/bin/pip install "swift-f0[audio]==0.3.0"
output/venv/bin/python -c "import swift_f0; print(swift_f0.__version__)"
```
A project dependency: `vcr doctor` does not prove it. No model download.

## Smoke test
```sh
examples/swift-f0-pitch-track/run.sh
# expect: KNOWN FAIL: pitch
# expect: KNOWN FAIL: octave
# expect: KNOWN FAIL: picture
# expect: KNOWN FAIL: out_of_range
# expect: swift-f0-pitch-track: OK
```

## Recipe: pitch at picture times
```py
import numpy as np
from swift_f0 import SwiftF0
r = SwiftF0().detect_file("voice.wav")
voiced = r.confidence >= 0.5            # unvoiced frames carry a pitch too: always mask
t = np.arange(int(seconds * fps)) / fps
i = np.clip(np.searchsorted(r.timestamps, t, side="right") - 1, 0, len(voiced) - 2)
show = voiced[i] & voiced[i + 1]        # break the line here, do not bridge gaps
hz = 2 ** np.interp(t, r.timestamps, np.log2(r.pitch_hz))
```
- Timestamps are frame centres; add no offset, also past 30 s.
- Bake the result to JSON and let the scene read it. Output bytes matched across processes and 1, 2 and 4 threads on one machine.
- `fmin`/`fmax` turn an octave jump outside the band into a gap, not the right note.
- Voicing starts and stops up to 16 ms inside the true edges.

## Troubleshooting
- `ImportError: soxr is required`: base install and audio not at 16 kHz; install `[audio]`.
- Nothing voiced: peak at -60 dBFS (fine at -50), or stereo in opposite phase, which mixes to silence. Neither warns.
- Every pitch off by one ratio: wrong `sample_rate` passed to `detect`; it is not checked.
- A pure sine test tone is missed: 20 of 64 were. Use harmonic tones.
- Low rumble shown as a note: a 30 Hz tone was voiced at 60 Hz.
- `audio must be channels last`: transpose the array.
- Clips of 50 ms or less return no voiced frames.

## Official docs
- [swift-f0](https://github.com/lars76/swift-f0), [changelog](https://github.com/lars76/swift-f0/blob/main/CHANGELOG.md), [how it works](https://swift-f0.github.io/how/)
