"""Generate images, run rclip on them, write facts to output/checks.json and numbers to output/observed.json."""
import hashlib, json, os, shutil, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "output"
RCLIP = str(OUT / "venv/bin/rclip")
DATA = OUT / "data"
WORK = OUT / "work"
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
MODEL = "ViT-B-32-256-datacomp_s34b_b86k"
MODEL_SHA256 = {
    f"{MODEL}/textual.onnx": "ee267cd64f0f77362670ae0140476ed51ee8c5a761d41636e09997f2fdddcacc",
    f"{MODEL}/visual.onnx": "3f7e6f94e5a34bc7ee8aba84aec0f963f56974ab405fbcd334c8e1c3f832bd2c",
    f"{MODEL}/visual.mlpackage/Data/com.apple.CoreML/weights/weight.bin": "9103b327578b2ad7ea82e999565b1956ffce85de1f350d6c7a6244d7a62db2ea",
    f"{MODEL}/visual.mlpackage/Data/com.apple.CoreML/model.mlmodel": "cba4faede8068da1d0c2a7e56cc9a5af966b2dbcb25c12e40c05ce0da42b7057",
    "tokenizer/bpe_simple_vocab_16e6.txt.gz": "924691ac288e54409236115652ad4aa250f48203de50a9e4722a6ecd48d6804a",
}
DEAD = "http://127.0.0.1:9"


def star(cx, cy, r):
    import math
    points = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        d = r if i % 2 == 0 else r * 0.4
        points.append(f"{cx + d * math.cos(a):.0f},{cy + d * math.sin(a):.0f}")
    return "polygon " + " ".join(points)


def draw(path, fill, shape, size=512, extra=()):
    subprocess.run(["magick", "-size", f"{size}x{size}", "xc:white", "-fill", fill, "-draw", shape, *extra, str(path)], check=True)


def word(path, text, points=150):
    subprocess.run(["magick", "-size", "512x512", "xc:white", "-fill", "black", "-font", FONT, "-pointsize", str(points),
                    "-gravity", "center", "-annotate", "0", text, str(path)], check=True)


CIRCLE = "circle 256,256 256,86"
SQUARE = "rectangle 96,96 416,416"


def make_library(folder):
    draw(folder / "01.png", "red", CIRCLE)
    draw(folder / "02.png", "blue", SQUARE)
    draw(folder / "03.png", "green", "polygon 256,70 450,420 62,420")
    draw(folder / "04.png", "gold", star(256, 270, 210))
    draw(folder / "05.png", "black", " ".join(f"rectangle {x},0 {x + 31},511" for x in range(0, 512, 64)))
    draw(folder / "06.png", "black", " ".join(f"rectangle {x * 64},{y * 64} {x * 64 + 63},{y * 64 + 63}"
                                              for x in range(8) for y in range(8) if (x + y) % 2 == 0))
    draw(folder / "07.png", "purple", "path 'M 256,440 C 40,300 60,80 180,90 C 230,95 256,140 256,170 "
                                      "C 256,140 282,95 332,90 C 452,80 472,300 256,440 Z'")
    word(folder / "08.png", "DOG")
    word(folder / "09.png", "PIZZA")
    draw(folder / "10.png", "red", SQUARE)
    draw(folder / "11.png", "blue", CIRCLE)


# query -> file that must rank first
TEXT_QUERIES = [
    ("a red circle", "01.png"), ("a blue square", "02.png"), ("a green triangle", "03.png"),
    ("a yellow star", "04.png"), ("black and white stripes", "05.png"), ("a checkerboard", "06.png"),
    ("a purple heart", "07.png"), ("the word DOG", "08.png"), ("the word PIZZA", "09.png"),
    ("a red square", "10.png"), ("a blue circle", "11.png"),
]


def environment(data):
    return {"PATH": "/usr/bin:/bin", "HOME": str(OUT / "home"), "CFFIXED_USER_HOME": str(OUT / "home"),
            "TMPDIR": str(OUT / "tmp"), "XDG_CACHE_HOME": str(OUT / "home/.cache"), "RCLIP_DATADIR": str(data)}


def rclip(folder, *args, offline=True, data=DATA):
    env = environment(data)
    if offline:
        env.update(HTTP_PROXY=DEAD, HTTPS_PROXY=DEAD, ALL_PROXY=DEAD, NO_PROXY="")
    return subprocess.run([RCLIP, *args], cwd=folder, env=env, capture_output=True, text=True, timeout=1200)


def search(folder, *args):
    done = rclip(folder, "--json", *args)
    if done.returncode != 0:
        sys.exit(f"rclip {args} failed: {done.stderr}")
    return [(Path(r["filepath"]).name, r["score"]) for r in json.loads(done.stdout)]


