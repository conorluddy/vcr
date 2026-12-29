"""On PYTHONPATH for every suba run: note any network call, child processes included."""
import os
import sys


def note(event, args):
    if event in ("socket.connect", "socket.getaddrinfo", "urllib.Request"):
        with open(os.environ["AUDIT_LOG"], "a") as log:
            log.write(f"{event} {args[-1] if event.startswith('socket') else args[0]}\n")


if os.environ.get("AUDIT_LOG"):
    sys.addaudithook(note)
