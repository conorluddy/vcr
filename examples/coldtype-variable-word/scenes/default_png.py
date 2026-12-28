"""No fmt, so coldtype's default (PNG through Skia) applies."""
import os
from coldtype import *


@animation((960, 240), timeline=Timeline(3, fps=25))
def word(f):
    return StSt("Waveform", Font(os.environ["FIXTURE_FONT"]), 160)
