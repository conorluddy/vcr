"""Writes the test modules byte by byte: a ProTracker MOD and a FastTracker 2 XM of the same score.

Also holds the formulas for what each note should sound like. Layouts and constants are typed from
the format documents, not taken from libopenmpt.
"""

import math
import struct
from dataclasses import dataclass, replace

ROWS = 64
SPEED = 6  # ticks per row
BPM = {"A": 125, "B": 150}
ORDER = "ABABA"
NOTE_EVERY_ROWS = 4
NOTE_LENGTH_ROWS = 3
# Semitones above C, one note per 4 rows.
MELODY = {
    "A": [0, 4, 7, 12, 9, 7, 4, 2, 0, 3, 7, 10, 12, 10, 7, 3],
    "B": [5, 9, 12, 17, 14, 12, 9, 7, 5, 8, 12, 15, 17, 15, 11, 2],
}
SAMPLE_LENGTH = 32
PAL_CLOCK_HZ = 7093789.2 / 2
PERIODS = [428, 404, 381, 360, 339, 320, 302, 285, 269, 254, 240, 226, 214, 202, 190, 180, 170, 160, 151, 143, 135, 127, 120, 113]
XM_PANS = [0x00, 0x40, 0x80, 0xFF]
XM_C4 = 49
XM_KEY_OFF = 97


@dataclass(frozen=True)
class Event:
    row: int
    channel: int
    semitone: int
    volume: int
    length_rows: int = NOTE_LENGTH_ROWS


@dataclass(frozen=True)
class Song:
    """patterns: name -> (bpm, events, row 63 jump target or None)."""

    patterns: dict
    order: str = ORDER

    def pattern_index(self, name: str) -> int:
        return sorted(self.patterns).index(name)


# === PUBLIC API ===


def score() -> Song:
    patterns = {}
    for name, semitones in MELODY.items():
        events = [Event(slot * NOTE_EVERY_ROWS, slot % 4, semitone, 32 if slot % 3 == 2 else 64) for slot, semitone in enumerate(semitones)]
        patterns[name] = (BPM[name], events, None)
    return Song(patterns)


def edit_pattern(song: Song, name: str, bpm=None, events=None, jump=None) -> Song:
    old_bpm, old_events, old_jump = song.patterns[name]
    return replace(song, patterns={**song.patterns, name: (bpm or old_bpm, events or old_events, old_jump if jump is None else jump)})


def expected_notes(song: Song, kind: str) -> tuple[list[dict], float]:
    """What the score's own numbers say: every note's start, stop, pitch and pan, and the song length."""
    notes, start = [], 0.0
    for name in song.order:
        bpm, events, _ = song.patterns[name]
        row_s = SPEED * 2.5 / bpm
        for event in events:
            rate = PAL_CLOCK_HZ / PERIODS[event.semitone] if kind == "mod" else 8363 * 2 ** (event.semitone / 12)
            notes.append({
                "start": start + event.row * row_s,
                "stop": start + (event.row + event.length_rows) * row_s,
                "hz": rate / SAMPLE_LENGTH,
                "volume": event.volume,
                "gains": side_gains(kind, event.channel),
            })
        start += ROWS * row_s
    return notes, start


def side_gains(kind: str, channel: int) -> tuple[float, float]:
    if kind == "mod":
        return (1.0, 0.0) if channel in (0, 3) else (0.0, 1.0)
    pan = XM_PANS[channel]
    return math.sqrt((256 - pan) / 256), math.sqrt(pan / 256)


