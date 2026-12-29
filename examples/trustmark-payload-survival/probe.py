"""Inputs the library accepts or refuses at the edges. Observations, not gating checks."""
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from trustmark import TrustMark

from check import PAYLOAD, generate, social_reencode

OFFLINE = {"HTTPS_PROXY": "http://127.0.0.1:9", "HTTP_PROXY": "http://127.0.0.1:9", "ALL_PROXY": "http://127.0.0.1:9", "NO_PROXY": ""}


def attempt(action) -> object:
    try:
        return action()
    except Exception as error:
        return f"raises {type(error).__name__}"


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    mark = TrustMark(verbose=False, device="cpu", model_type="Q", loadRemover=False)
    base = generate("plasma", 1002)

    def read(image: Image.Image, reader: TrustMark = mark, mode: str = "text") -> list:
        secret, detected, version = reader.decode(image, MODE=mode)
        return [secret, bool(detected), int(version)]

    def roundtrip(image: Image.Image, payload: str = PAYLOAD) -> object:
        return attempt(lambda: read(mark.encode(image, payload)))

    stego = mark.encode(base, PAYLOAD)
    stego.save(out / "marked.png")
    found = {
        "payload_12_chars": roundtrip(base, "ID-000421234"),
        "payload_non_ascii": roundtrip(base, "Café-€1"),
        "payload_outer_spaces": roundtrip(base, "  AB  "),
        "payload_empty": roundtrip(base, ""),
        "rgba_input": roundtrip(base.convert("RGBA")),
        "greyscale_input": roundtrip(base.convert("L")),
        "tiny_64px": roundtrip(base.resize((64, 64))),
        "tiny_16px": roundtrip(base.resize((16, 16))),
        "flat_grey": roundtrip(Image.new("RGB", (1024, 768), (128, 128, 128))),
        "flat_white": roundtrip(Image.new("RGB", (1024, 768), (255, 255, 255))),
        "flat_black": roundtrip(Image.new("RGB", (1024, 768), (0, 0, 0))),
    }

    wide = base.resize((2400, 480))
    wide_marked = mark.encode(wide, PAYLOAD)
    changed = np.where(np.any(np.asarray(wide) != np.asarray(wide_marked), axis=(0, 2)))[0]
    found["wide_5_to_1_changed_columns"] = [int(changed[0]), int(changed[-1])]
    found["wide_5_to_1_roundtrip"] = read(wide_marked)
    found["wide_5_to_1_left_half_crop"] = read(wide_marked.crop((0, 0, 1200, 480)))

    for quality in (50, 20):
        found[f"half_size_q{quality}"] = read(social_reencode(out / "marked.png", out / f"q{quality}.jpg", quality))
    found["quarter_size"] = read(stego.resize((256, 192), Image.Resampling.LANCZOS))
    found["rotate_90"] = read(stego.transpose(Image.Transpose.ROTATE_90))
    found["rotate_90_with_ROTATION"] = list(mark.decode(stego.transpose(Image.Transpose.ROTATE_90), ROTATION=True))
    found["rotate_5_degrees"] = read(stego.rotate(5, Image.Resampling.BICUBIC))
    for percent in (5, 20):
        dx, dy = 1024 * percent // 200, 768 * percent // 200
        found[f"centre_crop_minus_{percent}_percent"] = read(stego.crop((dx, dy, 1024 - dx, 768 - dy)))
    found["mirrored"] = read(stego.transpose(Image.Transpose.FLIP_LEFT_RIGHT))

    other = TrustMark(verbose=False, device="cpu", model_type="P", loadRemover=False)
    found["Q_mark_read_by_P_decoder"] = read(stego, other)
    wrong_mode = TrustMark(verbose=False, device="cpu", encoding_type=TrustMark.Encoding.BCH_SUPER, loadRemover=False)
    found["BCH_5_mark_read_by_BCH_SUPER_instance"] = read(stego, wrong_mode)
    raw = TrustMark(verbose=False, device="cpu", use_ECC=False, loadRemover=False)
    secret, detected, _ = raw.decode(base)
    found["use_ECC_false_on_unmarked"] = {"bits": len(secret), "detected": bool(detected)}

    flats = [mark.decode(Image.new("RGB", (640, 480), tuple(int(v) for v in np.random.default_rng(s).integers(0, 256, 3))))
             for s in range(100)]
    found["flat_unmarked_detected_of_100"] = sum(bool(d) for _, d, _ in flats)
    stripes = [read(mark.encode(generate("stripes", seed), PAYLOAD)) for seed in range(2000, 2010)]
    found["stripes_recovered_of_10"] = sum(r[:2] == [PAYLOAD, True] for r in stripes)

    # A missing weight file with no network: does the constructor fail?
    code = ("from trustmark import TrustMark;import trustmark.trustmark as t;"
            "import os;f=os.path.join(os.path.dirname(t.__file__),'models','decoder_B.ckpt');"
            "m=TrustMark(verbose=False,device='cpu',model_type='B',loadRemover=False);"
            "print('constructed', m.decoder is None, os.path.exists(f))")
    child = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env={**os.environ, **OFFLINE})
    found["constructor_offline_without_weights"] = {"exit_code": child.returncode, "last_line": child.stdout.strip().splitlines()[-1]}
    (out / "probes.json").write_text(json.dumps(found, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(found, ensure_ascii=False))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
