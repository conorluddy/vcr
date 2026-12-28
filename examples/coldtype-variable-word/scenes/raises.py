import os
from coldtype import *


@animation((960, 240), timeline=Timeline(25, fps=25), fmt="svg")
def word(f):
    if f.i == 5:
        raise ValueError("frame 5 is broken on purpose")
    return StSt("Waveform", Font(os.environ["FIXTURE_FONT"]), 160)
