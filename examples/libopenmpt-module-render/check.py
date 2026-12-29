"""Renders the modules with openmpt123, checks the WAVs against the score, and probes the traps.

Usage: check.py [--record]. Facts that hold on any machine are compared with expected/facts.json;
measurements go to output/metrics.json.
"""

import hashlib
import json
import resource
import shutil
import subprocess
import sys
import time
from dataclasses import replace
from pathlib import Path

import modules
from analyse import db, find_notes, image_db, read_wav
from sheet import draw_sheet

PLAYER = Path("output/openmpt/bin/openmpt123").resolve()
PLAYER_NO_SNDFILE = Path("output/openmpt-nosndfile/openmpt123").resolve()
WORK = Path("output/work")
EXPECTED = Path("expected/facts.json")
# Everything that changes the sound, spelled out: the defaults could change between releases.
SETTINGS = "--samplerate 48000 --channels 2 --float --gain 0 --stereo 100 --filter 8 --ramping -1 --repeat 0 --subsong 0".split()
NO_FADE = ["--ctl", "play.at_end=stop"]
HARD_PAN = ["--stereo", "200"]
INT16 = ["--no-float", "--dither", "0"]
RATE = 48000

checks: dict[str, bool] = {}
findings: dict[str, object] = {}
metrics: dict[str, object] = {}


# === PUBLIC API ===


def main() -> None:
    shutil.rmtree(WORK, ignore_errors=True)
    WORK.mkdir(parents=True)
    song = modules.score()
    writers = {"mod": modules.write_mod, "xm": modules.write_xm}
    views = {kind: check_score(kind, write, song) for kind, write in writers.items()}
    check_wrong_inputs(song)
    check_settings(song, views)
    check_remedies(song)
    probe_output_files(song)
    probe_bad_modules(song)
    probe_loops(song)
    probe_sound(song)
    metrics["version"] = subprocess.run([PLAYER, "--version"], capture_output=True, text=True, check=True).stdout.split("\n")[0]
    Path("output/metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")
    draw_sheet(Path("output/sheet.png"), views)
    compare({"checks": checks, "findings": findings})


# === CHECKS ===


def check_score(kind: str, write, song) -> dict:
    module = save(f"song.{kind}", write(song))
    wav = render(module)
    info, samples = read_wav(wav)
    notes = find_notes(samples, info["rate"])
    expected, length = modules.expected_notes(song, kind)
    probe = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels,duration", "-of", "json", wav], capture_output=True, text=True, check=True).stdout)["streams"][0]
    seconds = info["frames"] / info["rate"]
    checks[f"{kind}: 48 kHz stereo 32-bit float"] = (info["rate"], info["channels"], info["bits"], info["float"]) == (RATE, 2, 32, True) and (probe["codec_name"], probe["sample_rate"], probe["channels"]) == ("pcm_f32le", "48000", 2)
    checks[f"{kind}: length 35.84 s"] = abs(seconds - length) <= 0.02 and abs(float(probe["duration"]) - length) <= 0.02
    verdict, measured = judge(notes, expected)
    checks.update({f"{kind}: {name}": passed for name, passed in verdict.items()})
    metrics[kind] = {"frames": info["frames"], "expected_frames": length * RATE, "peak": abs(samples).max(), "sha256": sha(wav), **measured}
    for label, extra in (("float", []), ("16-bit undithered", INT16)):
        again = []
        for n in range(3):
            again.append(render(module, f"again{n}", extra))
            time.sleep(1.1)  # a float WAV carries the time of writing, in whole seconds
        checks[f"{kind}: three {label} renders identical"] = len(set(map(sha, again))) == 1
        if extra:
            continue
        checks[f"added: {kind}: three float renders hold identical samples"] = len({read_wav(wav)[1].tobytes() for wav in again}) == 1
        copies = [wav.with_suffix(".copy.wav") for wav in again]
        for wav, copy in zip(again, copies):
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-map_metadata", "-1", "-c:a", "copy", "-fflags", "+bitexact", copy], check=True)
        checks[f"added: {kind}: float renders identical after ffmpeg copies them without tags"] = len(set(map(sha, copies))) == 1
    return {"samples": samples, "rate": info["rate"], "notes": notes, "expected": expected}


