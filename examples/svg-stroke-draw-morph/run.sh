#!/usr/bin/env bash
# Inline SVG stroke-draw (stroke-dashoffset from getTotalLength) and path morph (interpolated d), no library, captured with alpha.
# Coverage is read from the frames' alpha and compared with geometry computed here, independently of the browser.
# Every predeclared check is recorded; a false one is printed as KNOWN FAIL and the run passes only while it reproduces expected/summary.json.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
pnpm -s capture > output/capture.log 2>&1 || { cat output/capture.log >&2; exit 1; }

LINE_CROP="480x440+700+140"
MORPH_CROP="240x240+200+240"
# Covered area in pixels: mean alpha times the crop's pixel count.
coverage() { magick "output/frames/frame-$(printf '%04d' "$1").png" -crop "$2" +repage -alpha extract -format "%[fx:mean*w*h]" info:; }
alpha_range=$(magick output/frames/frame-0045.png -alpha extract -format "%[fx:minima] %[fx:maxima]" info:)

{
  for frame in 0 15 30 45 60 89; do echo "line $frame $(coverage "$frame" "$LINE_CROP")"; done
  for frame in 0 15 45 75 89; do echo "morph $frame $(coverage "$frame" "$MORPH_CROP")"; done
} > output/coverage.txt

python3 - "$alpha_range" <<'PY'
import json, math, sys

STROKE_WIDTH = 16
SQUARE_AREA = 200 * 200
CIRCLE_AREA = math.pi * 100 ** 2

def cubic_length(p0, p1, p2, p3, steps=20000):
    point = lambda t: tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3))
    points = [point(i / steps) for i in range(steps + 1)]
    return sum(math.dist(points[i], points[i + 1]) for i in range(steps))

def cubic_point(p0, p1, p2, p3, t):
    return tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3))

def closed_cubics_area(points, steps=4000):
    """Area of a closed path of cubic segments (shoelace over a fine polyline); points are start, then three per segment."""
    doubled = 0.0
    for segment in range((len(points) - 1) // 3):
        controls = points[3 * segment:3 * segment + 4]
        previous = cubic_point(*controls, 0)
        for step in range(1, steps + 1):
            current = cubic_point(*controls, step / steps)
            doubled += previous[0] * current[1] - current[0] * previous[1]
            previous = current
    return abs(doubled) / 2

# The scene's two shapes, rebuilt here from the same constants so the browser's rendering is checked against independent geometry.
CENTRE_X, CENTRE_Y, HALF_SIDE, RADIUS = 320, 360, 100, 100
KAPPA = 0.5522847498307936 * RADIUS
def straight(start, end):
    return [(start[0] + (end[0] - start[0]) / 3, start[1] + (end[1] - start[1]) / 3), (start[0] + 2 * (end[0] - start[0]) / 3, start[1] + 2 * (end[1] - start[1]) / 3), end]
corners = [(CENTRE_X + sx * HALF_SIDE, CENTRE_Y + sy * HALF_SIDE) for sx, sy in ((1, -1), (1, 1), (-1, 1), (-1, -1))]
SQUARE = [corners[3]] + straight(corners[3], corners[0]) + straight(corners[0], corners[1]) + straight(corners[1], corners[2]) + straight(corners[2], corners[3])
CIRCLE = [(CENTRE_X, CENTRE_Y - RADIUS), (CENTRE_X + KAPPA, CENTRE_Y - RADIUS), (CENTRE_X + RADIUS, CENTRE_Y - KAPPA), (CENTRE_X + RADIUS, CENTRE_Y),
          (CENTRE_X + RADIUS, CENTRE_Y + KAPPA), (CENTRE_X + KAPPA, CENTRE_Y + RADIUS), (CENTRE_X, CENTRE_Y + RADIUS),
          (CENTRE_X - KAPPA, CENTRE_Y + RADIUS), (CENTRE_X - RADIUS, CENTRE_Y + KAPPA), (CENTRE_X - RADIUS, CENTRE_Y),
          (CENTRE_X - RADIUS, CENTRE_Y - KAPPA), (CENTRE_X - KAPPA, CENTRE_Y - RADIUS), (CENTRE_X, CENTRE_Y - RADIUS)]
# Frame 45 is t = 1.5 s, halfway through the 0.5 s to 2.5 s morph.
mid_morph_area = closed_cubics_area([(a[0] + (b[0] - a[0]) * 0.5, a[1] + (b[1] - a[1]) * 0.5) for a, b in zip(SQUARE, CIRCLE)])

line_length = cubic_length((720, 560), (820, 160), (1060, 160), (1160, 560))
report = json.load(open("output/report.json"))
line, morph = {}, {}
for kind, frame, value in (row.split() for row in open("output/coverage.txt")):
    (line if kind == "line" else morph)[int(frame)] = float(value)
alpha_min, alpha_max = (float(value) for value in sys.argv[1].split())
within = lambda value, target, fraction: abs(value - target) <= fraction * target

checks = {
    "frames_90_at_1280x720": (report["frames"], report["width"], report["height"]) == (90, 1280, 720),
    "shuffled_matches_sequential": report["shuffled_matches_sequential"] is True,
    "frame_45_alpha_spans_0_to_1": (alpha_min, alpha_max) == (0.0, 1.0),
    "line_absent_at_frame_0": line[0] == 0.0,
    "line_coverage_strictly_increases_to_frame_60": line[0] < line[15] < line[30] < line[45] < line[60],
    "line_full_coverage_within_1pct_of_length_times_width": within(line[60], line_length * STROKE_WIDTH, 0.01),
    "line_half_drawn_at_frame_30_within_3pct": within(line[30], line[60] / 2, 0.03),
    "line_unchanged_after_draw_ends": line[60] == line[89],
    "morph_is_square_until_frame_15_within_half_pct": within(morph[0], SQUARE_AREA, 0.005) and morph[0] == morph[15],
    "morph_is_circle_from_frame_75_within_1pct": within(morph[75], CIRCLE_AREA, 0.01) and morph[75] == morph[89],
    "morph_mid_area_within_1pct_of_interpolated_path": within(morph[45], mid_morph_area, 0.01),
    "last_two_frames_identical": report["hashes"][-1] == report["hashes"][-2],
}
summary = {
    "frames": report["frames"], "width": report["width"], "height": report["height"],
    "expected_line_length_px": round(line_length, 2),
    "expected_mid_morph_area_px": round(mid_morph_area, 1),
    "line_coverage_px": {str(frame): round(value, 1) for frame, value in sorted(line.items())},
    "morph_coverage_px": {str(frame): round(value, 1) for frame, value in sorted(morph.items())},
    "checks": checks,
}
json.dump(summary, open("output/summary.json", "w"), indent=2, sort_keys=True)
open("output/summary.json", "a").write("\n")
for name, holds in sorted(checks.items()):
    if not holds:
        print(f"KNOWN FAIL: {name}")
PY

magick output/frames/frame-0000.png output/frames/frame-0015.png output/frames/frame-0030.png output/frames/frame-0045.png output/frames/frame-0060.png output/frames/frame-0089.png -background '#808080' -alpha remove -resize 426x240 miff:- | magick montage - -tile 3x2 -geometry +4+4 output/contact.png

if [[ "${1:-}" == "--record" ]]; then cp output/summary.json expected/; echo "svg-stroke-draw-morph: recorded expectations"; exit 0; fi
diff -u expected/summary.json output/summary.json && echo "svg-stroke-draw-morph: OK ($(jq -r .frames_per_second output/report.json) fps)"
