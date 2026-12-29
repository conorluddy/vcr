# grav1synth: signalled film grain on a finished AV1 encode

## Intent and scope

- Tool: `grav1synth` 0.2.0 from crates.io (same source as tag v0.2.0), built from source by `build.sh`.
- Claim: deliberate film grain is added to a finished clean AV1 encode as signalled grain, without re-encoding, from an ISO strength or a hand-written table, and can be read back and removed.
- Not covered: macOS, natural footage, HDR (PQ), 4:2:2 and 4:4:4, hardware decoders, browsers and TVs, spatial layers, how the grain looks to a person at full size, `diff` filters.
- Input: made by `make_clip.py`: eight flat grey steps, a ramp, a moving title. No media is committed. The title uses Pillow's built-in font.
- Encoder: SVT-AV1 through FFmpeg `libsvtav1`, preset 8, CRF 35. Decoders: dav1d (grain off with `-filmgrain 0`, grain on) and libaom, both through FFmpeg.
- Side effects: `build.sh` downloads one crate archive, seven Ubuntu FFmpeg 6.1.1 `-dev` packages (unpacked, not installed) and the crates in the shipped `Cargo.lock`. Everything stays in ignored `output/`.

## Plan, before running

Written on 2026-12-29 after reading the 0.2.0 source and before the program was run on a video. The source made some failures likely; those checks are marked (F?). They stay checks because a production needs them.

Expected noise. AV1 specification 1.0.0 with Errata 1, section 7.18.3: noise added to a luma sample is `Round2(scale_lut(Y) * grain, ScalingShift)`; `scale_lut` interpolates the table's points linearly; grain is drawn from `Gaussian_Sequence`, "standard deviation of about 512", divided by `2^(12 - BitDepth + grain_scale_shift)`. With no auto-regressive filter, the expected standard deviation at grey Y is

    sd(Y) = scale_lut(Y) * 512 / 2^(12 - BitDepth + grain_scale_shift) / 2^ScalingShift

plus 1/12 of variance for the final rounding. For 8 bits and shift 8 that is scale / 8.

Noise is always the grain-on decode minus the grain-off decode of the same file. Tolerance, fixed now: 10 percent for every step.

Checks:

1. Grain off: dav1d frames equal the clean encode exactly, for ISO 800 and for the table, in MKV, MP4 and IVF.
2. Table strength: measured sd on each of eight grey steps is within 10 percent of the formula.
3. ISO strength: the same for `generate --iso 800`, using the points read back; ISO 3200 is stronger than ISO 800 on every step.
4. Two decoders: libaom and dav1d give identical grain-on frames.
5. Motion: the noise differs between neighbouring frames (correlation below 0.1) and two decodes are identical.
6. Size: the video grows by less than 64 bytes per frame.
7. Read back: `inspect` returns the points, coefficients and flags that were written.
8. Removed: decoded frames equal the clean encode with grain on; every video packet is byte-identical to the clean encode.
9. Twice: applying ISO grain and then the table gives the same frames as the table alone.
10. Container, MKV and MP4: same number of streams, same audio packets, video timestamps within 1 ms, duration within 1 frame, same colour tags.
11. Audio language and title tags survive, MKV and MP4. (F?)
12. Chroma: a table with Cb and Cr points gives the formula's sd in both planes; a luma-only table leaves chroma untouched.
13. 10-bit: check 1 and check 2 on a 10-bit encode.
14. Timed table: a table that changes at 1 s changes at frame 24, within one frame, in MKV, in MP4 (F?) and in IVF (F?).
15. Timed table read back: `inspect` gives the change at 1 s within one frame, from MKV. (F?)
16. Full range: in a full-range clip, black (0) and white (255) areas where the table asks for no grain stay unchanged. (F?)
17. Bad input: H.264 input, a missing input, a table with a broken second entry (F?), and an existing output without `-y` each give a non-zero exit. The same path for input and output gives a non-zero exit. (F?)
18. A failed run with `-y` leaves the previous output intact. (F?)
19. MP4 header: the sequence header copy in the `av1C` box agrees with the stream about film grain. (F?)
20. Estimate: `diff` of a losslessly stored grainy decode against the clean encode gives a table which, applied to the clean encode, has sd within 25 percent on every step.

Recorded without a pass mark: a table that ends before the clip; whole-file byte identity after `remove`; clip width not a multiple of 64 with `diff`; whether FFmpeg re-encoding bakes the grain in.

Wrong-input proof: check 2 is repeated against a table with doubled strengths and against the clean file; both must fail.

Stop conditions: the program does not build, or check 1 fails for a plain MKV.

Reproduce: `examples/grav1synth-grain-table/run.sh`, then open `output/contact.png`.

## Observation, after running

