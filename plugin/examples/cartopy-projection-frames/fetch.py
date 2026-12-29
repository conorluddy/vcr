"""Pin the Natural Earth files by checksum, laid out the way CARTOPY_DATA_DIR expects them."""
import hashlib
import io
import urllib.request
import zipfile
from pathlib import Path

HOST = "https://naturalearth.s3.amazonaws.com/110m_physical"
PINS = {
    "ne_110m_land": "1926c621afd6ac67c3f36639bb1236134a48d82226dc675d3e3df53d02d2a3de",
    "ne_110m_coastline": "664449b39070027e882abb295974d182afec18ca21107273d17e9e8bf6f64817",
}
OUT = Path("output/data/cartopy/shapefiles/natural_earth/physical")

for name, pin in PINS.items():
    if (OUT / f"{name}.done").exists():
        continue
    with urllib.request.urlopen(f"{HOST}/{name}.zip") as response:
        data = response.read()
    found = hashlib.sha256(data).hexdigest()
    if found != pin:
        raise SystemExit(f"{name}.zip: checksum {found}, expected {pin}")
    OUT.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for ext in ("shp", "shx", "dbf", "prj", "cpg"):
            (OUT / f"{name}.{ext}").write_bytes(archive.read(f"{name}.{ext}"))
    (OUT / f"{name}.done").touch()