def write_mod(song: Song) -> bytes:
    sample = bytes(round(127 * math.sin(2 * math.pi * i / SAMPLE_LENGTH)) & 0xFF for i in range(SAMPLE_LENGTH))
    header = b"vcr fixture".ljust(20, b"\0")
    # name, length in words, finetune, volume, loop start and loop length in words
    header += struct.pack(">22sHBBHH", b"sine 32", SAMPLE_LENGTH // 2, 0, 64, 0, SAMPLE_LENGTH // 2)
    header += struct.pack(">22sHBBHH", b"", 0, 0, 0, 0, 1) * 30
    header += bytes([len(song.order), 127]) + bytes(song.pattern_index(name) for name in song.order).ljust(128, b"\0") + b"M.K."
    body = b""
    for name in sorted(song.patterns):
        bpm, events, jump = song.patterns[name]
        cells = {}
        for event in events:
            cells[event.row, event.channel] = (PERIODS[event.semitone], 1, 0xC, event.volume)
            if event.row + event.length_rows < ROWS:
                cells[event.row + event.length_rows, event.channel] = (0, 0, 0xC, 0)
        cells[0, 3] = (0, 0, 0xF, bpm)
        if jump is not None:
            cells[ROWS - 1, 0] = (0, 0, 0xB, jump)
        for row in range(ROWS):
            for channel in range(4):
                period, instrument, effect, value = cells.get((row, channel), (0, 0, 0, 0))
                body += bytes([(instrument & 0xF0) | period >> 8, period & 0xFF, (instrument & 0xF) << 4 | effect, value])
    return header + body + sample


def write_xm(song: Song, channels: int = 4, ft2_name: bool = False) -> bytes:
    """ft2_name writes the sample name as FastTracker 2 does: padded with spaces, its length in the "reserved" byte."""
    sample_name, name_length = (b"sine 32".ljust(22), 7) if ft2_name else (b"sine 32", 0)
    order = bytes(song.pattern_index(name) for name in song.order).ljust(256, b"\0")
    # The tracker name is what the format document prescribes; players choose the pan law from it.
    header = struct.pack("<17s20sB20sH", b"Extended Module: ", b"vcr fixture".ljust(20), 0x1A, b"FastTracker v2.00".ljust(20), 0x0104)
    header += struct.pack("<IHHHHHHHH", 276, len(song.order), 0, channels, len(song.patterns), 1, 1, SPEED, 125) + order
    body = b""
    for name in sorted(song.patterns):
        bpm, events, jump = song.patterns[name]
        cells = {}
        for event in events:
            pan = XM_PANS[event.channel] if channels == 4 else 0x80
            cells[event.row, event.channel] = (XM_C4 + event.semitone, 1, 0x10 + event.volume, 0x8, pan)
            if event.row + event.length_rows < ROWS:
                cells[event.row + event.length_rows, event.channel] = (XM_KEY_OFF, 0, 0, 0, 0)
        cells[0, channels - 1] = cells.get((0, channels - 1), (0, 0, 0))[:3] + (0xF, bpm)
        if jump is not None:
            cells[ROWS - 1, 0] = (0, 0, 0, 0xB, jump)
        packed = b"".join(bytes(cells.get((row, channel), (0,) * 5)) if (row, channel) in cells else b"\x80" for row in range(ROWS) for channel in range(channels))
        body += struct.pack("<IBHH", 9, 0, ROWS, len(packed)) + packed
    wave = [round(32000 * math.sin(2 * math.pi * i / SAMPLE_LENGTH)) for i in range(SAMPLE_LENGTH)]
    deltas = struct.pack(f"<{SAMPLE_LENGTH}H", *((value - before) & 0xFFFF for before, value in zip([0, *wave], wave)))
    instrument = struct.pack("<I22sBH", 263, b"sine 32", 0, 1) + struct.pack("<I", 40) + bytes(263 - 33)
    # length, loop start, loop length (bytes), volume, finetune, type (forward loop, 16-bit), pan, relative note
    instrument += struct.pack("<IIIBbBBbB22s", SAMPLE_LENGTH * 2, 0, SAMPLE_LENGTH * 2, 64, 0, 0x11, 0x80, 0, name_length, sample_name)
    return header + body + instrument + deltas


def loud_xm() -> bytes:
    """Sixteen channels in unison at full volume."""
    events = [Event(0, channel, 0, 64, 32) for channel in range(16)]
    return write_xm(Song({"A": (125, events, None)}, "A"), channels=16)
