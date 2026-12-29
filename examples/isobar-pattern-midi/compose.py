"""The piece as isobar patterns. Usage: compose.py OUT_DIR"""
import sys
from pathlib import Path

import isobar as iso
import mido

from spec import BPM

PROGRAMS = {"lead": (0, 11), "pads": (1, 89)}  # channel, zero-based program


def parts():
    """Fresh patterns every call: a pattern remembers its position. Returns name -> (events, event count)."""
    once = lambda values: iso.PSequence(values, 1)
    lead = {
        "degree": iso.PConcatenate([once([0, 2, 4, None, 7, 4, 2, -1]), iso.PSequence([0, 1, 2], 4), once([4, 0])]),
        "duration": iso.PConcatenate([iso.PSequence([1 / 2], 8), iso.PSequence([1 / 3], 12), iso.PSequence([2], 2)]),
        "key": iso.Key("A", "minor"),
        "octave": 5,
        "gate": 0.5,
        "amplitude": iso.PSequence([100, 80, 60, 40]),
        "channel": 0,
    }
    pads = {
        "degree": once([(0, 2, 4), (5, 7, 9), (3, 5, 7)]),
        "duration": 4,
        "key": iso.Key("A", "minor"),
        "octave": 4,
        "gate": 0.9,
        "amplitude": 50,
        "channel": 1,
    }
    kick = {"note": iso.PEuclidean(5, 8) * 36, "duration": 1 / 2, "gate": 0.25, "amplitude": 90, "channel": 9}
    return {"lead": (lead, None), "pads": (pads, None), "kick": (kick, 24)}


def render(schedule, device_per_part=False):
    """Run every (events, count) offline and return the file devices, not yet written."""
    devices = [iso.MidiFileOutputDevice("unset.mid") for _ in (schedule if device_per_part else [0])]
    timeline = iso.Timeline(iso.MAX_CLOCK_RATE, output_device=devices[0])
    for device in devices[1:]:
        timeline.add_output_device(device)
    for index, (events, count) in enumerate(schedule):
        timeline.schedule(events, count=count, output_device=devices[index if device_per_part else 0])
    timeline.run(stop_when_done=True)
    return devices


def write(device, path):
    device.filename = str(path)
    device.write()


def tempo_event():
    return mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(BPM), time=0)


def main(out):
    write(render(parts().values())[0], out / "plain.mid")

    device = render(parts().values())[0]
    device.miditrack.insert(0, tempo_event())
    write(device, out / "with-tempo.mid")

    named = parts()
    devices = render(named.values(), device_per_part=True)
    merged = mido.MidiFile(type=1, ticks_per_beat=devices[0].ticks_per_beat)
    merged.tracks.append(mido.MidiTrack([tempo_event()]))
    for name, device in zip(named, devices):
        write(device, out / f"part-{name}.mid")
        track = mido.MidiTrack([mido.MetaMessage("track_name", name=name)])
        if name in PROGRAMS:
            channel, program = PROGRAMS[name]
            track.append(mido.Message("program_change", channel=channel, program=program))
        merged.tracks.append(track + device.miditrack)
    merged.save(out / "merged.mid")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