def judge(notes: list[dict], expected: list[dict]) -> tuple[dict, dict]:
    """The predeclared per-note checks. The wrong inputs go through this same function."""
    if len(notes) != len(expected):
        return {"80 notes": False}, {"notes": len(notes)}
    pairs = list(zip(notes, expected))
    late = [note["start"] - want["start"] for note, want in pairs]
    stop = [note["stop"] - want["stop"] for note, want in pairs]
    cents = [db(note["hz"] / want["hz"]) / db(2) * 1200 for note, want in pairs]
    power = [db((note["left"] ** 2 + note["right"] ** 2) ** 0.5) for note, _ in pairs]
    reference = sum(p for p, (_, want) in zip(power, pairs) if want["volume"] == 64) / sum(want["volume"] == 64 for want in expected)
    level = [p - reference - db(want["volume"] / 64) for p, (_, want) in zip(power, pairs)]
    pans = [(db(note["left"] / max(note["right"], 1e-12)), want["gains"]) for note, want in pairs]
    verdict = {
        "80 notes": True,
        "starts within 5 ms": max(map(abs, late)) <= 0.005,
        "stops within 10 ms": max(map(abs, stop)) <= 0.010,
        "pitch within 5 cents": max(map(abs, cents)) <= 5,
        "levels within 0.5 dB": max(map(abs, level)) <= 0.5,
        "pan": all(pan_matches(got, gains) for got, gains in pans),
    }
    spread = lambda values, digits: [round(min(values), digits), round(max(values), digits)]
    measured = {
        "notes": len(notes), "start_error_ms": spread([1000 * v for v in late], 3), "stop_error_ms": spread([1000 * v for v in stop], 3),
        "pitch_error_cents": spread(cents, 3), "level_error_db": spread(level, 3),
        "left_minus_right_db": {f"channel {n + 1}": [round(pans[n][0], 2), None if 0 in pans[n][1] else round(db(pans[n][1][0] / pans[n][1][1]), 2)] for n in range(4)},
    }
    return verdict, measured


def pan_matches(left_minus_right: float, gains: tuple[float, float]) -> bool:
    left, right = gains
    if right == 0:
        return left_minus_right >= 60
    if left == 0:
        return left_minus_right <= -60
    if left < 0.1:
        return left_minus_right <= -23
    return abs(left_minus_right - db(left / right)) <= 0.5


def check_wrong_inputs(song) -> None:
    events = song.patterns["A"][1]
    swap = {0: 1, 1: 0}
    wrong = {
        "one note a row late": modules.edit_pattern(song, "A", events=[replace(events[0], row=1), *events[1:]]),
        "one note a semitone up": modules.edit_pattern(song, "A", events=[replace(events[0], semitone=1), *events[1:]]),
        "tempo 126 for 125": modules.edit_pattern(song, "A", bpm=126),
        "channels 1 and 2 swapped": modules.edit_pattern(song, "A", events=[replace(event, channel=swap.get(event.channel, event.channel)) for event in events]),
    }
    expected, _ = modules.expected_notes(song, "mod")
    failed = {}
    for index, (name, bad) in enumerate(wrong.items()):
        info, samples = read_wav(render(save(f"wrong{index}.mod", modules.write_mod(bad)), "hard", HARD_PAN))
        verdict, _ = judge(find_notes(samples, info["rate"]), expected)
        failed[name] = [check for check, passed in verdict.items() if not passed]
        checks[f"wrong input caught: {name}"] = bool(failed[name])
    findings["checks failed by each wrong input"] = failed


