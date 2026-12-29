"""The fetch step here: first with nothing reachable, then with a stand-in on localhost. run.sh points every proxy
at a dead port and no real server is contacted."""

import json
import socket
import sys
import threading
import time
import warnings
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import osmnx as ox
import requests
from prettymapp.geo import get_aoi
from prettymapp.osm import get_osm_geometries, get_osm_geometries_from_xml

warnings.simplefilter("ignore")
source, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
asked, slept, found = [], [], {}
real_send, real_lookup = requests.Session.send, socket.gethostbyname


def send(self, request, **kwargs):
    asked.append(f"{request.method} {request.url.split('?')[0]}")
    return real_send(self, request, **kwargs)


def no_name(host):
    raise socket.gaierror(f"no DNS for {host}")


def files():
    return sorted({str(p.parent) for p in Path().rglob("*") if p.is_file()})


requests.Session.send, socket.gethostbyname = send, no_name
time.sleep = slept.append  # the pause is recorded, not waited for
area = get_aoi(coordinates=(60.0, -20.0), radius=300)
for name, call in {
    "get_aoi(coordinates)": lambda: get_aoi(coordinates=(60.0, -20.0)),
    "get_osm_geometries_from_xml": lambda: get_osm_geometries_from_xml(source, aoi=area),
    "get_osm_geometries": lambda: get_osm_geometries(area),
    "get_aoi(address)": lambda: get_aoi(address="Nowhere"),
}.items():
    asked.clear()
    slept.clear()
    try:
        call()
        outcome = "ok"
    except Exception as error:  # noqa: BLE001  the kind of error is the finding
        outcome = f"{type(error).__module__}.{type(error).__name__}"
    found[f"no network: {name}"] = {"outcome": outcome, "asked": list(asked), "pauses": list(slept), "files": files()}

elements = ox._osm_xml._overpass_json_from_xml(source, "utf-8")  # the shape Overpass answers in
requests_seen = []


class StandIn(BaseHTTPRequestHandler):
    def do_POST(self):  # noqa: N802
        requests_seen.append(self.rfile.read(int(self.headers["Content-Length"])))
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
first = get_osm_geometries(area)
local = get_osm_geometries_from_xml(source, aoi=area)
found["stand-in: same table as from the file"] = bool(first.reset_index(drop=True).equals(local.reset_index(drop=True)))
found["stand-in: written to the working folder"] = [f"{f}/<sha1>.json" for f in files()]
elements["elements"] = [e for e in elements["elements"] if not e.get("tags", {}).get("building")]  # the town is torn down
again = get_osm_geometries(area)
found["stand-in: second call sees the map edit"] = "urban" not in set(again.landcover_class)
found["stand-in: requests for two calls"] = len(requests_seen)
ox.settings.use_cache = False
found["stand-in: use_cache=False sees the map edit"] = "urban" not in set(get_osm_geometries(area).landcover_class)
server.shutdown()
(out / "traps-online.json").write_text(json.dumps(found, indent=1))
