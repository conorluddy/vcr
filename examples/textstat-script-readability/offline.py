"""Stop the process if anything looks up a host or opens a connection."""
import sys


def forbid_network():
    def hook(event, _args):
        if event in ("socket.connect", "socket.getaddrinfo"):
            raise RuntimeError(f"network use: {event}")

    sys.addaudithook(hook)
