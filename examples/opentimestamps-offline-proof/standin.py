"""STAND-INS on 127.0.0.1: a calendar that speaks the OpenTimestamps HTTP protocol, and a "Bitcoin node" that
answers three JSON-RPC calls about blocks made up here. No real calendar, chain or proof of work is involved."""
import calendar as clock
import hashlib
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PENDING, BITCOIN = bytes.fromhex("83dfe30d2ef90c8e"), bytes.fromhex("0588960d73d71901")
BLOCK_TIME = clock.timegm((2020, 1, 2, 23, 30, 0))  # invented; late in the day so that time zones matter


def d256(b: bytes) -> bytes:
    return hashlib.sha256(hashlib.sha256(b).digest()).digest()


def number(n: int) -> bytes:
    out = bytearray()
    while n > 0x7F:
        out.append(n & 0x7F | 0x80)
        n >>= 7
    return bytes(out + bytes([n]))


def attest(tag: bytes, payload: bytes) -> bytes:
    return b"\x00" + tag + number(len(payload)) + payload


def step(op: int, arg: bytes) -> bytes:
    return bytes([op]) + number(len(arg)) + arg


class Quiet(BaseHTTPRequestHandler):
    def log_message(self, *_: object) -> None:
        pass

    def reply(self, status: int, body: bytes) -> None:
        try:
            self.send_response(status)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # the client had given up


def serve(handler: type[Quiet], owner: object) -> tuple[ThreadingHTTPServer, str]:
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    server.daemon_threads = True
    server.owner = owner  # type: ignore[attr-defined]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"127.0.0.1:{server.server_address[1]}"


class Node:
    """height -> 80-byte header. `ots verify` asks for the count, the hash at a height and the header."""

    def __init__(self) -> None:
        self.headers: dict[int, bytes] = {}
        self.calls: list[str] = []
        _, self.address = serve(NodeHandler, self)
        self.url = f"http://user:pass@{self.address}/"

    def mine(self, height: int, root: bytes, when: int = BLOCK_TIME) -> None:
        parts = [(2).to_bytes(4, "little"), bytes(32), root, when.to_bytes(4, "little"), bytes(8)]
        self.headers[height] = b"".join(parts)  # zero nonce and target: no proof of work at all


class NodeHandler(Quiet):
    def do_POST(self) -> None:
        node: Node = self.server.owner  # type: ignore[attr-defined]
        ask = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        method, params = ask["method"], ask["params"]
        node.calls.append(method)
        result, error = None, None
        if method == "getblockcount":
            result = max(node.headers, default=0)
        elif method == "getblockhash" and params[0] in node.headers:
            result = d256(node.headers[params[0]])[::-1].hex()
        elif method == "getblockheader":
            result = next(h.hex() for h in node.headers.values() if d256(h)[::-1].hex() == params[0])
        else:
            error = {"code": -8, "message": "Block height out of range"}
        self.reply(200, json.dumps({"result": result, "error": error, "id": ask["id"]}).encode())


class Calendar:
    """mode: good, slow (holds the request open), nonsense (random bytes), lie (claims a block that does not back it)."""

    def __init__(self, node: Node, mode: str = "good", height: int = 101) -> None:
        self.node, self.mode, self.height = node, mode, height
        self.posts: list[tuple[str, dict[str, str], bytes]] = []
        self.gets: list[str] = []
        self.confirmed = False
        self.release = threading.Event()
        self.got_get = threading.Event()
        _, self.address = serve(CalendarHandler, self)
        self.url = f"http://{self.address}"

    def submit(self, digest: bytes) -> bytes:
        """Like a real calendar: mix the digest with calendar data and promise to look after the result."""
        if self.mode == "nonsense":
            return b"\xf9nonsense"
        if self.mode.startswith("lie"):
            own_step = b"" if self.mode == "lie-flat" else step(0xF0, b"\x33" * 16) + b"\x08"
            return own_step + attest(BITCOIN, number(self.height))
        uri = self.url.encode()
        return step(0xF0, b"\x11" * 16) + b"\x08" + step(0xF1, b"\x5e\x00\x00\x01") + step(0xF0, b"\x22" * 8) + attest(PENDING, number(len(uri)) + uri)

    def path(self, commitment: bytes) -> bytes:
        """Path from the commitment to a block: into a transaction-like message, hashed twice, one merkle sibling, hashed twice."""
        if self.mode == "lie":
            return b"\x08" + attest(BITCOIN, number(self.height))
        before, after, sibling = b"stand-in transaction ", b"\x00\x00\x00\x00", hashlib.sha256(b"sibling").digest()
        self.node.mine(self.height, d256(d256(before + commitment + after) + sibling))
        return step(0xF1, before) + step(0xF0, after) + b"\x08\x08" + step(0xF0, sibling) + b"\x08\x08" + attest(BITCOIN, number(self.height))


class CalendarHandler(Quiet):
    def do_POST(self) -> None:
        cal: Calendar = self.server.owner  # type: ignore[attr-defined]
        body = self.rfile.read(int(self.headers["Content-Length"]))
        cal.posts.append((self.path, dict(self.headers.items()), body))
        if cal.mode == "slow":
            cal.release.wait(60)
        self.reply(200, cal.submit(body))

    def do_GET(self) -> None:
        cal: Calendar = self.server.owner  # type: ignore[attr-defined]
        cal.gets.append(self.path)
        cal.got_get.set()
        if cal.confirmed:
            self.reply(200, cal.path(bytes.fromhex(self.path.rsplit("/", 1)[1])))
        else:
            self.reply(404, b"Pending confirmation in Bitcoin blockchain")
