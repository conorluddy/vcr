"""A small Standard MIDI File reader working on bytes; uses neither isobar nor mido."""
import struct
from dataclasses import dataclass, field

DATA_LENGTH = {0x8: 2, 0x9: 2, 0xA: 2, 0xB: 2, 0xC: 1, 0xD: 1, 0xE: 2}


@dataclass
class Track:
    name: str = ""
    notes: list = field(default_factory=list)  # (on, off, pitch, velocity, channel), sorted
    tempos: list = field(default_factory=list)  # (tick, microseconds per beat)
    programs: list = field(default_factory=list)
    controls: list = field(default_factory=list)
    late_offs: int = 0  # note-ons for a pitch that was still sounding
    stray_offs: list = field(default_factory=list)
    hanging: int = 0
    end: int = 0


def read_variable(data, at):
    value = 0
    while True:
        byte = data[at]
        at += 1
        value = value << 7 | byte & 0x7F
        if byte < 0x80:
            return value, at


def read_track(data):
    track, at, tick, status, sounding = Track(), 0, 0, 0, {}
    while at < len(data):
        delta, at = read_variable(data, at)
        tick += delta
        if data[at] >= 0x80:
            status = data[at]
            at += 1
        if status == 0xFF:
            kind = data[at]
            length, at = read_variable(data, at + 1)
            body = data[at:at + length]
            at += length
            if kind == 0x51:
                track.tempos.append((tick, int.from_bytes(body, "big")))
            elif kind == 0x03:
                track.name = body.decode("latin-1")
            elif kind == 0x2F:
                track.end = tick
                break
            continue
        if status >= 0xF0:
            raise ValueError("system messages are not expected here")
        kind, channel = status >> 4, status & 0x0F
        first, second = data[at], data[at + DATA_LENGTH[kind] - 1]
        at += DATA_LENGTH[kind]
        if kind == 0x9 and second > 0:
            queue = sounding.setdefault((first, channel), [])
            track.late_offs += bool(queue)
            queue.append((tick, second))
        elif kind in (0x8, 0x9):
            queue = sounding.get((first, channel))
            if queue:
                on, velocity = queue.pop(0)
                track.notes.append((on, tick, first, velocity, channel))
            else:
                track.stray_offs.append((tick, first, channel))
        elif kind == 0xC:
            track.programs.append((tick, first, channel))
        elif kind == 0xB:
            track.controls.append((tick, first, second, channel))
    track.hanging = sum(len(queue) for queue in sounding.values())
    track.notes.sort()
    return track


def read_midi(path):
    data = open(path, "rb").read()
    magic, length, kind, count, division = struct.unpack(">4sIHHH", data[:14])
    if magic != b"MThd" or length != 6:
        raise ValueError("not a MIDI file")
    tracks, at = [], 14
    for _ in range(count):
        magic, length = struct.unpack(">4sI", data[at:at + 8])
        if magic != b"MTrk":
            raise ValueError("bad track header")
        tracks.append(read_track(data[at + 8:at + 8 + length]))
        at += 8 + length
    if at != len(data):
        raise ValueError("trailing bytes")
    return kind, division, tracks


def seconds(tick, division, tempos):
    """Time of a tick; a file without a tempo event plays at 120 BPM by the MIDI file standard."""
    total, last_tick, tempo = 0.0, 0, 500000
    for at, value in sorted(tempos):
        if at >= tick:
            break
        total += (at - last_tick) * tempo / division
        last_tick, tempo = at, value
    return (total + (tick - last_tick) * tempo / division) / 1e6
