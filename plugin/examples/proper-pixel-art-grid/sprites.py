"""Authored sprites: small grids of palette indices. Index -1 is transparent."""
import numpy as np

# Left half only; mirrored, then the marks below break the symmetry.
LANTERN = """
..........
........oo
.......oyy
......oo..
.....oo...
.....o....
....oooooo
...oyyyyyy
...oooooooo
....orrrrr
....orlggg
...orrlggg
...orrlggw
...orrlgww
...orrlgww
...orrlgww
...orrlggw
...orrlggg
....orlggg
....orrrrr
...oooooooo
...oyyyyyy
..oooooooo
..obbbbbbb
..oooooooo
..........
"""
CRITTER = """
...oo....
..oppo...
..opppo..
...opppoo
...oppppp
..opppppp
..oppwwpp
..oppwkpp
..opppppp
.oppppppp
.opptppnn
.opptttpp
..opptttt
...oppppp
...oo.opp
..ooo.ooo
"""
LANTERN_PALETTE = dict(zip(".oyrlgwbx", [
    (38, 44, 82), (18, 16, 28), (222, 170, 58), (176, 52, 48), (232, 120, 52),
    (250, 196, 84), (255, 244, 198), (92, 62, 48), (110, 190, 210)]))
CRITTER_PALETTE = dict(zip("opwktnd", [
    (30, 26, 44), (126, 92, 190), (244, 244, 250), (20, 120, 130), (206, 178, 236),
    (226, 90, 120), (84, 58, 140)]))


def _parse(text, keys, half):
    rows = [list(line.ljust(half, ".")[:half]) for line in text.strip("\n").split("\n")]
    rows = [row + row[::-1] for row in rows]
    return np.array([[keys.index(c) if c in keys else -1 for c in row] for row in rows])


def lantern():
    keys = "".join(LANTERN_PALETTE)
    grid = _parse(LANTERN, keys, 10)
    for x, y in ((2, 3), (17, 6), (1, 15), (18, 18)):  # single-pixel sparks
        grid[y, x] = keys.index("x")
    grid[13, 5] = keys.index("w")
    return grid, list(LANTERN_PALETTE.values())


def critter():
    keys = "".join(CRITTER_PALETTE)
    grid = _parse(CRITTER, keys, 9)
    for x, y in ((12, 9), (13, 10), (12, 11), (4, 13)):  # shading, one side only
        grid[y, x] = keys.index("d")
    return grid, list(CRITTER_PALETTE.values())


SCENE_PALETTE = [(24, 30, 66), (52, 60, 116), (240, 226, 170), (250, 250, 240), (34, 82, 70),
                 (20, 52, 52), (122, 84, 60), (232, 142, 60), (74, 126, 82), (150, 60, 66)]


def scene():
    """48x32: a flat night sky, stars of one pixel, a moon, two hills and a cabin."""
    w, h = 48, 32
    grid = np.zeros((h, w), int)
    y, x = np.mgrid[0:h, 0:w]
    grid[y > 15] = 1
    grid[(x - 37) ** 2 + (y - 7) ** 2 <= 18] = 2
    for sx, sy in ((4, 3), (11, 8), (17, 2), (23, 6), (28, 11), (44, 14), (7, 13)):
        grid[sy, sx] = 3
    hill = np.array([22 - round(5 * np.sin((c + 3) / 9)) for c in range(w)])
    front = np.array([27 - round(2 * np.sin(c / 5)) for c in range(w)])
    grid[y >= hill[x]] = 4
    grid[y >= front[x]] = 5
    grid[(y >= 28) & ((x + y) % 7 == 0)] = 8
    grid[19:26, 17:26] = 6
    for i in range(6):
        grid[14 + i, 21 - i:22 + i] = 9
    grid[21:23, 19:21] = 7
    grid[21:26, 23] = 5
    return grid, SCENE_PALETTE


def ground_clip(frames=48, held=(16, 22)):
    """25x19 clip: the lantern spark drifts, the critter walks two cells a step, one held pose."""
    w, h = 25, 19
    body, palette = critter()
    body = body[::2, ::2]  # 9x8
    colours = [(38, 44, 82), (74, 126, 82), (34, 82, 70), (250, 196, 84)] + palette
    clip = []
    for f in range(frames):
        t = held[0] if held[0] <= f < held[1] else f
        grid = np.zeros((h, w), int)
        grid[14:] = 1
        grid[14, ::3] = 2
        grid[17, 1::4] = 2
        grid[2 + (t // 4) % 4, 21] = 3
        left = min(t // 2, w - 9) if t < 32 else max(0, 16 - (t - 32))
        top = 6 - (t % 4 == 1)
        area = grid[top:top + 8, left:left + 9]
        area[body >= 0] = body[body >= 0] + 4
        clip.append(grid)
    return clip, colours
