TITLE = "LO TIDE"
FRAME_COUNT = 9
PAGE = (960, 320)
FONT_SIZE = 160
ORIGIN = (60, 90)


def axesAt(frame):
    t = frame / (FRAME_COUNT - 1)
    return {"wght": 100 + 800 * t, "wdth": 125 - 50 * t}
