# AudioSeal watermark through an AAC round trip

## Intent and scope

- Tool: `audioseal` 0.2.1 (PyPI, 2026-11-03), models `audioseal_wm_16bits` and
  `audioseal_detector_16bits`. 0.2.2 (2026-12-29) was too new to pin.
- Claim: a mark put into speech at 16 kHz is still detected, with its 16-bit
  message, after an AAC encode and decode, and is not detected in unmarked speech.
- Input: **synthetic** speech only. Six invented sentences, six synthetic
  Kokoro-82M voices (kokoro-onnx 0.6.0, 24 kHz, resampled to 16 kHz with
  ffmpeg). No real person's recording. No natural speech was tested.
- Excluded: music and mixed soundtracks, natural speech, any platform's real
  re-encode, adversarial removal, forgery, the streaming models, GPU/MPS, Linux.
  "Not audible" is not claimed: only an SNR number, no listening test.
- Environment: macOS 26.6 arm64 (M3), Python 3.12.13, PyTorch 2.16.0 on CPU,
  ffmpeg 9.0.2 (native `aac` encoder).
- Writes only under `output/`. Network: PyPI, Hugging Face, GitHub (first run).

## Models and licences (checked 2026-12-29)

Weights and code are both free: the Hugging Face repository `facebook/audioseal`
(revision `3c19eba53390776cf2cc9ed5f6c9ac67ce72ecba`, not gated) declares
`license: mit`, and the upstream README's update of 2024-04-02 says the MIT
licence covers the weights. The README's own licence section names only the code,
and the model repository holds no LICENSE file.

| File | Bytes | SHA-256 | Licence |
| --- | --- | --- | --- |
| `huggingface.co/facebook/audioseal/resolve/<rev>/generator_base.pth` | 58805980 | `7a845b5fbe9364a63a3909d8ab3fe064d13a76ae4c2e983573e08c69b7b51748` | MIT |
| `.../detector_base.pth` | 34667641 | `8a78e8a83584113523e161fc599fcab10fd0e94c04d2eb9d2fa1e9ec91ab69d9` | MIT |
| `github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx` | 325505369 | `beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a` | Apache-2.0 |
| `.../model-files-v1.1/voices-v1.0.bin` | 28214398 | `bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d` | Apache-2.0 (model card; training audio not reviewed) |

The checkpoints are Python pickles loaded with `weights_only=False`: check the
hash before loading. Code: audioseal MIT (bundles Meta `audiocraft` and Kyutai
`moshi` modules with their own headers), PyTorch BSD-style. The test-input route
pulls in `phonemizer` and espeak-ng (GPL-3.0), not needed to use AudioSeal.

## Plan, before running

Written before the first run of AudioSeal on any input. Only package metadata,
model cards and library source had been read.

    examples/audioseal-speech-aac/run.sh --record
    examples/audioseal-speech-aac/run.sh

Chain per utterance: 16 kHz mono float WAV; `get_watermark` with the fixed
message `1011001110001111`; add it; `ffmpeg -c:a aac -b:a 64k` to M4A (a usual
mono speech/social encode); decode to float WAV; `detect_watermark` with its
defaults (`detection_threshold=0.5`, `message_threshold=0.5`).

`detect_watermark` returns the fraction of samples whose probability passes 0.5.
A file counts as marked when that fraction is above 0.5.

| Check | Limit and reason |
| --- | --- |
| marked, before AAC | all 6 fraction > 0.5 (precondition) |
| marked, after AAC | all 6 fraction > 0.5 (the claim) |
| unmarked, before and after AAC | all 6 fraction <= 0.5 (the claim) |
| message after AAC | all 6 equal the embedded 16 bits |
| SNR of marked against original, numpy | all 6 >= 20 dB; the AudioSeal paper reports about 26 dB SI-SNR, less a 6 dB margin for another corpus |
| AAC really applied | codec `aac`, decoded samples differ from the input |
| negative control | with unmarked files in the marked slot the checker must fail |

