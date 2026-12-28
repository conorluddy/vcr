"""The fixture's subject: a word whose weight and tracking are a pure function of the frame number."""
import os
from coldtype import *

RECT = Rect(960, 240)
N = 25
FONT = Font(os.environ["FIXTURE_FONT"])  # Font(path) raises when missing; a plain string would not


def frame(i):
    t = i / (N - 1)
    return StSt("Waveform", FONT, 160, wght=t, tu=120 * (1 - t)).translate(24, 66).f(hsl(0.6, 0.8, 0.4))


@animation(RECT, timeline=Timeline(N, fps=25), fmt="svg")
def word(f):
    return frame(f.i)
