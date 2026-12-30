#!/usr/bin/env bash
# A real react-spring spring is run to rest ahead of time in 1 ms updates, baked to a table, and looked up from t on seek.
# The table is compared with the closed-form damped-spring solution, and the box's position in the frames with the table.
# Every predeclared check is recorded; a false one is printed as KNOWN FAIL and the run passes only while it reproduces expected/summary.json.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
pnpm -s capture > output/capture.log 2>&1 || { cat output/capture.log >&2; exit 1; }
page_errors=$(grep -c '"event":"page\.' output/capture.log || true)

# Left edge and width of the box: the bounding box of non-transparent pixels.
: > output/boxes.txt
for frame in 0 3 8 15 89; do
  echo "$frame $(magick "output/frames/frame-$(printf '%04d' "$frame").png" -alpha extract -trim -format "%X %w" info:)" >> output/boxes.txt
done

python3 - "$page_errors" <<'PY'
import json, math, sys

ANALYTIC_TOLERANCE = 0.01
PIXEL_TOLERANCE = 6.0  # 1% of the 600 px travel
FPS = 30

bake = json.load(open("output/bake.json"))
report = json.load(open("output/report.json"))
samples, config = bake["samples"], bake["config"]
natural = math.sqrt(config["tension"] / config["mass"])
damping = config["friction"] / (2 * math.sqrt(config["tension"] * config["mass"]))
damped = natural * math.sqrt(1 - damping ** 2)
def analytic(seconds):
    return 1 - math.exp(-damping * natural * seconds) * (math.cos(damped * seconds) + damping * natural / damped * math.sin(damped * seconds))

# Milliseconds 1 to 16 are interpolated, not simulated (bake.ts), so the comparison starts at 17.
max_error = max(abs(samples[ms] - analytic(ms / 1000)) for ms in range(17, len(samples)))
peak_ms = max(range(len(samples)), key=lambda ms: samples[ms])
analytic_peak = 1 + math.exp(-damping * math.pi / math.sqrt(1 - damping ** 2))
analytic_peak_ms = 1000 * math.pi / damped

boxes = {int(frame): (float(x), int(width)) for frame, x, width in (row.split() for row in open("output/boxes.txt"))}
def table_x(frame):
    ms = frame * 1000 / FPS
    lower = int(ms)
    upper = min(len(samples) - 1, lower + 1)
    return bake["start_x_px"] + bake["travel_px"] * (samples[lower] + (samples[upper] - samples[lower]) * (ms - lower))
pixel_errors = {frame: round(abs(left - table_x(frame)), 2) for frame, (left, _) in boxes.items()}

checks = {
    "frames_90_at_1280x720": (report["frames"], report["width"], report["height"]) == (90, 1280, 720),
    "shuffled_matches_sequential": report["shuffled_matches_sequential"] is True,
    "no_page_errors": int(sys.argv[1]) == 0,
    "bake_has_3001_samples_starting_at_0": len(samples) == 3001 and samples[0] == 0,
    "second_bake_identical": bake["second_bake_identical"] is True,
    "bake_within_0_01_of_analytic_spring": max_error <= ANALYTIC_TOLERANCE,
    "overshoot_peak_within_0_01_and_10ms_of_analytic": abs(samples[peak_ms] - analytic_peak) <= 0.01 and abs(peak_ms - analytic_peak_ms) <= 10,
    "spring_idle_before_3s_and_rests_at_1": bake["idle_at_ms"] is not None and bake["idle_at_ms"] < 3000 and samples[-1] == 1,
    "box_starts_at_200px": boxes[0][0] == 200 and boxes[0][1] == 120,
    "box_follows_table_within_6px_at_frames_3_8_15": all(pixel_errors[frame] <= PIXEL_TOLERANCE for frame in (3, 8, 15)),
    "box_overshoots_past_800px_at_frame_8": boxes[8][0] > 800,
    "box_rests_at_800px": boxes[89][0] == 800,
}
summary = {
    "frames": report["frames"], "width": report["width"], "height": report["height"],
    "max_error_vs_analytic": round(max_error, 5),
    "peak": {"value": round(samples[peak_ms], 5), "ms": peak_ms, "analytic_value": round(analytic_peak, 5), "analytic_ms": round(analytic_peak_ms, 1)},
    "idle_at_ms": bake["idle_at_ms"],
    "box_left_px": {str(frame): left for frame, (left, _) in sorted(boxes.items())},
    "box_pixel_error": {str(frame): error for frame, error in sorted(pixel_errors.items())},
    "checks": checks,
}
json.dump(summary, open("output/summary.json", "w"), indent=2, sort_keys=True)
open("output/summary.json", "a").write("\n")
for name, holds in sorted(checks.items()):
    if not holds:
        print(f"KNOWN FAIL: {name}")
PY

magick output/frames/frame-0000.png output/frames/frame-0003.png output/frames/frame-0008.png output/frames/frame-0015.png output/frames/frame-0030.png output/frames/frame-0089.png -background '#808080' -alpha remove -resize 426x240 miff:- | magick montage - -tile 3x2 -geometry +4+4 output/contact.png

if [[ "${1:-}" == "--record" ]]; then cp output/summary.json expected/; echo "react-spring-baked-spring: recorded expectations"; exit 0; fi
diff -u expected/summary.json output/summary.json && echo "react-spring-baked-spring: OK ($(jq -r .frames_per_second output/report.json) fps)"