def check_settings(song, views: dict) -> None:
    mod, xm = WORK / "song.mod", WORK / "song.xm"
    _, samples = read_wav(render(mod, "stereo50", ["--stereo", "50"]))
    note = find_notes(samples, RATE)[0]
    side = db(note["right"] / note["left"])
    checks["--stereo 50: far side 9.54 dB down"] = abs(side + 9.54) <= 0.5
    info, _ = read_wav(render(mod, "rate44100", ["--samplerate", "44100"]))
    checks["--samplerate 44100 honoured, same length"] = info["rate"] == 44100 and abs(info["frames"] / 44100 - 35.84) <= 0.02

    images, pitches = {}, {}
    for taps in (1, 2, 4, 8):
        _, samples = read_wav(render(xm, f"filter{taps}", ["--filter", str(taps)]))
        note = find_notes(samples, RATE)[0]
        images[taps], pitches[taps] = image_db(samples, RATE, note, modules.SAMPLE_LENGTH), note["hz"]
    checks["--filter 1: image at -29.8 dB"] = abs(images[1] - db(1 / 31)) <= 1.5
    checks["--filter 2: image at -59.7 dB"] = abs(images[2] - db(1 / 31 ** 2)) <= 1.5
    checks["--filter 8: image below --filter 2"] = images[8] < images[2]
    checks["--filter keeps the pitch"] = max(abs(hz / views["xm"]["expected"][0]["hz"] - 1) for hz in pitches.values()) < 0.0029

    checks["--repeat 1: exactly twice the length"] = frames(render(mod, "repeat1", ["--repeat", "1"])) == 2 * frames(render(mod, "repeat0"))
    metrics["settings"] = {"stereo50_far_side_db": round(side, 3), "frames_44100": info["frames"], "image_db_by_filter": {k: round(v, 2) for k, v in images.items()}}


def check_remedies(song) -> None:
    """Added after the first run, to test a way round each failure it showed."""
    mod, xm = WORK / "song.mod", WORK / "song.xm"
    for module in (mod, xm):
        checks[f"added: play.at_end=stop: {module.suffix[1:]} is exactly 1720320 frames"] = frames(render(module, "stop", NO_FADE)) == 1720320
    checks["added: play.at_end=stop --repeat 1: exactly twice that"] = frames(render(mod, "stop2", [*NO_FADE, "--repeat", "1"])) == 2 * 1720320

    _, samples = read_wav(render(mod, "hard", HARD_PAN))
    verdict, _ = judge(find_notes(samples, RATE), modules.expected_notes(song, "mod")[0])
    checks["added: mod --stereo 200: every note check passes, pan included"] = all(verdict.values())

    stamped = save("stamped.xm", modules.write_xm(song, ft2_name=True))
    _, samples = read_wav(render(stamped))
    verdict, measured = judge(find_notes(samples, RATE), modules.expected_notes(song, "xm")[0])
    checks["added: xm with its sample name padded as FastTracker 2 does: every note check passes"] = all(verdict.values())
    metrics["xm_stamped"] = measured
    findings["how the player names the source of each xm"] = {label: field(run([PLAYER, "--info", path]).stdout, "Tracker") for label, path in (("song.xm", xm), ("padded sample name", stamped))}


# === TRAPS: recorded, not predicted ===


def probe_output_files(song) -> None:
    module = save("files.mod", modules.write_mod(song))
    beside = WORK / "files.mod.wav"
    bare = run([PLAYER_NO_SNDFILE, "--render", module])
    findings["no libsndfile: --render"] = {"exit": bare.returncode, "error": last_error(bare), "file": beside.exists()}
    raw = run([PLAYER_NO_SNDFILE, "--render", *SETTINGS, "--output-type", "raw", module])
    pcm = (WORK / "files.mod.raw").read_bytes()
    _, samples = read_wav(render(WORK / "song.mod"))
    findings["no libsndfile: --output-type raw"] = {"exit": raw.returncode, "same samples as the WAV": pcm == samples.astype("<f4").tobytes()}

    default = run([PLAYER, "--render", module])
    info, _ = read_wav(beside)
    findings["defaults: --render song.mod"] = {"exit": default.returncode, "writes": beside.name, "rate": info["rate"], "bits": info["bits"], "float": info["float"], "same samples as our settings": same_samples(beside, render(WORK / "song.mod"))}
    beside.write_bytes(b"earlier work")
    again = run([PLAYER, "--render", module])
    findings["output exists"] = {"exit": again.returncode, "error": last_error(again), "kept": beside.read_bytes() == b"earlier work"}
    both = run([PLAYER, "--render", "--output", WORK / "named.wav", module])
    findings["--render with --output"] = {"exit": both.returncode, "file": (WORK / "named.wav").exists()}
    batch = run([PLAYER, "--batch", *SETTINGS, "--output", WORK / "named.wav", module])
    findings["--batch with --output"] = {"exit": batch.returncode, "same samples as --render": same_samples(WORK / "named.wav", render(WORK / "song.mod"))}


