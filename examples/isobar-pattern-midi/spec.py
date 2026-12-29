"""The notes the patterns should give, typed by hand as (on tick, off tick, MIDI note, velocity, channel).
480 ticks per beat. Nothing here is computed by isobar. A minor from A4: 69 71 72 74 76 77 79, then 81."""

TICKS_PER_BEAT = 480
BPM = 90
FPS = 24
END_TICK = 5760  # 12 beats
FRAMES = 192  # 12 beats at 90 BPM = 8 s; 16 frames per beat

LEAD = [
    # Bar 1, eighths of 240 ticks, half length; the fourth is a rest but still uses up a velocity.
    (0, 120, 69, 100, 0), (240, 360, 72, 80, 0), (480, 600, 76, 60, 0),
    (960, 1080, 81, 100, 0), (1200, 1320, 76, 80, 0), (1440, 1560, 72, 60, 0), (1680, 1800, 67, 40, 0),
    # Bar 2, eighth triplets of 160 ticks, half length.
    (1920, 2000, 69, 100, 0), (2080, 2160, 71, 80, 0), (2240, 2320, 72, 60, 0),
    (2400, 2480, 69, 40, 0), (2560, 2640, 71, 100, 0), (2720, 2800, 72, 80, 0),
    (2880, 2960, 69, 60, 0), (3040, 3120, 71, 40, 0), (3200, 3280, 72, 100, 0),
    (3360, 3440, 69, 80, 0), (3520, 3600, 71, 60, 0), (3680, 3760, 72, 40, 0),
    # Bar 3, two half notes, half length.
    (3840, 4320, 76, 100, 0), (4800, 5280, 69, 80, 0),
]
PADS = [
    # A minor, F major, D minor; 1920 ticks each, held for nine tenths (1728).
    (0, 1728, 57, 50, 1), (0, 1728, 60, 50, 1), (0, 1728, 64, 50, 1),
    (1920, 3648, 65, 50, 1), (1920, 3648, 69, 50, 1), (1920, 3648, 72, 50, 1),
    (3840, 5568, 62, 50, 1), (3840, 5568, 65, 50, 1), (3840, 5568, 69, 50, 1),
]
KICK = [
    # x . x x . x x .  on eighths, a quarter of an eighth long.
    (0, 60, 36, 90, 9), (480, 540, 36, 90, 9), (720, 780, 36, 90, 9), (1200, 1260, 36, 90, 9), (1440, 1500, 36, 90, 9),
    (1920, 1980, 36, 90, 9), (2400, 2460, 36, 90, 9), (2640, 2700, 36, 90, 9), (3120, 3180, 36, 90, 9), (3360, 3420, 36, 90, 9),
    (3840, 3900, 36, 90, 9), (4320, 4380, 36, 90, 9), (4560, 4620, 36, 90, 9), (5040, 5100, 36, 90, 9), (5280, 5340, 36, 90, 9),
]
PARTS = {"lead": LEAD, "pads": PADS, "kick": KICK}
ALL = sorted(LEAD + PADS + KICK)

# Toussaint, "The Euclidean Algorithm Generates Traditional Musical Rhythms" (2005).
PUBLISHED_EUCLID = {(3, 8): "x..x..x.", (5, 8): "x.xx.xx."}
