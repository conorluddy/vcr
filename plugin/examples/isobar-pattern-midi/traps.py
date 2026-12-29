"""Inputs isobar accepts and may get wrong without an error, plus seeding, Euclid and long-piece timing."""
import random
import threading
from fractions import Fraction

import isobar as iso

from compose import render, write
from midi_bytes import read_midi

SEQ = iso.PSequence


def render_one(path, *schedule):
    write(render(schedule)[0], path)
    return read_midi(path)[2][0]


def outcome(path, events):
    """The notes written, or the error raised."""
    try:
        return [note[:4] for note in render_one(path, (events, None)).notes]
    except Exception as error:
        return f"{type(error).__name__}: {error}"


def seeded(seed):
    return {"note": iso.PWhite(60, 73, length=31).seed(seed), "duration": 1 / 4}


def euclid(onsets, steps):
    return "".join("x" if hit else "." for hit in iso.PEuclidean(onsets, steps).nextn(steps))


def is_maximally_even(pattern, onsets, steps):
    hits = {i * steps // onsets for i in range(onsets)}
    even = "".join("x" if i in hits else "." for i in range(steps))
    return len(pattern) == steps and pattern in even + even


def repeated(path, count, duration, gate):
    """One pitch repeated `count` times. Onset error in ticks, notes cut by a late note-off, end-of-track error."""
    track = render_one(path, ({"note": SEQ([60], count), "duration": float(duration), "gate": gate}, None))
    errors = [abs(note[0] - 480 * duration * i) for i, note in enumerate(track.notes)]
    return {
        "notes": len(track.notes),
        "max_onset_error_ticks": round(float(max(errors)), 2),
        "first_onset_off_grid": next((i for i, error in enumerate(errors) if error >= 1), None),
        "notes_cut_by_late_off": track.late_offs,
        "end_error_ticks": round(float(track.end - 480 * duration * count), 2),
    }


def runs_forever(schedule, stop_when_done):
    device = iso.MidiFileOutputDevice("unset.mid")
    timeline = iso.Timeline(iso.MAX_CLOCK_RATE, output_device=device)
    timeline.schedule(schedule)
    thread = threading.Thread(target=lambda: timeline.run(stop_when_done=stop_when_done), daemon=True)
    thread.start()
    thread.join(1.5)
    alive = thread.is_alive()
    messages = len(device.miditrack)
    timeline.stop()
    thread.join(1)
    return {"still_running_after_1.5_s": alive, "note_offs_added_by_stop": len(device.miditrack) - messages if messages < 10 else None}


def globally_seeded(seed_function):
    draws = []
    for _ in range(2):
        seed_function(1)
        draws.append(iso.PWhite(0, 1000, length=20).all())
    return draws[0] == draws[1]


def default_device():
    try:
        iso.Timeline(120)
    except Exception as error:
        return f"{type(error).__name__}: {error}"
    return "opened"


def collect(out):
    scratch = out / "trap.mid"
    white = iso.PWhite(0, 4, length=2000).seed(1).all()
    control = render_one(scratch, ({"control": 7, "value": SEQ([100], 1)}, None), ({"note": SEQ([60], 1)}, None))
    program = render_one(scratch, ({"program_change": SEQ([33], 1)}, None), ({"note": SEQ([60], 1)}, None))
    return {
        "degree_0_in_C_with_no_octave": outcome(scratch, {"degree": SEQ([0], 1)}),
        "degree_0_in_C_octave_5": outcome(scratch, {"degree": SEQ([0], 1), "octave": 5}),
        "note_name_C4": iso.note_name_to_midi_note("C4"),
        "amplitude_0.8_for_two_notes": outcome(scratch, {"note": SEQ([60, 62], 1), "amplitude": 0.8}),
        "amplitude_200": outcome(scratch, {"note": SEQ([60], 1), "amplitude": 200}),
        "channel_16": outcome(scratch, {"note": SEQ([60], 1), "channel": 16}),
        "plain_list_of_three_notes": outcome(scratch, {"note": [60, 64, 67], "duration": SEQ([1], 1)}),
        "two_velocities_for_three_notes": outcome(scratch, {"note": SEQ([60, 62, 64], 1), "amplitude": SEQ([10, 20], 1)}),
        "program_change_events_in_file": len(program.programs),
        "control_change_events_in_file": len(control.controls),
        "pitchbend": outcome(scratch, {"note": SEQ([60], 1), "pitchbend": 100}),
        "same_pitch_gate_1.5": outcome(scratch, {"note": SEQ([60, 60], 1), "gate": 1.5}),
        "PWhite_ints_0_to_4": {"asked_for": 2000, "got": len(white), "values": sorted(set(white))},
        "random_seed_repeats_PWhite": globally_seeded(random.seed),
        "isobar_random_seed_repeats_PWhite": globally_seeded(iso.random_seed),
        "endless_pattern": runs_forever({"note": SEQ([60, 62])}, True),
        "finite_pattern_without_stop_when_done": runs_forever({"note": SEQ([60], 1)}, False),
        "timeline_without_output_device": default_device(),
        "repeated_note_timing": {
            "700_septuplets_gate_1": repeated(scratch, 700, Fraction(4, 7), 1),
            "700_septuplets_gate_0.95": repeated(scratch, 700, Fraction(4, 7), 0.95),
            "300_triplets_gate_1": repeated(scratch, 300, Fraction(1, 3), 1),
            "3000_triplets_gate_1": repeated(scratch, 3000, Fraction(1, 3), 1),
            "3000_triplets_gate_0.95": repeated(scratch, 3000, Fraction(1, 3), 0.95),
        },
    }
