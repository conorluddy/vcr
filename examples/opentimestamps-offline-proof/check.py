"""Runs `ots` against shipped proofs and the stand-ins in standin.py, and writes output/result.json. See README.md."""
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
from importlib.metadata import version
from itertools import groupby
from pathlib import Path

from otsproof import Proof, txid
from standin import BLOCK_TIME, Calendar, Node

OUT = Path(__file__).resolve().parent / "output"
UP, WORK, CACHE = OUT / "upstream", OUT / "work", OUT / "cache"
OTS = [sys.executable, "-I", str(Path(sys.executable).parent / "ots")]
LOCAL = re.compile(r"http://127\.0\.0\.1:\d+$")
names: dict[str, str] = {}  # what varies from run to run -> a fixed word
log = (OUT / "transcript.txt").open("w")


def sha(p: Path | bytes) -> str:
    return hashlib.sha256(p if isinstance(p, bytes) else p.read_bytes()).hexdigest()


def tidy(text: str) -> str:
    for value, word in names.items():
        text = text.replace(value, word)
    text = text.replace(f"{WORK}/", "").replace(str(OUT), "<output>")
    text = re.sub(r"\[Errno \d+\]", "[Errno]", text)  # numbers differ between systems
    return re.sub(r"\b[0-9a-f]{64}\b", "<hash>", text).strip()


def command(args: tuple[object, ...], common: tuple[object, ...]) -> list[str]:
    """The only way `ots` is started. Refuses anything that could reach a real calendar."""
    a, c = [str(x) for x in args], [str(x) for x in common]
    calendars = [a[i + 1] for i, x in enumerate(a) if x == "-c"] + [c[i + 1] for i, x in enumerate(c) if x == "-l"]
    if not all(LOCAL.match(u) for u in calendars) or "--btc-wallet" in a or "-b" in a or (a[0] == "stamp" and "-c" not in a):
        raise SystemExit(f"refused: {a} could leave this machine")
    return [*OTS, "--no-default-whitelist", *c, *a]


def ots(*args: object, common: tuple[object, ...] = (), tz: str = "UTC") -> tuple[int, str]:
    run = subprocess.run(command(args, common), capture_output=True, cwd=WORK, timeout=50, env={**os.environ, "TZ": tz})
    text = tidy((run.stdout + run.stderr).decode(errors="replace"))
    log.write(f"$ ots {tidy(' '.join(map(str, [*common, *args])))}\n{text}\n[exit {run.returncode}]\n\n")
    return run.returncode, text


def brief(r: tuple[int, str]) -> dict[str, object]:
    """Exit code and lines. Lines about calendars come in a different order each run, so neighbours are sorted."""
    says: list[str] = []
    for calendars, lines in groupby(r[1].splitlines(), lambda x: x.startswith(("Calendar ", "Ignoring ", "Got "))):
        says += sorted(lines) if calendars else lines
    return {"exit": r[0], "says": says}


def ffmpeg(*args: object) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, args)], check=True, cwd=WORK)


def copy(src: Path, name: str) -> Path:
    return Path(shutil.copyfile(src, WORK / name))


def flip(data: bytes, at: int) -> bytes:
    return data[:at] + bytes([data[at] ^ 1]) + data[at + 1 :]


def down(cal: Calendar | Node) -> str:
    """An address where nothing listens (port 9, the discard service)."""
    return cal.url.replace(cal.address, "127.0.0.1:9")


shutil.rmtree(WORK, ignore_errors=True)
WORK.mkdir()
checks: dict[str, object] = {}
seen: dict[str, object] = {}
OFF = ("--no-cache",)

