"""Run the planned `ia` commands anonymously and write machine-independent facts to output/checks.json."""
import getpass
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "output"
IA = str(OUT / "venv/bin/ia")
PHOTO_ITEM = "Ap11KSC69P632"
PHOTO = "Ap11-KSC-69P-632.jpg"
RIGHTS_ONLY_ITEM = "S69-39815"
LENDING_ITEM = "godchildrennovel00mart"
LENDING_PRIVATE_FILE = f"{LENDING_ITEM}_loans.json"
NO_ITEM = "vcr-fixture-nonexistent-item-7f3a9c"
PINNED = {"size": 138413, "md5": "2051fd34c5c985de643dd662bfbdbb7a"}

for name in ("home", "work", "fakehome"):
    shutil.rmtree(OUT / name, ignore_errors=True)
(OUT / "home").mkdir(parents=True)
(OUT / "work").mkdir()
(OUT / "ia.ini").write_text("")
ENV = {
    "PATH": os.environ["PATH"],
    "HOME": str(OUT / "home"),
    "IA_CONFIG_FILE": str(OUT / "ia.ini"),
    "LANG": "en_US.UTF-8",
    "LC_ALL": "en_US.UTF-8",
}
LOG = []


def ia(*args, env=ENV):
    done = subprocess.run([IA, *args], cwd=OUT / "work", env=env, capture_output=True, text=True, timeout=180)
    LOG.append(f"$ ia {' '.join(args)}\n[exit {done.returncode}]\n{done.stdout[:1500]}{done.stderr[:1500]}")
    return done


def curl_metadata(identifier):
    url = f"https://archive.org/metadata/{identifier}"
    return json.loads(subprocess.check_output(["curl", "-fsS", "--max-time", "60", url]))


def file_entry(record, name):
    return next(entry for entry in record["files"] if entry["name"] == name)


def matches_metadata(path, entry):
    data = path.read_bytes()
    return (
        len(data) == int(entry["size"])
        and hashlib.md5(data).hexdigest() == entry["md5"]
        and hashlib.sha1(data).hexdigest() == entry["sha1"]
    )


def fetch(folder, *args):
    """Run `ia download` into an empty folder; return exit code, files written and stderr."""
    destination = OUT / "work" / folder
    shutil.rmtree(destination, ignore_errors=True)
    destination.mkdir()
    done = ia("download", *args, f"--destdir={destination}")
    written = sorted(str(p.relative_to(destination)) for p in destination.rglob("*") if p.is_file())
    return {"exit": done.returncode, "files": written}, done


def wire_user_agent(env):
    seen = []

    class Capture(BaseHTTPRequestHandler):
        def do_GET(self):
            seen.append(self.headers.get("User-Agent", ""))
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b"{}")

        def log_message(self, *_):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Capture)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    proxy = f"http://127.0.0.1:{server.server_port}"
    ia("--insecure", "metadata", "local-probe", env={**env, "HTTP_PROXY": proxy, "http_proxy": proxy})
    server.shutdown()
    return seen[0]


checks, observed = {}, {}
observed["version"] = ia("--version").stdout.strip()
checks["version_is_5_13_0"] = observed["version"] == "5.13.0"

found = ia("search", 'title:"Ap11-KSC-69P-632" AND creator:NASA', "--itemlist")
checks["search_includes_pinned_item"] = found.returncode == 0 and PHOTO_ITEM in found.stdout.split()

record = json.loads(ia("metadata", PHOTO_ITEM).stdout)
plain = curl_metadata(PHOTO_ITEM)
metadata, entry = record["metadata"], file_entry(record, PHOTO)
observed["photo"] = {key: metadata.get(key) for key in ("identifier", "mediatype", "creator", "date", "licenseurl", "rights")}
observed["photo_file"] = {key: entry.get(key) for key in ("name", "source", "format", "size", "md5", "sha1")}
checks["photo_rights_fields"] = (
    metadata["identifier"] == PHOTO_ITEM
    and metadata["creator"] == "NASA"
    and metadata["licenseurl"] == "http://creativecommons.org/publicdomain/mark/1.0/"
)
checks["photo_file_pinned"] = int(entry["size"]) == PINNED["size"] and entry["md5"] == PINNED["md5"]
checks["ia_equals_curl"] = metadata == plain["metadata"] and entry == file_entry(plain, PHOTO)
checks["uploader_field_is_an_email"] = "@" in metadata.get("uploader", "")

result, _ = fetch("photo", PHOTO_ITEM, PHOTO)
observed["download"] = result
downloaded = OUT / "work/photo" / PHOTO_ITEM / PHOTO
checks["download_writes_only_the_named_file"] = result == {"exit": 0, "files": [f"{PHOTO_ITEM}/{PHOTO}"]}
checks["download_matches_size_md5_sha1"] = matches_metadata(downloaded, entry)
checks["download_is_jpeg"] = downloaded.read_bytes()[:3] == b"\xff\xd8\xff"

