"""Make the right masters and the ones with a single fault, and read them back without MediaConch."""
import json
import struct
import subprocess
from pathlib import Path

RATE = "30"
COLOUR = {"primaries": "bt709", "trc": "bt709", "space": "bt709", "range": "tv"}

# name: (changes to the encode, ffprobe keys that must change, rules that must fail)
WEB_FAULTS = {
    "codec-hevc": ({"video": ["-c:v", "libx265", "-preset", "ultrafast", "-x265-params", "log-level=error", "-tag:v", "hvc1"]}, ["v.codec"], ["video codec"]),
    "height-718": ({"size": "1280x718"}, ["v.height"], ["height"]),
    "pixels-not-square": ({"filter": "setsar=4/3"}, ["v.sar"], ["square pixels"]),
    "rate-29.97": ({"rate": "30000/1001"}, ["v.rate", "v.average_rate"], ["frame rate"]),
    "rate-variable": ({"filter": "select='lt(n,15)+not(mod(n,2))'", "output": ["-fps_mode", "vfr"]}, ["v.average_rate"], ["frame rate", "constant frame rate"]),
    "chroma-422": ({"pixels": "yuv422p"}, ["v.pixels"], ["chroma"]),
    "depth-10": ({"pixels": "yuv420p10le"}, ["v.pixels"], ["bit depth"]),
    "interlaced": ({"filter": "setfield=tff", "output": ["-flags", "+ildct+ilme", "-x264-params", "tff=1"]}, ["v.field_order"], ["scan"]),
    "primaries-bt2020": ({"colour": {"primaries": "bt2020"}}, ["v.primaries"], ["primaries"]),
    "transfer-pq": ({"colour": {"trc": "smpte2084"}}, ["v.transfer"], ["transfer"]),
    "matrix-bt601": ({"colour": {"space": "smpte170m"}}, ["v.matrix"], ["matrix"]),
    "range-full": ({"colour": {"range": "pc"}, "pixels": "yuv420p"}, ["v.pixels", "v.range"], ["range"]),
    "colour-untagged": ({"colour": None}, ["v.primaries", "v.transfer", "v.matrix", "v.range"], ["primaries", "transfer", "matrix", "range"]),
    "audio-mp3": ({"audio": ["-c:a", "libmp3lame"]}, ["a.codec"], ["audio codec"]),
    "audio-44100": ({"audio_rate": "44100"}, ["a.rate"], ["sample rate"]),
    "audio-mono": ({"channels": "1"}, ["a.channels"], ["channels"]),
    "audio-missing": ({"tracks": 0}, ["audio_tracks", "a.codec", "a.rate", "a.channels"], ["one audio track", "audio codec", "sample rate", "channels"]),
    "audio-second-wrong": ({"tracks": 2}, ["audio_tracks"], ["one audio track"]),
    "too-long": ({"seconds": "1.5"}, ["duration"], ["duration at most"]),
    "too-short": ({"seconds": "0.5"}, ["duration"], ["duration at least"]),
}
PRORES = ["-c:v", "prores_ks", "-profile:v"]
MOV_FAULTS = {
    "codec-v210": ({"video": ["-c:v", "v210"]}, ["v.codec", "v.profile"], ["video codec", "video profile"]),
    "profile-lt": ({"video": [*PRORES, "lt", "-vendor", "apl0"]}, ["v.profile"], ["video profile"]),
    "chroma-4444": ({"video": [*PRORES, "4444", "-vendor", "apl0"], "pixels": "yuv444p10le"}, ["v.profile", "v.pixels"], ["video profile", "chroma"]),
    "width-638": ({"size": "638x360"}, ["v.width"], ["width"]),
    "rate-25": ({"rate": "25"}, ["v.rate", "v.average_rate"], ["frame rate"]),
    "interlaced": ({"filter": "setfield=tff", "output": ["-flags", "+ildct"]}, ["v.field_order"], ["scan"]),
    "matrix-bt601": ({"colour": {"space": "smpte170m"}}, ["v.matrix"], ["matrix"]),
    "colour-untagged": ({"colour": None}, ["v.primaries", "v.transfer", "v.matrix"], ["primaries", "transfer", "matrix"]),
    "audio-16bit": ({"audio": ["-c:a", "pcm_s16le"]}, ["a.codec", "a.bits"], ["sample depth"]),
    "audio-44100": ({"audio_rate": "44100"}, ["a.rate"], ["sample rate"]),
    "audio-aac": ({"audio": ["-c:a", "aac"]}, ["a.codec", "a.bits"], ["audio codec", "sample depth"]),
}
# Same pictures and container tag as the right master, but the tag inside the H.264 stream says BT.2020.
CONFLICT = ("colour-conflict", ["primaries"])
# Second audio track is AAC, which has no bit depth: for the policy defect track-all-field-absent.
SECOND_AAC = {"tracks": 2, "second": ["-c:a:1", "aac"]}
FAMILIES = {
    "web": {"suffix": "mp4", "policy": "web-mp4.xml", "faults": WEB_FAULTS, "pixels": "yuv420p", "size": "1280x720", "seconds": "1",
            "video": ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "28"], "audio": ["-c:a", "aac"]},
    "mov": {"suffix": "mov", "policy": "prores-mov.xml", "faults": MOV_FAULTS, "pixels": "yuv422p10le", "size": "640x360", "seconds": "1",
            "video": [*PRORES, "hq", "-vendor", "apl0"], "audio": ["-c:a", "pcm_s24le"]},
}


