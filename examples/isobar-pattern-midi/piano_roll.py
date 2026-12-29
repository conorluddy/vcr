"""Draw a piano roll from the byte reader's notes. Usage: piano_roll.py IN.mid OUT.png"""
import sys

from PIL import Image, ImageDraw, ImageFont

from midi_bytes import read_midi, seconds
from spec import FPS, FRAMES

LEFT, TOP, SCALE, ROW, LOW, HIGH = 70, 46, 6, 13, 35, 82
COLOURS = [(215, 82, 48), (52, 110, 180), (60, 60, 60)]


def main(source, target):
    _, division, tracks = read_midi(source)
    tempos = tracks[0].tempos
    bottom = TOP + (HIGH - LOW + 1) * ROW
    image = Image.new("RGB", (LEFT + FRAMES * SCALE + 30, bottom + 40), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(14)
    row_of = lambda pitch: bottom - (pitch - LOW + 1) * ROW
    for pitch in range(LOW, HIGH + 1):
        if pitch % 12 in (1, 3, 6, 8, 10):
            draw.rectangle((LEFT, row_of(pitch), LEFT + FRAMES * SCALE, row_of(pitch) + ROW), fill=(240, 240, 240))
        if pitch % 12 in (0, 9):
            draw.text((14, row_of(pitch) - 3), f"{'C' if pitch % 12 == 0 else 'A'}{pitch // 12 - 1} {pitch}", fill="black", font=font)
    for beat in range(13):
        x = LEFT + beat * 16 * SCALE
        draw.line((x, TOP, x, bottom), fill=(120, 120, 120) if beat % 4 == 0 else (210, 210, 210), width=2 if beat % 4 == 0 else 1)
        draw.text((x - 8, bottom + 6), str(beat * 16), fill="black", font=font)
    draw.text((LEFT, bottom + 22), "frame at 24 fps (one line per beat, 90 BPM)", fill="black", font=font)
    x_of = lambda tick: LEFT + seconds(tick, division, tempos) * FPS * SCALE
    for index, (track, colour) in reversed(list(enumerate(zip(tracks[1:], COLOURS)))):  # lead on top
        draw.text((LEFT + index * 220, 14), f"{track.name}: {len(track.notes)} notes", fill=colour, font=font)
        for on, off, pitch, _, _ in track.notes:
            inset = 1 if index == 1 else 4
            draw.rectangle((x_of(on), row_of(pitch) + inset - 1, x_of(off), row_of(pitch) + ROW - inset + 1), fill=colour)
    image.save(target)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