# 1 and 2. Proofs shipped in the project's repository.
shipped: dict[str, object] = {}
for name in ("hello-world.txt", "bad-stamp.txt", "two-calendars.txt", "incomplete.txt", "gdp2q25-2nd.pdf", "sha1/a-or-b"):
    file = UP / f"{name}.ots"
    proof = Proof(file.read_bytes())
    lines = [x.strip().removeprefix("-> ") for x in subprocess.run(command(("info", file), OFF), capture_output=True, text=True, check=True).stdout.splitlines()]
    told = [x for x in lines if re.match(r"(append|prepend|sha|ripemd)", x)]
    roots = [x.split()[-1] for x in lines if "merkle root" in x]
    claims = [x.removeprefix("verify ") for x in lines if x.startswith("verify ")]
    mine = [f"PendingAttestation({v!r})" if k == "pending" else f"BitcoinBlockHeaderAttestation({v})" for k, v, _ in proof.attestations]
    facts: dict[str, object] = {
        "file_hash": proof.hash,
        "operations": len(proof.steps),
        "attestations": mine,
        "ots_info_agrees": lines[0] == f"File {proof.hash} hash: {proof.digest.hex()}" and told == [t for _, t in proof.steps]
        and claims == mine and roots == [m[::-1].hex() for k, _, m in proof.attestations if k == "bitcoin"],
    }
    if name != "gdp2q25-2nd.pdf":  # its PDF is not in the repository
        media = UP / ("sha1/a" if name.startswith("sha1") else name)
        bad = WORK / "changed.bin"
        bad.write_bytes(flip(media.read_bytes(), 3))
        good, wrong = ots("verify", "-f", media, file, common=(*OFF, "--no-bitcoin")), ots("verify", "-f", bad, file, common=(*OFF, "--no-bitcoin"))
        facts["hashlib_agrees"] = hashlib.new(proof.hash, media.read_bytes()).digest() == proof.digest
        facts["right_file"], facts["one_byte_changed"] = brief(good), brief(wrong)
        facts["tied_to_bytes"] = "not match" not in good[1] and wrong == (1, "File does not match original!")
    shipped[name] = facts
seen["shipped"] = shipped
gdp, two = Proof((UP / "gdp2q25-2nd.pdf.ots").read_bytes()), Proof((UP / "two-calendars.txt.ots").read_bytes())
published = re.search(r"\b[0-9a-f]{64}\b", (UP / "gdp2q25-2nd.pdf.ots.txt").read_text())
README_OPS = "append 839037eef449dec6dac322ca97347c45|sha256|append 6b4023b6edd3a0eeeb09e5d718723b9e|sha256|prepend 57d46515|append eadd66b1688d5574|append a3ad701ef9f10535a84968b5a99d8580|sha256|prepend 57d46516|append 647b90ea1b270a97"
checks["1 parser and ots info agree on 6 shipped proofs"] = all(f["ots_info_agrees"] for f in shipped.values())  # type: ignore[index]
checks["1 published transaction id found in gdp2q25"] = bool(published) and published[0] in [txid(m) for m in gdp.messages]
checks["1 two-calendars has the operations the README prints"] = "|".join(t for _, t in two.steps) == README_OPS
checks["2 five shipped proofs tied to exact bytes"] = all(f["tied_to_bytes"] and f["hashlib_agrees"] for f in shipped.values() if "right_file" in f)  # type: ignore[index,operator]
a, b = UP / "sha1/a", UP / "sha1/b"
pair = [ots("verify", "-f", f, UP / "sha1/a-or-b.ots", common=(*OFF, "--no-bitcoin"))[1] for f in (a, b)]
seen["SHA-1 proof accepts two different files"] = pair[0] == pair[1] and "not match" not in pair[0] and sha(a) != sha(b)

# 3. Stamp a clip drawn here.
node = Node()
A, B = Calendar(node, height=101), Calendar(node, height=102)
SLOW, NONSENSE, LIAR = Calendar(node, "slow"), Calendar(node, "nonsense"), Calendar(node, "lie", height=103)
for word, thing in {"CAL_A": A, "CAL_B": B, "CAL_SLOW": SLOW, "CAL_NONSENSE": NONSENSE, "CAL_LIAR": LIAR, "NODE": node}.items():
    names[thing.url] = word