def rank_check(tops, expected):
    return all(top == want for top, want in zip(tops, expected, strict=True))


def fresh(name):
    folder = WORK / name
    folder.mkdir(parents=True)
    return folder


shutil.rmtree(WORK, ignore_errors=True)
shutil.rmtree(DATA / "db.sqlite3", ignore_errors=True)
(DATA / "db.sqlite3").unlink(missing_ok=True)

# model: the only online step, skipped when the files are already there
if not all((DATA / name).is_file() for name in MODEL_SHA256):
    done = rclip(fresh("warmup"), "--index-only", offline=False)
    if done.returncode != 0:
        sys.exit(f"model download failed: {done.stderr}")
for name, want in MODEL_SHA256.items():
    with open(DATA / name, "rb") as handle:
        got = hashlib.file_digest(handle, "sha256").hexdigest()
    if got != want:
        sys.exit(f"{name}: sha256 {got}, expected {want}")

checks, observed = {}, {}
checks["version"] = rclip(HERE, "--version").stdout.strip()
refused = rclip(fresh("nodownload"), "--index-only", data=OUT / "tmp/empty-data")
checks["dead_proxy_blocks_download"] = refused.returncode != 0 and "cannot" in refused.stderr
shutil.rmtree(OUT / "tmp/empty-data", ignore_errors=True)

library = fresh("library")
make_library(library)
results = {query: search(library, "--top", "3", query) for query, _ in TEXT_QUERIES}
observed["text"] = results
tops = [results[q][0][0] for q, _ in TEXT_QUERIES]
wanted = [w for _, w in TEXT_QUERIES]
checks["text_top1"] = {q: {"want": w, "got": results[q][0][0]} for q, w in TEXT_QUERIES}
checks["text_all_correct"] = rank_check(tops, wanted)
checks["negative_control_rotated_expectation_fails"] = not rank_check(tops, wanted[1:] + wanted[:1])

queries = fresh("queries")
draw(queries / "circle.png", "red", "circle 150,170 150,80")
draw(queries / "star.png", "gold", star(330, 200, 130))
for name, want in (("circle.png", "01.png"), ("star.png", "04.png")):
    found = search(library, "--top", "3", str(queries / name))
    observed[f"image:{name}"] = found
    checks[f"image_top1:{name}"] = {"want": want, "got": found[0][0]}
itself = search(library, "--top", "20", "./01.png")
checks["image_query_omits_itself"] = "01.png" not in [n for n, _ in itself]

# scores on queries with no right answer
nonsense = {q: search(library, "--top", "20", q) for q in ("a submarine", "qzxv blorp", "a portrait of a violinist")}
observed["nonsense"] = {q: r[:3] for q, r in nonsense.items()}
checks["nonsense_query_returns_every_file"] = all(len(r) == 11 for r in nonsense.values())
best_nonsense = max(r[0][1] for r in nonsense.values())
worst_right = min(results[q][0][1] for q, w in TEXT_QUERIES if results[q][0][0] == w)
observed["best_nonsense_top_score"], observed["worst_correct_top_score"] = best_nonsense, worst_right
checks["some_nonsense_query_outscores_some_correct_match"] = best_nonsense > worst_right
checks["top_999_returns"] = len(search(library, "--top", "999", "shape"))

# exit codes and query syntax
bare, pathed = search(library, "01.png"), search(library, "./01.png")
checks["bare_filename_is_searched_as_text"] = "01.png" in [n for n, _ in bare] and bare != pathed
observed["bare_filename"] = bare[:3]
for label, args in (("missing_query_file", ["./nope.png"]), ("unknown_option", ["--jsn", "x"]),
                    ("top_zero", ["--top", "0", "x"])):
    checks[f"exit:{label}"] = rclip(library, *args).returncode
negation = {"not_in_text": ["a circle that is not red"], "subtract_option": ["a circle", "--subtract", "red"]}
for label, args in negation.items():
    found = search(library, "--top", "3", *args)
    observed[label] = found
    checks[f"negation:{label}:top1"] = found[0][0]

trap = fresh("trap")
draw(trap / "shape.png", "red", CIRCLE)
word(trap / "words.png", "RED CIRCLE", 76)
found = search(trap, "a red circle")
observed["typography"] = found
checks["written_words_vs_shape_top1"] = found[0][0]

empty = rclip(fresh("empty"), "--json", "a red circle")
checks["empty_folder"] = {"exit": empty.returncode, "stdout": empty.stdout.strip()}

