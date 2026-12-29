"""Records and refuses every socket call or name lookup made through Python in this process."""
import sys

CALLS = []


def _hook(event, args):
    if event.startswith("socket.") or event == "urllib.Request":
        CALLS.append([event, str(args[0])[:60]])
        raise OSError("network refused by the fixture")


sys.addaudithook(_hook)
