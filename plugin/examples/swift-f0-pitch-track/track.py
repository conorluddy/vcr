"""One tracking run in its own process: track.py <wav> <threads>. Prints a hash of the raw result."""
import hashlib
import sys

from swift_f0 import SwiftF0


def digest(result):
    return hashlib.sha256(result.timestamps.tobytes() + result.pitch_hz.tobytes() + result.confidence.tobytes()).hexdigest()


if __name__ == "__main__":
    print(digest(SwiftF0(threads=int(sys.argv[2])).detect_file(sys.argv[1])))