A failed check is kept as KNOWN FAIL. Probes (wrong sample rate, stereo, short,
silence, tones, 24 kb/s, 8 kHz, tempo, pitch, splice, default message) are
observations, not pass or fail; their outcomes are recorded as booleans.
Stop if a hash differs.

## Observation, 2026-12-29 (MAC-218F58.station)

**Pass**: all predeclared checks, on the recording run and two reruns (one
after deleting all of `output/`). Ranges below cover the runs; Kokoro is not
sample-identical between runs.

| Six utterances | Result |
| --- | --- |
| marked, before and after AAC 64k | fraction 1.0, message 6/6 exact |
| unmarked, before and after AAC | fraction at most 0.054 |
| SNR, marked against original | 26.0 to 31.9 dB |
| negative control | rejected |
| offline rerun (dead proxies, curl and the library download both fail) | same checks |

Spectrum pictures (`showspectrumpic`, utterance 0): original and marked look the
same; their difference is a faint band near 0.7 to 1.2 kHz and near 0 Hz that
follows the speech. Difference RMS 0.0030 against 0.061 for the speech. No
listening test.

### Probes (`probes.py`, recorded in `expected/probes.json`)

Apart from the two shape cases, none of these inputs was refused or warned about.

- **False positive**: unmarked speech in int16 range (x32768) reads as marked,
  fraction 0.86 to 0.93, 6/6. At x4 and x10 it does not.
- **Wrong rate**: 16 kHz marks fed to the detector as 8, 44.1 or 48 kHz samples
  are missed, 0/6. Resampled properly (via 8 or 48 kHz and back to 16): 6/6.
- **Rate the mark was made at matters**: marked on 24 kHz samples and read at
  24 kHz (also after AAC): 6/6; read at 16 or 48 kHz: 0/6. Marked at 48 kHz and
  read at 16 kHz: 0/6. Computing the mark at 16 kHz, upsampling only the mark
  and adding it to 48 kHz audio, then AAC, read at 16 kHz: 6/6.
- Pitch +-3% and +1% (resample trick): 0/6. Tempo +-5% (`atempo`): at most 1/6
  over the runs, though the message still read correctly in 5/6.
- Volume +6, -6, -12 dB: 6/6. -20 dB: 3/6.
- AAC 24k: 6/6.
- 0.5 s and 0.1 s clips (cut, then marked): detected 6/6; message at 0.1 s
  exact in only 4 to 6 of 6.
- Splice marked + unmarked: 99.9% of marked samples flagged, 2 to 3% of
  unmarked. The whole-file fraction (0.46) is below 0.5, so a one-number verdict
  says "not marked"; one marked utterance of four gives 0.24, message exact.
- Unmarked messages are arbitrary bits, not empty.
- No `message` given: a random one is drawn and reused by that generator
  object; it differed between processes.
- Stereo raises `TorchRuntimeError`, a 2-D tensor `IndexError`.
- Silence: unmarked 0.0, "marked" silence 1.0. A three-note chord: unmarked
  0.10, marked 1.0 (music is outside the claim).

### Deviations and side effects

- audioseal 0.2.1 does not import with torch 2.16.0 (2026-12-17):
  `AttributeError: module 'torch.jit' has no attribute 'script'`. Pinned torch
  2.15.0, which warns that `torch.jit.script` is deprecated. 0.2.2 not tried.
- Probes beyond the plan's list (volume, rates, scaled input) were added after
  the first recording; the gating checks and limits did not change.
- stderr carries torch deprecation and recompile-limit warnings.
- `output/` is about 1.7 GB (venv 0.9 GB). Nothing new appeared in `~/.cache`,
  `~/Library/Caches` or `~/Library/Application Support`. Without
  `AUDIOSEAL_CACHE_DIR` or `XDG_CACHE_HOME` the library would write
  `~/.cache/audioseal`.

Not established: natural speech, other voices or languages, a real platform's
re-encode, noise or music beds, removal attacks, audibility, streaming models,
GPU, Linux.