def probe_bad_modules(song) -> None:
    good = modules.write_mod(song)
    for name, data in {"broken": b"this is not a module" * 100, "missing": None}.items():
        module = WORK / f"{name}.mod"
        if data:
            module.write_bytes(data)
        result = run([PLAYER, "--render", module])
        output = WORK / f"{name}.mod.wav"
        findings[f"{name} module"] = {"exit": result.returncode, "stderr empty": not result.stderr, "stdout says error": "error" in result.stdout, "file": output.exists(), "frames": frames(output)}
    findings["broken module, --quiet"] = {"exit": (quiet := run([PLAYER, "--render", "--quiet", "--force", WORK / "broken.mod"])).returncode, "prints nothing": not (quiet.stdout + quiet.stderr)}
    replaced = save("replaced.mod", good)
    before = frames(render(replaced, "x", keep_beside=True))
    replaced.write_bytes(b"this is not a module" * 100)
    result = run([PLAYER, "--render", "--force", replaced])
    findings["--force with a broken module"] = {"exit": result.returncode, "frames before": before, "frames after": frames(WORK / "replaced.mod.wav")}
    for kind, data, cut in (("mod", good, modules.SAMPLE_LENGTH), ("xm", modules.write_xm(song), 2 * modules.SAMPLE_LENGTH)):
        module = save(f"truncated.{kind}", data[:-cut])
        result = run([PLAYER, "--render", *SETTINGS, module])
        _, samples = read_wav(WORK / f"truncated.{kind}.wav")
        findings[f"{kind} cut before its sample data"] = {"exit": result.returncode, "says error": "error" in result.stdout + result.stderr, "warning": field(result.stdout, "Warnings"), "seconds": round(len(samples) / RATE, 2), "silent": not samples.any()}


def probe_loops(song) -> None:
    looping = save("looping.mod", modules.write_mod(modules.edit_pattern(replace(song, order="AB"), "B", jump=0)))
    findings["jump back to the start, --repeat 0"] = {"seconds": seconds(render(looping))}
    # Pattern B jumps to the start, so the last order (A) is never reached from the top.
    hidden = save("hidden.mod", modules.write_mod(modules.edit_pattern(replace(song, order="ABA"), "B", jump=0)))
    first = seconds(render(hidden))
    checks["--subsong 0: stops at the loop point"] = abs(first - (7.68 + 6.40)) <= 0.02
    checks["added: --subsong 0 with play.at_end=stop: 14.08 s"] = seconds(render(hidden, "stop", NO_FADE)) == 14.08
    run([PLAYER, "--render", "--force", hidden])
    findings["unreachable pattern after the loop"] = {"seconds with --subsong 0": first, "seconds by default": seconds(WORK / "hidden.mod.wav")}

    limit = 64 << 20
    capped = lambda: resource.setrlimit(resource.RLIMIT_FSIZE, (limit, limit))
    endless = subprocess.run([PLAYER, "--render", "--repeat", "-1", looping, "--force"], capture_output=True, timeout=60, preexec_fn=capped)
    findings["--repeat -1 --render"] = {"stopped only by our 64 MiB file limit": endless.returncode < 0, "size reached the limit": (WORK / "looping.mod.wav").stat().st_size == limit}
    (WORK / "looping.mod.wav").unlink()
    bed = render(looping, "bed", ["--repeat", "-1", "--end-time", "20"])
    findings["--repeat -1 --end-time 20"] = {"at least 20 s": seconds(bed) >= 20, "under 20.1 s": seconds(bed) < 20.1}
    metrics["end_time_20_seconds"] = frames(bed) / RATE