altered = bytearray(downloaded.read_bytes())
altered[len(altered) // 2] ^= 0xFF
control = OUT / "work/control.jpg"
control.write_bytes(altered)
checks["negative_control_rejects_one_changed_byte"] = not matches_metadata(control, entry)

# A same-size altered copy at the download path, with the server's mtime kept.
for label, flags in (("plain", []), ("checksum", ["--checksum"])):
    stamp = downloaded.stat().st_mtime
    downloaded.write_bytes(altered)
    os.utime(downloaded, (stamp, stamp))
    done = ia("download", PHOTO_ITEM, PHOTO, *flags, f"--destdir={OUT / 'work/photo'}")
    observed[f"altered_local_file_{label}"] = {"exit": done.returncode, "still_altered": downloaded.read_bytes() == bytes(altered)}

rights_only = json.loads(ia("metadata", RIGHTS_ONLY_ITEM).stdout)["metadata"]
observed["rights_only"] = {key: rights_only.get(key) for key in ("identifier", "creator", "licenseurl", "rights")}
checks["rights_item_has_rights_but_no_licenseurl"] = "licenseurl" not in rights_only and rights_only.get("rights") == "Public Domain"

lending = json.loads(ia("metadata", LENDING_ITEM).stdout)
private = file_entry(lending, LENDING_PRIVATE_FILE)
observed["lending"] = {
    "access-restricted-item": lending["metadata"].get("access-restricted-item"),
    "licenseurl": lending["metadata"].get("licenseurl"),
    "rights": lending["metadata"].get("rights"),
    "private_file_flag": private.get("private"),
    "private_file_has_md5": "md5" in private,
}
checks["lending_item_has_no_licence_or_rights"] = (
    observed["lending"]["access-restricted-item"] == "true"
    and observed["lending"]["licenseurl"] is None
    and observed["lending"]["rights"] is None
)
result, done = fetch("restricted", LENDING_ITEM, LENDING_PRIVATE_FILE)
observed["restricted_download"] = {**result, "status": next((code for code in ("401", "403") if f"{code} Client Error" in done.stderr), None)}
checks["restricted_download_fails_and_leaves_no_file"] = result["exit"] != 0 and result["files"] == []

done = ia("metadata", NO_ITEM)
observed["metadata_nonexistent"] = {"exit": done.returncode, "stdout": done.stdout.strip()}
observed["metadata_exists_nonexistent_exit"] = ia("metadata", "--exists", NO_ITEM).returncode
done = ia("list", NO_ITEM)
observed["list_nonexistent"] = {"exit": done.returncode, "stdout": done.stdout.strip()}
done = ia("search", f"identifier:{NO_ITEM}", "--itemlist")
observed["search_no_match"] = {"exit": done.returncode, "stdout": done.stdout.strip()}
for label, args in {
    "download_nonexistent_item": [NO_ITEM],
    "download_nonexistent_file": [PHOTO_ITEM, "no-such-file.jpg"],
    "download_unmatched_glob": [PHOTO_ITEM, "--glob=*.mp4"],
    "download_unmatched_format": [PHOTO_ITEM, "--format=h.264"],
    "download_one_good_one_missing": [PHOTO_ITEM, PHOTO, "no-such-file.jpg"],
    "download_quiet_missing_file": [PHOTO_ITEM, "no-such-file.jpg", "--quiet"],
}.items():
    result, done = fetch(label, *args)
    observed[label] = {**result, "silent": done.stdout + done.stderr == ""}

listed = ia("download", PHOTO_ITEM, "--dry-run").stdout.split()
checks["no_file_name_selects_every_file"] = len(listed) > 1 and any(url.endswith("_meta.xml") for url in listed)

agent = wire_user_agent(ENV)
(OUT / "user-agent.txt").write_text(agent + "\n")
private_words = [getpass.getuser(), platform.node().split(".")[0], "@"]
checks["user_agent_has_no_user_host_or_email"] = not any(word.lower() in agent.lower() for word in private_words if word)
checks["user_agent_anonymous"] = agent.startswith("internetarchive/5.13.0 (Darwin ") and "; None)" in agent

# A fake key in a fake home: IA_CONFIG_FILE naming a missing file does not stop it being used.
config = OUT / "fakehome/.config/internetarchive/ia.ini"
config.parent.mkdir(parents=True)
config.write_text("[s3]\naccess = FIXTUREFAKEKEY\nsecret = FIXTUREFAKESECRET\n")
fallback = {**ENV, "HOME": str(OUT / "fakehome"), "IA_CONFIG_FILE": str(OUT / "fakehome/missing.ini")}
observed["missing_config_file_falls_back_to_home"] = "FIXTUREFAKEKEY" in wire_user_agent(fallback)

checks["nothing_written_to_home"] = not any((OUT / "home").rglob("*"))

(OUT / "commands.log").write_text("\n".join(LOG))
(OUT / "checks.json").write_text(json.dumps({"checks": checks, "observed": observed}, indent=2, sort_keys=True) + "\n")
for name, passed in checks.items():
    if not passed:
        print(f"KNOWN FAIL: {name}", file=sys.stderr)
print(f"checks: {sum(checks.values())}/{len(checks)} passed")
