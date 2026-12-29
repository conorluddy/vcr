"""What OSMnx's download route does here: first with nothing reachable, then with a stand-in on localhost.

run.sh points every proxy at a dead port. No real server is contacted.
"""

import json
import socket
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs

import osmnx as ox
import requests

source, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
asked, slept, found = [], [], {}
real_send = requests.Session.send


def send(self, request, **kwargs):
    asked.append(f"{request.method} {request.url.split('?')[0]}")
    return real_send(self, request, **kwargs)


def no_name(host):
    raise socket.gaierror(f"no DNS for {host}")


def files():
    return sorted(str(p.parent) for p in Path().rglob("*") if p.is_file())


requests.Session.send = send
time.sleep = slept.append  # the pause is recorded, not waited for
real_lookup, socket.gethostbyname = socket.gethostbyname, no_name
box = (-20.01, 44.99, -19.97, 45.02)
for name, call in {
    "graph_from_xml": lambda: ox.graph_from_xml(source),
    "features_from_xml": lambda: ox.features_from_xml(source),
    "graph_from_bbox": lambda: ox.graph_from_bbox(box),
    "graph_from_place": lambda: ox.graph_from_place("Nowhere"),
}.items():
    asked.clear()
    slept.clear()
    try:
        call()
        outcome = "ok"
    except requests.exceptions.RequestException as error:
        outcome = type(error).__name__
    found[f"no network: {name}"] = {"outcome": outcome, "asked": list(asked), "pauses": list(slept), "files": files()}

elements = ox._osm_xml._overpass_json_from_xml(source, "utf-8")  # the shape Overpass answers in
queries = []


class StandIn(BaseHTTPRequestHandler):
    def do_POST(self):  # noqa: N802
        queries.append(parse_qs(self.rfile.read(int(self.headers["Content-Length"])).decode())["data"][0])
        body = json.dumps(elements).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


server = HTTPServer(("127.0.0.1", 0), StandIn)
threading.Thread(target=server.serve_forever, daemon=True).start()
socket.gethostbyname = real_lookup
ox.settings.overpass_url = f"http://127.0.0.1:{server.server_port}/api"
ox.settings.overpass_rate_limit = False
ox.settings.requests_kwargs = {"proxies": {"http": "", "https": ""}}
ox.graph_from_bbox(box)
found["stand-in: default query asks for"] = queries[0].split("(way")[1].split("(poly")[0]
found["stand-in: written to the working folder"] = [f"{f}/<sha1>.json" for f in files()]
elements["elements"] = [e for e in elements["elements"] if e["id"] != 1018]  # the bridge is closed on the map
again = ox.graph_from_bbox(box)
found["stand-in: second call sees the map edit"] = not any(d.get("bridge") for *_, d in again.edges(data=True))
found["stand-in: requests for two calls"] = len(queries)
ox.settings.use_cache = False
fresh = ox.graph_from_bbox(box)
found["stand-in: use_cache=False sees the map edit"] = not any(d.get("bridge") for *_, d in fresh.edges(data=True))
server.shutdown()
out.joinpath("online.json").write_text(json.dumps(found, indent=2))