def probe_sound(song) -> None:
    module = WORK / "song.mod"
    dithered = [sha(render(module, f"dither{n}", ["--no-float"])) for n in range(3)]
    undithered = sha(render(module, "plain16", INT16))
    findings["16-bit with default dither"] = {"three runs identical": len(set(dithered)) == 1, "same as --dither 0": dithered[0] == undithered}

    loud = save("loud.xm", modules.loud_xm())
    _, as_float = read_wav(render(loud))
    result, wav = render_result(loud, "loud16", INT16)
    _, as_int = read_wav(wav)
    peak, clipped = abs(as_float).max(), int((abs(as_int) >= 32767 / 32768).sum())
    findings["16 loud channels"] = {"float peak over 1.0": bool(peak > 1), "16-bit clips": clipped > 0, "exit": result.returncode, "mentions clipping": "clip" in (result.stdout + result.stderr).lower()}
    metrics["loud"] = {"float_peak": round(float(peak), 3), "clipped_16bit_samples": clipped, "of": as_int.size}

    events = song.patterns["A"][1]
    ringing = modules.edit_pattern(replace(song, order="A"), "A", events=[*events[:-1], replace(events[-1], length_rows=99)])
    _, samples = read_wav(render(save("ringing.mod", modules.write_mod(ringing))))
    _, stopped = read_wav(render(WORK / "ringing.mod", "stop", NO_FADE))
    last = [float(abs(audio[-480:]).max() / abs(samples).max()) for audio in (samples, stopped)]
    findings["note still sounding at the end"] = {
        "by default": {"seconds": round(len(samples) / RATE, 2), "last 10 ms loud": last[0] > 0.4},
        "play.at_end=stop": {"seconds": round(len(stopped) / RATE, 2), "last 10 ms loud": last[1] > 0.4},
    }
    metrics["ringing_last_10ms_of_peak"] = [round(level, 3) for level in last]


# === HELPERS ===


def save(name: str, data: bytes) -> Path:
    path = WORK / name
    path.write_bytes(data)
    return path


def run(command: list) -> subprocess.CompletedProcess:
    return subprocess.run([str(part) for part in command], capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=60)


def render_result(module: Path, label: str = "float", extra=(), keep_beside=False) -> tuple[subprocess.CompletedProcess, Path]:
    beside = module.with_name(module.name + ".wav")
    beside.unlink(missing_ok=True)
    result = run([PLAYER, "--render", *SETTINGS, *extra, module])
    if result.returncode or "error" in result.stdout:
        raise SystemExit(f"render failed: {result.stdout}{result.stderr}")
    if keep_beside:
        return result, beside
    return result, beside.rename(module.with_name(f"{module.stem}-{module.suffix[1:]}.{label}.wav"))


def render(module: Path, label: str = "float", extra=(), keep_beside=False) -> Path:
    return render_result(module, label, extra, keep_beside)[1]


def frames(wav: Path) -> int:
    return read_wav(wav)[0]["frames"]


def seconds(wav: Path) -> float:
    return round(frames(wav) / RATE, 2)


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def same_samples(first: Path, second: Path) -> bool:
    return read_wav(first)[1].tobytes() == read_wav(second)[1].tobytes()


def last_error(result: subprocess.CompletedProcess) -> str:
    return (result.stderr or result.stdout).strip().split("\n")[-1]


def field(text: str, name: str):
    return next((line.split(": ", 1)[1] for line in text.split("\n") if line.startswith(name)), None)


def compare(facts: dict) -> None:
    for name, passed in checks.items():
        if not passed:
            print(f"KNOWN FAIL {name}")
    if "--record" in sys.argv:
        EXPECTED.parent.mkdir(exist_ok=True)
        EXPECTED.write_text(json.dumps(facts, indent=2) + "\n")
        print(f"recorded {EXPECTED}: {sum(checks.values())}/{len(checks)} checks passed")
        return
    expected = json.loads(EXPECTED.read_text())
    if facts != expected:
        raise SystemExit("FAIL: facts differ from expected/facts.json\n" + json.dumps(facts, indent=2))
    print(f"OK libopenmpt-module-render ({sum(checks.values())}/{len(checks)} checks passed)")


if __name__ == "__main__":
    main()
