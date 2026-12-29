---
name: audioseal
description: Watermark synthetic speech with AudioSeal and detect the mark later. Load before marking or checking audio; wrong sample rate or scale gives wrong answers with no error.
---

## Use cases and limits

Mark narration before mixing and encoding. Proven on macOS arm64 CPU,
audioseal 0.2.1, synthetic speech at 16 kHz through AAC 64k (and 24k):
detected 6/6 with the 16-bit message; unmarked at most 0.054; SNR 26 to 32 dB.

Silent wrong answers:

- **int16-range samples (not -1..1): unmarked speech reads as marked** (0.86 to
  0.93).
- **Nothing is resampled.** Feed both models 16 kHz. 16 kHz marks passed as
  8/44.1/48 kHz samples: 0/6. `sample_rate=` does nothing.
- A mark made on 24 kHz samples is read at 24 kHz only (6/6); at 16 or 48 kHz:
  0/6. Same for 48 kHz read at 16.
- Pitch +1% or +-3%: 0/6. Tempo +-5%: at most 1/6. -20 dB gain: 3/6.
- The score is the share of samples flagged, not a confidence: one marked
  utterance of four scores 0.24. For mixed files read per-sample scores.
- A message comes back for unmarked audio too: read it only after detection.
- With no `message`, a random one is drawn per generator object.
- 0.1 s clips detect but the message is sometimes wrong.

Not covered: music (by upstream), natural speech, real platform re-encodes,
removal attacks, audibility by ear. For file provenance use c2patool.

## Capability map

Exercised: `AudioSeal.load_generator("audioseal_wm_16bits")`,
`get_watermark`, `load_detector("audioseal_detector_16bits")`,
`detect_watermark`, per-sample `detector(x)`. Untested: streaming models
(`*_streaming`, 320-sample frames), training, GPU.

## Install and doctor

```bash
uv pip install audioseal==0.2.1 torch==2.15.0   # 0.2.1 fails to import on torch 2.16
python -c "import audioseal"
```

`vcr doctor` does not check it. Set `AUDIOSEAL_CACHE_DIR`, else it writes
`~/.cache/audioseal`. Weights and code are MIT (model card and README). The
checkpoints are pickles: verify the hashes in the example.

## Smoke test

```bash
examples/audioseal-speech-aac/run.sh
# expect: audioseal-speech-aac: OK
```

## Recipe

```python
# x: float32 torch tensor (1, 1, samples), 16 kHz, -1..1
bits = torch.tensor([[1,0,1,1,0,0,1,1,1,0,0,0,1,1,1,1]])
with torch.no_grad():
    marked = x + generator.get_watermark(x, message=bits)
    fraction, message = detector.detect_watermark(marked)  # > 0.5: marked
```

For 48 kHz delivery, compute the mark at 16 kHz, resample only the mark to
48 kHz, add it to the original, and resample to 16 kHz to detect (6/6 after
AAC).

## Troubleshooting

- `torch.jit has no attribute 'script'`: use torch 2.15.0.
- `TorchRuntimeError` or `IndexError`: the tensor must be (batch, 1, samples);
  downmix stereo first.

## Official docs

- https://github.com/facebookresearch/audioseal
- https://huggingface.co/facebook/audioseal
