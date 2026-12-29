"""Record every connection and program a git-sim run starts (loaded through PYTHONPATH)."""
import json
import os
import sys

LOG = os.environ.get("AUDIT_LOG")
WATCHED = ("socket.connect", "socket.getaddrinfo", "subprocess.Popen", "os.system", "webbrowser.open")


def record(event, args):
    if event in WATCHED:
        detail = args[1] if event in ("subprocess.Popen", "socket.connect") else args[0]
        with open(LOG, "a", encoding="utf-8") as log:
            log.write(json.dumps([event, detail], default=str) + "\n")


if LOG:
    sys.addaudithook(record)