broken = fresh("broken")
draw(broken / "good.png", "red", CIRCLE)
(broken / "zero.png").write_bytes(b"")
(broken / "text.jpg").write_text("not an image\n")
(broken / "cut.png").write_bytes((broken / "good.png").read_bytes()[:300])
(broken / "notes.txt").write_text("a red circle\n")
done = rclip(broken, "--json", "a red circle")
observed["broken_stderr"] = done.stderr.replace(str(HERE), ".").splitlines()
checks["broken_files"] = {"exit": done.returncode,
                          "results": sorted(Path(r["filepath"]).name for r in json.loads(done.stdout)),
                          "warned": sorted(n for n in ("zero.png", "text.jpg", "cut.png", "notes.txt") if n in done.stderr)}

# index upkeep
stale = fresh("stale")


def top(query, *args):
    found = search(stale, *args, query)
    return found[0][0] if found else None


def names(*args):
    return sorted(n for n, _ in search(stale, *args, "a shape"))


draw(stale / "a.png", "red", CIRCLE)
names()
draw(stale / "b.png", "blue", SQUARE)
checks["added_file_hidden_with_no_indexing"] = names("--no-indexing") == ["a.png"]
checks["added_file_found_by_default"] = names() == ["a.png", "b.png"]
draw(stale / "a.png", "green", "polygon 256,70 450,420 62,420")
checks["replaced_file_reindexed"] = top("a green triangle") == "a.png"
(stale / "b.png").unlink()
checks["deleted_file_still_listed_with_no_indexing"] = names("--no-indexing") == ["a.png", "b.png"]
checks["deleted_file_dropped_by_default"] = names() == ["a.png"]

# same size and modification time, new pixels
kept = fresh("kept")
draw(kept / "x.bmp", "red", CIRCLE)
before = search(kept, "a blue square")
stamp = (kept / "x.bmp").stat()
draw(kept / "x.bmp", "blue", SQUARE)
assert (kept / "x.bmp").stat().st_size == stamp.st_size
os.utime(kept / "x.bmp", ns=(stamp.st_atime_ns, stamp.st_mtime_ns))
after = search(kept, "a blue square")
checks["same_size_and_time_edit_is_missed"] = before == after
observed["kept"] = {"before": before, "after": after}

# two different large uncompressed images with identical first MiB and last KiB
twins = fresh("twins")
draw(twins / "circle.bmp", "red", "circle 512,512 512,362", size=1024)
search(twins, "a blue square")
draw(twins / "square.bmp", "blue", "rectangle 362,362 662,662", size=1024)
a, b = (twins / "circle.bmp").read_bytes(), (twins / "square.bmp").read_bytes()
checks["twins_differ_but_share_head_tail_size"] = a != b and len(a) == len(b) and a[:1 << 20] == b[:1 << 20] and a[-1024:] == b[-1024:]
blue = dict(search(twins, "a blue square"))
checks["second_large_bmp_gets_first_ones_score"] = blue["circle.bmp"] == blue["square.bmp"]
observed["twins"] = blue
shutil.copy(twins / "square.bmp", fresh("alone") / "square.bmp")
alone = search(WORK / "alone", "a blue square")[0][1]
clean = OUT / "tmp/clean-data"  # same model files, empty index
shutil.rmtree(clean, ignore_errors=True)
shutil.copytree(DATA, clean, copy_function=os.link, ignore=shutil.ignore_patterns("db.sqlite3*"))
truth = json.loads(rclip(WORK / "alone", "--json", "a blue square", data=clean).stdout)[0]["score"]
shutil.rmtree(clean)
checks["wrong_vector_follows_the_file_to_another_folder"] = alone == blue["circle.bmp"]
checks["clean_index_scores_square_higher_by_over_0.1"] = truth - alone > 0.1
observed["square_alone_shared_index"], observed["square_alone_clean_index"] = alone, truth

# added after the first recorded run: absent subjects close to present ones
absent = {q: search(library, "--top", "1", q)[0] for q in ("a green square", "a yellow circle", "the word CAT")}
observed["absent"] = absent
checks["some_absent_subject_outscores_some_correct_match"] = max(v[1] for v in absent.values()) > worst_right

(OUT / "observed.json").write_text(json.dumps(observed, indent=1) + "\n")
(OUT / "checks.json").write_text(json.dumps(checks, indent=1) + "\n")
failed = [k for k, v in checks.items() if (k == "text_all_correct" and not v)
          or (k.startswith("image_top1") and v["want"] != v["got"])]
for name in failed:
    print(f"KNOWN FAIL: {name}")
if not checks["negative_control_rotated_expectation_fails"]:
    sys.exit("negative control passed: the checker is broken")