- Date and machine: 2026-12-29, host `vm`, Ubuntu 24.04, Linux x86_64.
- Versions: grav1synth 0.2.0 (crates.io, 2026-02-28), av1-grain 0.4.1, cargo 1.100.1; FFmpeg 6.1.1-3ubuntu5 with libsvtav1 1.7.0, dav1d 1.4.1, libaom 3.8.2; numpy 2.5.5, Pillow 13.0.0.
- Build: 2 min 20 s to 4 min 30 s on two jobs, 1.5 MB of headers from the `-dev` packages. The runtime FFmpeg libraries on this machine are a patched rebuild of the same 6.1.1-3ubuntu5 package; the headers are Ubuntu's own. A run without the build takes about 31 s.
- Licences: grav1synth is MIT. Its 126 dependency crates (build tools included) are permissive; `ffmpeg-the-third` and `ffmpeg-sys-the-third` are WTFPL. The program links libavformat, libavcodec and libavutil dynamically, and Ubuntu builds them with `--enable-gpl`, so this binary together with those libraries is GPL-2.0-or-later. Using it does not affect the video.
- Result: partial, 17 of 30 checks pass.

| Check | Observed |
| --- | --- |
| 01 grain off | equal to the clean encode in every pixel, both kinds of grain, three containers |
| 02 table strength | 2.02, 5.41, 8.62, 11.97, 9.98, 7.99, 6.01, 4.13 against 2.02, 5.41, 8.63, 12.00, 10.00, 8.00, 6.00, 4.14; worst 0.24% |
| 02b wrong inputs | doubled table is 51% off, clean file 100% off: both rejected |
| 03 ISO strength | worst step 3.0% (ISO 800), 0.6% (ISO 3200) |
| 03b ISO 3200 above ISO 800 | **fail**: equal noise (0.43) on two steps. At 640x360 the scales are 2 to 4 of 255 and round to the same number |
| 04 two decoders | identical |
| 05 motion | largest correlation between neighbouring frames 0.027; repeat identical |
| 06 size | 5,443 to 6,165 bytes for 48 frames (15 a frame); ISO 7,029 (33 a frame) |
| 07 read back | identical points, coefficients and flags; the seed and the times differ |
| 08 remove | pixels and every video packet identical; whole files differ in container headers |
| 09 twice | the second replaces the first |
| 10 container | pass; MKV and MP4 |
| 11 tags | **fail**: audio language lost in both; film title kept |
| 12 chroma | Cb 6.01 against 6.00, Cr 10.00 against 10.00 |
| 13 10-bit | grain off exact; worst 0.2% |
| 14 timed table | **fail** in all three. MKV: changes at frame 25, then frame 32 has the old strength. MP4: changes at frame 3, 40 frames have no grain. IVF: never changes |
| 15 timed read back | **fail**: 1 s comes back as 2 s |
| 16 full range | **fail**: black 0 becomes 16, white 255 becomes 235 |
| 17 exits | **fail** for a broken second entry and for input = output: both exit 0. H.264 input is a crash (101) |
| 18 previous output | **fail**: destroyed by H.264 input and by a bad table |
| 19 MP4 header | **fail**: `av1C` says no grain; the MKV header too |
| 20 estimate | **fail**: 28% too strong on the darkest step (2.58 for 2.02); the other seven are within 20% |

Causes, from the 0.2.0 source: packet times are taken as milliseconds whatever the container's time base (14); a hidden frame gets the grain of the packet that carries it, not of the moment it is shown (14, MKV); entry times are rounded up to whole seconds (15); the clip-to-restricted-range flag is always set (16); stream headers are copied from the input (19); the output is opened before the table is read (18).

Recorded besides:

- A table that ends at 0.5 s leaves 33 of 48 frames bare, exit 0, no message.
- `inspect` on a file without grain exits 0 and writes nothing.
- `generate` leaves chroma alone unless `--chroma` is given.
- Re-encoding with FFmpeg bakes the grain into the pixels. `-filmgrain 0` and `-export_side_data film_grain` show the clean picture.
- `diff` on 1080x1920 stops with "data length mismatch". A 626-wide clip did the same in a trial; 640 worked.
- An encode with several tile groups (libaom `num-tile-groups=4`) crashes the program, exit 101.

Changes after the first run:

- The plan's flat 1/12 for rounding was replaced by working out `Round2` exactly, before any noise was measured, because ISO 800 noise is smaller than one level.
- Check 14 was made stricter: it looked only for the first loud frame and MKV passed. A look at every frame showed frame 32 falling back, so later frames at the old strength now fail it. The count went from 18 to 17.
- Added as records, not checks: the route MKV, IVF, MP4 (flag, language, title, timestamps and frames all right); a keyframe on the change with the first entry ending one tick early (`tables/timed-exact.tbl`), which changes at exactly frame 24 with no stray frame; ISO points at 1920x1080; tile groups; 1080x1920 `diff`; `-export_side_data`.

What was seen in `output/contact.png`: eight grey steps, a ramp and the title "GRAIN, SIGNALLED". With the table, grain is absent-looking on the darkest step, strongest on the fourth and fades towards white; it lies over the ramp too. The amplified difference shows even, fine noise with visible step edges where the strength changes. ISO 3200 at this size is hardly visible even amplified six times. The removed frame looks like the clean one. The full-range frame has dark grey for black and light grey for white.

What this does not establish: how the grain looks at full size or on natural pictures, browsers, phones, TVs or hardware decoders, macOS, PQ, other encoders than SVT-AV1 1.7.0 (one libaom 3.8.2 clip kept its pixels in a trial), long films, chapters and subtitle tracks.