ffmpeg("-f", "lavfi", "-i", "testsrc2=s=320x180:r=25:d=1", "-f", "lavfi", "-i", "sine=440:d=1", "-pix_fmt", "yuv420p", "clip.mp4")
clip, clip_ots = WORK / "clip.mp4", WORK / "clip.mp4.ots"
stamp = ots("stamp", "-c", A.url, "-c", B.url, clip)
seen["stamp"] = brief(stamp)
again = ots("stamp", "-c", A.url, "-c", B.url, copy(clip, "same-bytes.mp4"))
fresh = Proof(clip_ots.read_bytes())
sent = A.posts[0][2]
wire = [f"{path} {headers}" for path, headers, _ in A.posts + B.posts]
checks["3 stamp"] = {
    "exit 0 and proof written": stamp[0] == 0 and again[0] == 0,
    "one 32-byte body to each calendar": [len(p[2]) for p in A.posts[:1] + B.posts[:1]] == [32, 32] and len(A.posts) == len(B.posts) == 2,
    "both calendars get the same value": sent == B.posts[0][2],
    "value is not the file sha256": sha(clip) != sent.hex(),
    "file name not in path or headers": not any("clip" in w or "same-bytes" in w for w in wire),
    "same file again sends another value": A.posts[1][2] != sent,
    "proof holds the file sha256": fresh.digest.hex() == sha(clip),
    "parser reaches the bytes the calendars received": sent in fresh.messages,
}
seen["request"] = {"line": "POST " + A.posts[0][0], "headers": {k: v for k, v in A.posts[0][1].items() if k != "Host"}}
seen["nonce"] = {"step": fresh.steps[0][1].split()[0], "bytes": fresh.arguments[0][1], "differs per stamp": fresh.steps[0] != Proof((WORK / "same-bytes.mp4.ots").read_bytes()).steps[0]}

# 4 and 5. Pending, then upgraded.
N = ("--bitcoin-node", node.url)
LA, LAB = ("-l", A.url), ("-l", A.url, "-l", B.url)
pending = ots("verify", clip_ots, common=(*OFF, *N, *LAB))
checks["4 pending proof does not verify"] = pending[0] == 1 and "Success" not in pending[1]
seen["verify, pending"] = brief(pending)
asks = A.gets[0].removeprefix("/timestamp/")
seen["verify and upgrade ask"] = {"line": f"GET {A.gets[0].replace(asks, '<commitment>')}", "commitment is the value the calendar promised to look after": bytes.fromhex(asks) == fresh.attestations[0][2]}
seen["info, pending: exit"] = ots("info", clip_ots)[0]
seen["upgrade, pending"] = brief(ots("upgrade", clip_ots, common=(*OFF, *LAB)))
seen["upgrade, calendar not in whitelist"] = brief(ots("upgrade", clip_ots, common=OFF))
A.confirmed = True
before = clip_ots.read_bytes()
seen["upgrade --dry-run"] = {**brief(ots("upgrade", "-n", clip_ots, common=(*OFF, *LAB))), "file unchanged": clip_ots.read_bytes() == before}

# Verify can succeed on a proof whose file is still incomplete.
only = copy(clip, "verified-only.mp4")
only_ots = copy(clip_ots, "verified-only.mp4.ots")
first = ots("verify", only_ots, common=(*N, *LA))
seen["verify succeeds through the calendar, file stays pending"] = {
    "first": brief(first), "proof file unchanged": only_ots.read_bytes() == before,
    "calendar gone, cache kept": brief(ots("verify", only_ots, common=N)),
    "calendar gone, no cache": brief(ots("verify", only_ots, common=(*OFF, *N)))}

up = ots("upgrade", clip_ots, common=(*OFF, *LAB))
seen["upgrade"] = brief(up)
done = Proof(clip_ots.read_bytes())
root = next(m for k, _, m in done.attestations if k == "bitcoin")
checks["5 upgrade"] = {
    "exit 0": up[0] == 0,
    "old proof kept as .bak": (WORK / "clip.mp4.ots.bak").read_bytes() == before,
    "parser path from file sha256 ends at the header's merkle root": done.digest.hex() == sha(clip) and root == node.headers[101][36:68],
}
gets = len(B.gets)
seen["upgrade again, second calendar now confirmed"] = {**brief(ots("upgrade", clip_ots, common=(*OFF, *LAB))), "second calendar asked": len(B.gets) > gets}