def run(command: list[str]) -> str:
    done = subprocess.run(command, capture_output=True, text=True, timeout=120, check=False)
    if done.returncode != 0:
        raise SystemExit(f"{' '.join(command)}\n{done.stderr}")
    return done.stdout


def encode(path: Path, family: dict, change: dict) -> None:
    seconds, tracks = change.get("seconds", family["seconds"]), change.get("tracks", 1)
    colour = None if "colour" in change and change["colour"] is None else {**COLOUR, **change.get("colour", {})}
    spread = "pc" if colour and colour["range"] == "pc" else "tv"
    filters = [change["filter"]] if "filter" in change else []
    filters += [f"scale=out_color_matrix=bt709:out_range={spread}", f"format={change.get('pixels', family['pixels'])}"]
    command = ["ffmpeg", "-y", "-v", "error", "-threads", "2", "-f", "lavfi", "-i",
               f"testsrc2=size={change.get('size', family['size'])}:rate={change.get('rate', RATE)}:duration={seconds}"]
    command += ["-f", "lavfi", "-i", f"sine=frequency=440:sample_rate={change.get('audio_rate', '48000')}:duration={seconds}"]
    command += ["-map", "0:v", *["-map", "1:a"] * tracks, "-vf", ",".join(filters)]
    command += [*change.get("video", family["video"]), "-threads", "2"]
    if colour:
        command += ["-color_primaries", colour["primaries"], "-color_trc", colour["trc"], "-colorspace", colour["space"], "-color_range", colour["range"]]
    if tracks:
        command += [*change.get("audio", family["audio"]), "-ac", change.get("channels", "2")]
    if tracks == 2:
        command += change.get("second", ["-ac:a:1", "1", "-ar:a:1", "44100"])
    run([*command, *change.get("output", []), "-movflags", "+faststart", str(path)])


def make_conflict(right: Path, path: Path) -> None:
    run(["ffmpeg", "-y", "-v", "error", "-i", str(right), "-c", "copy", "-bsf:v", "h264_metadata=colour_primaries=9",
         "-color_primaries", "bt709", "-movflags", "+faststart", str(path)])


def facts(path: Path) -> dict:
    """What ffprobe says, in flat keys."""
    data = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)]))
    video = [s for s in data["streams"] if s["codec_type"] == "video"]
    audio = [s for s in data["streams"] if s["codec_type"] == "audio"]
    v, a = video[0], audio[0] if audio else {}
    return {
        "video_tracks": len(video), "audio_tracks": len(audio), "duration": round(float(data["format"]["duration"]), 1),
        "v.codec": v["codec_name"], "v.profile": v.get("profile") if path.suffix == ".mov" else None,
        "v.width": v["width"], "v.height": v["height"], "v.sar": v.get("sample_aspect_ratio"),
        "v.rate": v["r_frame_rate"], "v.average_rate": v["avg_frame_rate"], "v.pixels": v["pix_fmt"],
        "v.field_order": v.get("field_order"), "v.primaries": v.get("color_primaries"), "v.transfer": v.get("color_transfer"),
        "v.matrix": v.get("color_space"), "v.range": v.get("color_range"),
        "a.codec": a.get("codec_name"), "a.rate": a.get("sample_rate"), "a.channels": a.get("channels"),
        "a.bits": (a.get("bits_per_raw_sample") or a.get("bits_per_sample")) if path.suffix == ".mov" else None,
    }


def colr(path: Path) -> list[int] | None:
    """Primaries, transfer and matrix codes in the first video sample entry's colr box."""
    data = path.read_bytes()

    def walk(start: int, end: int, names: list[bytes]) -> bytes | None:
        while start + 8 <= end:
            size, kind = struct.unpack(">I4s", data[start:start + 8])
            size = size or end - start
            if size < 8:
                return None
            if kind == names[0]:
                body = start + 8 + {b"stsd": 8, b"avc1": 78, b"apch": 78}.get(kind, 0)
                found = data[start + 8:start + size] if len(names) == 1 else walk(body, start + size, names[1:])
                if found is not None:
                    return found
            start += size
        return None

    for entry in (b"avc1", b"apch"):
        box = walk(0, len(data), [b"moov", b"trak", b"mdia", b"minf", b"stbl", b"stsd", entry, b"colr"])
        if box:
            return list(struct.unpack(">3H", box[4:10]))
    return None
