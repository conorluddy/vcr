"""A small reader for detached .ots proofs. Uses hashlib only and imports nothing from the OpenTimestamps packages.

Layout, as described in the library's source: magic, version byte 1, one hash tag, the file digest, then a tree.
A tree node is a list of items; every item but the last is preceded by 0xff. Item 0x00 is an attestation
(8-byte tag, length-prefixed payload); any other item is an operation byte (plus an argument for append and
prepend) followed by the node for its result. Integers are little-endian base 128.
"""
import hashlib

MAGIC = b"\x00OpenTimestamps\x00\x00Proof\x00\xbf\x89\xe2\xe8\x84\xe8\x92\x94"
HASHES = {0x02: "sha1", 0x03: "ripemd160", 0x08: "sha256"}
SIZES = {"sha1": 20, "ripemd160": 20, "sha256": 32}
KINDS = {"83dfe30d2ef90c8e": "pending", "0588960d73d71901": "bitcoin"}


class Bad(Exception):
    pass


class Proof:
    """steps: (depth, text) in file order; attestations: (kind, value, message it attests); messages: every value on the way."""

    def __init__(self, data: bytes):
        self.data, self.at = data, 0
        self.steps: list[tuple[int, str]] = []
        self.attestations: list[tuple[str, object, bytes]] = []
        self.messages: list[bytes] = []
        self.arguments: list[tuple[int, int]] = []  # (offset, length) of each append/prepend argument
        if self.take(len(MAGIC)) != MAGIC:
            raise Bad("not a proof")
        if self.take(1) != b"\x01":
            raise Bad("unknown version")
        tag = self.take(1)[0]
        if tag not in HASHES:
            raise Bad("unknown file hash")
        self.hash = HASHES[tag]
        self.digest = self.take(SIZES[self.hash])
        self.node(self.digest, 0)
        if self.at != len(data):
            raise Bad("trailing bytes")

    def take(self, n: int) -> bytes:
        if self.at + n > len(self.data):
            raise Bad("cut short")
        self.at += n
        return self.data[self.at - n : self.at]

    def number(self) -> int:
        value = shift = 0
        while True:
            byte = self.take(1)[0]
            value |= (byte & 0x7F) << shift
            shift += 7
            if not byte & 0x80:
                return value

    def node(self, message: bytes, depth: int) -> None:
        self.messages.append(message)
        while True:
            tag = self.take(1)[0]
            last = tag != 0xFF
            self.item(tag if last else self.take(1)[0], message, depth)
            if last:
                return

    def item(self, tag: int, message: bytes, depth: int) -> None:
        if tag == 0x00:
            kind = self.take(8).hex()
            payload = self.take(self.number())
            name = KINDS.get(kind, "unknown")
            if name == "pending":
                value: object = payload[1:].decode() if payload[0] < 128 else payload[2:].decode()
            elif name == "bitcoin":
                value = sum((b & 0x7F) << (7 * i) for i, b in enumerate(payload))
            else:
                value = kind
            self.attestations.append((name, value, message))
            return
        if tag in HASHES:
            text, result = HASHES[tag], hashlib.new(HASHES[tag], message).digest()
        elif tag in (0xF0, 0xF1):
            size = self.number()
            self.arguments.append((self.at, size))
            argument = self.take(size)
            text = ("append " if tag == 0xF0 else "prepend ") + argument.hex()
            result = message + argument if tag == 0xF0 else argument + message
        else:
            raise Bad(f"operation {tag:#x} not handled")
        self.steps.append((depth, text))
        self.node(result, depth + 1)


def txid(message: bytes) -> str:
    """Bitcoin's way of showing a double sha256: byte order reversed."""
    return hashlib.sha256(hashlib.sha256(message).digest()).digest()[::-1].hex()