# 6. Verify, and every way it should refuse.
ok = ots("verify", clip_ots, common=(*OFF, *N))
seen["verify"] = brief(ok)
seen["RPC calls to the node"] = sorted(set(node.calls))
good_ots, header = clip_ots.read_bytes(), node.headers[101]
clip_bad, nonce_bad, height_bad = WORK / "clip-changed.mp4", WORK / "nonce.ots", WORK / "height.ots"
clip_bad.write_bytes(flip(clip.read_bytes(), clip.stat().st_size // 2))
nonce_bad.write_bytes(flip(good_ots, done.arguments[0][0]))
tag = bytes.fromhex("0588960d73d71901") + b"\x01"
height_bad.write_bytes(good_ots.replace(tag + bytes([101]), tag + bytes([99])))
refusals = {
    "one byte changed in the MP4": ots("verify", "-f", clip_bad, clip_ots, common=(*OFF, *N)),
    "nonce changed in the proof": ots("verify", "-f", clip, nonce_bad, common=(*OFF, *N)),
    "height changed in the proof": ots("verify", "-f", clip, height_bad, common=(*OFF, *N)),
    "no node configured": ots("verify", clip_ots, common=OFF),
    "node down": ots("verify", clip_ots, common=(*OFF, "--bitcoin-node", down(node))),
}
node.headers[101] = flip(header, 40)
refusals["header root has one changed bit"] = ots("verify", clip_ots, common=(*OFF, *N))
node.headers[101] = header
checks["6 verify"] = {"exit 0, height and date": ok[0] == 0 and "Success! Bitcoin block 101 attests existence as of 2020-01-02 UTC" in ok[1],
                      **{k: r[0] == 1 and "Success" not in r[1] for k, r in refusals.items()}}
seen["verify refuses"] = {k: brief(r) for k, r in refusals.items()}
seen["--no-bitcoin on a complete, correct proof"] = brief(ots("verify", clip_ots, common=(*OFF, "--no-bitcoin")))
seen["same proof read in Tokyo time"] = ots("verify", clip_ots, common=(*OFF, *N), tz="JST-9")[1].splitlines()[-1]

# The client believes whatever the node says: made-up block for a real shipped proof.
fake = Node()
names[fake.url] = "MADE_UP_NODE"
hello, badst = UP / "hello-world.txt.ots", UP / "bad-stamp.txt.ots"
fake.mine(358391, Proof(hello.read_bytes()).attestations[0][2], BLOCK_TIME)
seen["made-up header (no proof of work, year 2020) for shipped 2015 proofs"] = {
    "hello-world says": ots("verify", "-f", UP / "hello-world.txt", hello, common=(*OFF, "--bitcoin-node", fake.url))[1],
    "bad-stamp says": ots("verify", "-f", UP / "bad-stamp.txt", badst, common=(*OFF, "--bitcoin-node", fake.url))[1]}

# 7. What happens to media.
renamed = copy(clip, "final_v2.mp4")
ffmpeg("-i", clip, "-c", "copy", "-metadata", "title=Final", "remux.mp4")
ffmpeg("-i", clip, "-crf", "18", "reencode.mp4")
media = {f: ots("verify", "-f", WORK / f, clip_ots, common=(*OFF, *N)) for f in ("final_v2.mp4", "remux.mp4", "reencode.mp4")}
checks["7 media"] = {"renamed copy verifies": media["final_v2.mp4"][0] == 0, "stream copy refused": media["remux.mp4"] == (1, "File does not match original!"),
                     "re-encode refused": media["reencode.mp4"] == (1, "File does not match original!")}
lone = copy(clip_ots, "moved.mp4.ots")
seen["verify when only the proof was renamed"] = brief(ots("verify", lone, common=(*OFF, *N)))
seen["verify -d with the digest alone"] = ots("verify", "-d", sha(clip), clip_ots, common=(*OFF, *N))[0]

# Recorded: stamping when calendars misbehave.
def trial(name: str, *args: object, watch: Calendar = A) -> dict[str, object]:
    file = copy(clip, name)
    n = len(watch.posts)
    r = ots("stamp", *args, file)
    return {**brief(r), "proof written": Path(f"{file}.ots").exists(), "hash already sent": len(watch.posts) > n}


seen["stamp: one -c, -m left at 2"] = trial("m2.mp4", "-c", A.url)
seen["stamp: one good, one down, -m 2"] = trial("down2.mp4", "-c", A.url, "-c", down(B))
seen["stamp: one good, one down, -m 1"] = trial("down1.mp4", "-m", 1, "-c", A.url, "-c", down(B))
seen["stamp: one good, one never answers, -m 1"] = trial("slow1.mp4", "-m", 1, "--timeout", 4, "-c", A.url, "-c", SLOW.url)
seen["stamp: one good, one nonsense, -m 2"] = trial("nons2.mp4", "-c", A.url, "-c", NONSENSE.url)
SLOW.release.set()
loud = ots("stamp", "-m", 1, "-c", A.url, "-c", down(B), copy(clip, "loud.mp4"), common=("-v",))
seen["-v on stamp shows the failed calendar"] = "Connection refused" in loud[1]

# A calendar that answers with a false block.
false = trial("lied.mp4", "-c", A.url, "-c", LIAR.url)
node.mine(103, hashlib.sha256(b"some other block").digest())
lied, asked = WORK / "lied.mp4.ots", len(A.gets)
story: dict[str, object] = {"stamp": false["exit"], "upgrade": brief(ots("upgrade", lied, common=(*OFF, *LA))), "honest calendar asked": len(A.gets) > asked,
                            "verify": brief(ots("verify", lied, common=(*OFF, *N, *LA)))}
story["prune --no-verify --discard btc"] = brief(ots("prune", "--no-verify", "--discard", "btc", lied, common=OFF))
story["upgrade with prune's .bak in the way"] = brief(ots("upgrade", lied, common=(*OFF, *LA)))
Path(f"{lied}.bak").unlink()
story["upgrade after deleting it"] = brief(ots("upgrade", lied, common=(*OFF, *LA)))
story["verify after that"] = ots("verify", lied, common=(*OFF, *N))[0]
seen["calendar lies when stamping"] = story
LIAR.mode = "lie-flat"  # the same false block, attested on the shared value itself with no step of its own
ots("stamp", "-c", A.url, "-c", LIAR.url, copy(clip, "flat.mp4"))
seen["prune when the false block sits on the shared value"] = brief(ots("prune", "--no-verify", "--discard", "btc", WORK / "flat.mp4.ots", common=OFF))

# The same lie at upgrade time stays in the cache.
C = Calendar(node, height=104)
names[C.url] = "CAL_C"
node.mine(104, hashlib.sha256(b"another block").digest())
trial("cached.mp4", "-m", 1, "-c", C.url)
cached, LC = WORK / "cached.mp4.ots", ("-l", C.url)
honest = cached.read_bytes()
C.confirmed, C.mode = True, "lie"
poison: dict[str, object] = {"upgrade, calendar lies": brief(ots("upgrade", cached, common=LC)), "verify": ots("verify", cached, common=N)[0]}
C.mode = "good"
Path(f"{cached}.bak").unlink()
cached.write_bytes(honest)
asked = len(C.gets)
poison["calendar honest again, original proof restored"] = {**brief(ots("upgrade", cached, common=LC)), "calendar asked": len(C.gets) > asked, "verify": ots("verify", cached, common=N)[0]}
Path(f"{cached}.bak").unlink()
cached.write_bytes(honest)
poison["same with --no-cache"] = {**brief(ots("upgrade", cached, common=(*OFF, *LC))), "verify": ots("verify", cached, common=(*OFF, *N))[0]}
seen["a false answer stays in the cache"] = poison

# Files in the way.
keep = clip_ots.read_bytes()
n = len(A.posts)
r = ots("stamp", "-c", A.url, "-c", B.url, clip, copy(clip, "second.mp4"))
seen["stamp over an existing .ots, with a second file"] = {**brief(r), "old proof untouched": clip_ots.read_bytes() == keep, "hash already sent": len(A.posts) > n,
                                                          "second file got a proof": (WORK / "second.mp4.ots").exists()}
# Several files in one stamp.
one, other = copy(clip, "one.mp4"), copy(UP / "hello-world.txt", "other.txt")
n = len(A.posts)
ots("stamp", "-c", A.url, "-c", B.url, one, other)
p1, p2 = Proof((WORK / "one.mp4.ots").read_bytes()), Proof((WORK / "other.txt.ots").read_bytes())
seen["two files in one stamp"] = {"requests per calendar": len(A.posts) - n, "own nonce each": p1.steps[0] != p2.steps[0],
                                  "other file's sha256 inside the proof": bytes.fromhex(sha(other)) in (WORK / "one.mp4.ots").read_bytes(),
                                  "proofs can be linked (same attested values)": {m for _, _, m in p1.attestations} == {m for _, _, m in p2.attestations}}

# --wait.
W = Calendar(node, height=105)
names[W.url] = "CAL_W"


def waiting(*args: object, common: tuple[object, ...], ready: Calendar | None) -> tuple[subprocess.Popen[bytes], Path]:
    text = WORK / "wait.log"
    with text.open("wb") as f:
        p = subprocess.Popen(command(args, (*OFF, "-w", "--wait-interval", "1", *common)), cwd=WORK, stdout=f, stderr=f)
    if ready and not ready.got_get.wait(30):
        p.kill()
        raise SystemExit("--wait never asked the calendar")
    return p, text


stopped = copy(clip, "stopped.mp4")
p, _ = waiting("stamp", "-m", 1, "-c", W.url, stopped, common=(), ready=W)
p.send_signal(signal.SIGTERM)
p.wait(30)
seen["stamp --wait stopped before the block"] = {"hash already sent": len(W.posts) == 1, "proof written": Path(f"{stopped}.ots").exists()}
W.got_get.clear()
p, _ = waiting("stamp", "-m", 1, "-c", W.url, copy(clip, "waited.mp4"), common=(), ready=W)
W.confirmed = True
seen["stamp --wait until the block"] = {"exit": p.wait(40), "verify": ots("verify", WORK / "waited.mp4.ots", common=(*OFF, *N))[0]}
p, text = waiting("upgrade", WORK / "down1.mp4.ots", common=(), ready=None)
try:
    seen["upgrade --wait, calendar not in whitelist"] = p.wait(4)
except subprocess.TimeoutExpired:
    p.kill()
    p.wait()
    seen["upgrade --wait, calendar not in whitelist"] = "still running after 4 s, stopped here"

# Cache.
help_text = subprocess.run([*OTS, "--help"], capture_output=True, text=True, check=True, env={k: v for k, v in os.environ.items() if k != "XDG_CACHE_HOME"}).stdout
files = [x for x in CACHE.rglob("*") if x.is_file()]
seen["cache"] = {"default without XDG_CACHE_HOME": "$HOME/.cache/ots" if f"{os.environ['HOME']}/.cache/ots" in re.sub(r"\s+", "", help_text) else "other",
                 "top folder": sorted(x.name for x in CACHE.iterdir()), "saved answers": len([x for x in files if x.name != "version"]), "each named after its commitment": all(re.fullmatch(r"[0-9a-f]{88}", x.name) for x in files if x.name != "version")}


def failed(tree: object, at: str = "") -> list[str]:
    if isinstance(tree, dict):
        return [y for k, v in tree.items() for y in failed(v, f"{at} / {k}".strip(" /"))]
    return [] if tree else [at]


result = {
    "versions": {p: version(p) for p in ("opentimestamps-client", "opentimestamps")},
    "stand-ins only": "no real calendar, no Bitcoin node, no real attestation",
    "checks": checks,
    "8 real calendar and real block": "NOT RUN: calendars unreachable from here, and a stamp is public for ever",
    "failed": failed(checks),
    "recorded": seen,
}
(OUT / "result.json").write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n")
