"""Judge the files in OUT_DIR and print facts as JSON. Usage: check.py OUT_DIR"""
import json
import sys
import time
from importlib.metadata import version
from pathlib import Path

import mido

import traps
from compose import parts, render, write
from midi_bytes import read_midi, seconds
from spec import ALL, BPM, END_TICK, FPS, FRAMES, PARTS, PUBLISHED_EUCLID, TICKS_PER_BEAT

KNOWN_FAIL = {"file_states_the_tempo"}


def mido_notes(path):
    """Notes per track as mido parses them, in the same shape as the byte reader's."""
    result = []
    for track in mido.MidiFile(path).tracks:
        tick, sounding, notes = 0, {}, []
        for message in track:
            tick += message.time
            if message.type == "note_on" and message.velocity > 0:
                sounding.setdefault((message.note, message.channel), []).append((tick, message.velocity))
            elif message.type in ("note_on", "note_off") and sounding.get((message.note, message.channel)):
                on, velocity = sounding[message.note, message.channel].pop(0)
                notes.append((on, tick, message.note, velocity, message.channel))
        result.append(sorted(notes))
    return result


def wrong_compositions():
    """Change one thing each time; check 1 must notice."""
    changes = {
        "scale_major": ("lead", "key", traps.iso.Key("A", "major")),
        "octave_up": ("pads", "octave", 5),
        "gate_0.6": ("lead", "gate", 0.6),
        "kick_3_of_8": ("kick", "note", traps.iso.PEuclidean(3, 8) * 36),
        "channel_one_based": ("kick", "channel", 10),
        "velocity_plus_one": ("pads", "amplitude", 51),
    }
    for label, (part, key, value) in changes.items():
        piece = parts()
        piece[part][0][key] = value
        yield label, piece


def main(out):
    checks, facts = {}, {}
    kind, division, tracks = read_midi(out / "plain.mid")
    plain = tracks[0]
    checks["notes_match_hand_list"] = plain.notes == ALL and division == TICKS_PER_BEAT
    paths = [out / name for name in ("plain.mid", "with-tempo.mid", "merged.mid")]
    checks["mido_agrees_with_byte_reader"] = all(
        mido_notes(path) == [track.notes for track in read_midi(path)[2]] for path in paths
    )
    # write() appends one note-off for note 0 at the very end; anything else would be a real stray.
    checks["no_hanging_or_stray_notes"] = plain.hanging == 0 and plain.stray_offs == [(END_TICK, 0, 0)]
    checks["length_is_192_frames_at_90_bpm"] = plain.end == END_TICK and END_TICK * 60 * FPS == FRAMES * BPM * division
    facts["plain_file"] = {
        "type": kind, "tracks": len(tracks), "notes": len(plain.notes), "end_tick": plain.end,
        "tempo_events": plain.tempos, "plays_for_frames": round(seconds(plain.end, division, plain.tempos) * FPS, 3),
    }
    checks["file_states_the_tempo"] = [round(6e7 / tempo, 2) for _, tempo in plain.tempos] == [BPM]

    _, division, (timed,) = read_midi(out / "with-tempo.mid")
    length = seconds(timed.end, division, timed.tempos)
    facts["with_tempo_file"] = {"tempo_events": timed.tempos, "plays_for_frames": round(length * FPS, 3)}
    checks["tempo_added_by_hand_gives_8_s"] = (
        timed.notes == ALL and abs(length - 8) < 1e-3 and abs(mido.MidiFile(out / "with-tempo.mid").length - 8) < 1e-3
    )

    kind, _, tracks = read_midi(out / "merged.mid")
    checks["separate_tracks_merge"] = (
        kind == 1
        and {track.name: track.notes for track in tracks[1:]} == PARTS
        and [track.end for track in tracks[1:]] == [END_TICK] * 3
        and tracks[0].tempos == timed.tempos
        and [track.programs for track in tracks[1:]] == [[(0, 11, 0)], [(0, 89, 1)], []]
    )

    checks["euclid_published"] = all(traps.euclid(*pair) == text for pair, text in PUBLISHED_EUCLID.items())
    pairs = [(onsets, steps) for steps in range(1, 17) for onsets in range(1, steps + 1)]
    checks["euclid_maximally_even"] = all(traps.is_maximally_even(traps.euclid(*pair), *pair) for pair in pairs)
    facts["euclid_pairs_checked"] = len(pairs)

    started = time.perf_counter()
    render(parts().values())
    elapsed = time.perf_counter() - started
    checks["offline"] = elapsed < 4
    (out / "timing.json").write_text(json.dumps({"render_seconds_for_8_s_piece": round(elapsed, 3)}))

    read = lambda name: (out / name).read_bytes()
    checks["same_seed_same_bytes"] = read("seed-7-a.mid") == read("seed-7-b.mid")
    checks["other_seed_differs"] = read("seed-7-a.mid") != read("seed-8.mid")

    facts["traps"] = traps.collect(out)
    timing = facts["traps"]["repeated_note_timing"]
    checks["long_piece_within_one_tick"] = all(
        timing[name]["max_onset_error_ticks"] <= 1 and timing[name]["notes_cut_by_late_off"] == 0
        for name in ("700_septuplets_gate_0.95", "3000_triplets_gate_0.95")
    )

    caught = {}
    for label, piece in wrong_compositions():
        write(render(piece.values())[0], out / "wrong.mid")
        caught[label] = len(set(ALL) - set(read_midi(out / "wrong.mid")[2][0].notes))
    facts["hand_list_notes_missing_when_wrong"] = caught
    checks["wrong_input_is_caught"] = all(caught.values())

    result = {"isobar": version("isobar"), "mido": version("mido"), "checks": checks, "known_fail": sorted(KNOWN_FAIL), "facts": facts}
    print(json.dumps(result, indent=1))
    failed = {name for name, passed in checks.items() if not passed}
    if failed != KNOWN_FAIL:
        raise SystemExit(f"failed checks differ from the known ones: {sorted(failed)}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
