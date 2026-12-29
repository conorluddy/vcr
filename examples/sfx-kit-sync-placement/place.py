"""Choose sounds by metadata, place their sync points on beats with FFmpeg, and measure the mix and a movie of it."""
import re
import subprocess

import numpy as np

import measure as M

FPS, SECONDS = 30, 16
# moment, beat (frame), query on sounds.json, rate, the ids GUIDE.md names for that moment
CUES = [
    ("reveal after a build, cut short by the film's start", 30, dict(category="risers-and-fallers", meets="arrival", intensity="soft", fits=2.0), 1, ["riser-2s-soft"]),
    ("a panel slides across in 0.45 s", 90, dict(category="whooshes", meets="move-peak", intensity="soft", fits=0.45), 1, ["whoosh-medium-soft"]),
    ("an icon drops into a grid", 135, dict(category="impacts", meets="instant", use="Icons dropping", surface="firm"), 1, ["impact-light-firm", "impact-medium-soft"]),
    ("a card collapses into a button", 195, dict(category="reverse-whooshes", meets="arrival", intensity="soft", fits=0.3), 1, ["reverse-whoosh-short-soft"]),
    ("a big title slams in", 240, dict(category="cinematic-hits", meets="instant", use="Title slams", kind="drum", intensity="big"), 1, ["cinematic-drum-big", "impact-deep-hard"]),
    ("a slow camera push of 1.4 s, sound at rate 1.1", 345, dict(category="whooshes", meets="move-peak", intensity="soft", fits=1.4), 1.1, ["whoosh-slow-soft"]),
    ("the logo at the end", 405, dict(category="logo-stings", meets="instant", character="warm", length="short"), 1, ["sting-warm-short"]),
]


def choose(sounds, category, meets, fits=None, use=None, **variant):
    return [
        s for s in sounds
        if s["category"] == category and s["sync"]["meets"] == meets and all(s["variant"].get(k) == v for k, v in variant.items())
        and (fits is None or s["fits_seconds"][0] <= fits <= s["fits_seconds"][1]) and (use is None or any(use in u for u in s["use_for"]))
    ]


def ff(*args):
    return subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], capture_output=True, check=True).stdout


def mix(items, pack, out, options="normalize=0", seconds=SECONDS):
    """items: (sound, start in seconds, rate). A start before 0 loses that much of the sound's beginning."""
    args, chains = [], []
    for i, (s, start, rate) in enumerate(items):
        n = round(start * M.RATE)
        args += ["-i", pack / s["file"]]
        steps = [f"asetrate={round(M.RATE * rate)}", f"aresample={M.RATE}"] if rate != 1 else []
        steps += ["aformat=channel_layouts=stereo", f"adelay={n}S:all=1" if n >= 0 else f"atrim=start_sample={-n},asetpts=PTS-STARTPTS"]
        chains.append(f"[{i}:a]{','.join(steps)}[s{i}]")
    chains.append("".join(f"[s{i}]" for i in range(len(items))) + f"amix=inputs={len(items)}:{options},apad,atrim=duration={seconds}")
    ff(*args, "-filter_complex", ";".join(chains), "-ar", M.RATE, "-c:a", "pcm_f32le", out)


def energy(path):
    x = np.frombuffer(ff("-i", path, "-af", "aresample=async=1:first_pts=0", "-ac", 2, "-ar", M.RATE, "-f", "f32le", "-"), "<f4").reshape(-1, 2)
    return (x.astype(float) ** 2).mean(axis=1)


def energy_ffmpeg(path):
    """The same energy in 1 ms blocks, measured by FFmpeg's astats instead of numpy."""
    key = "lavfi.astats.Overall.RMS_level"
    chain = f"asetnsamples=48,astats=metadata=1:reset=1:measure_perchannel=none:measure_overall=RMS_level,ametadata=print:key={key}:file=-"
    text = ff("-i", path, "-af", chain, "-f", "null", "-").decode()
    return np.array([0.0 if "inf" in v else 10 ** (float(v) / 10) for v in re.findall(r"RMS_level=(\S+)", text)])


def errors(e, rate, items, beats):
    """How late (ms) each hit is against its beat, looking from 0.4 s before the beat to 0.3 s after it."""
    out = []
    for (s, _, _), beat in zip(items, beats):
        a = round((beat - 0.4) * rate)
        out.append(M.moment(e[a : round((beat + 0.3) * rate)], rate, M.kind_of(s)) + 1000 * (a / rate - beat))
    return [float(v) for v in out]


def on_beat(errs, items):
    return [bool(abs(v) <= M.LIMIT[M.kind_of(s)]) for v, (s, _, _) in zip(errs, items)]


def movie(wav, beats, out):
    """A black 30 fps movie with a white frame on each beat; returns the flash times decoded back from it."""
    flash = "+".join(f"eq(n,{round(b * FPS)})" for b in beats)
    ff("-f", "lavfi", "-i", f"color=black:s=160x90:r={FPS}:d={SECONDS}", "-i", wav, "-vf", f"drawbox=color=white:t=fill:enable='{flash}',format=yuv420p",
       "-c:v", "libx264", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out)
    grey = np.frombuffer(ff("-i", out, "-f", "rawvideo", "-pix_fmt", "gray", "-"), np.uint8).reshape(-1, 160 * 90).mean(axis=1)
    pts = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "frame=pts_time", "-of", "csv=p=0", str(out)], capture_output=True, text=True, check=True).stdout
    times = [float(v.strip(",")) for v in pts.split()]
    return [times[i] for i in np.flatnonzero(grey > 128)]
