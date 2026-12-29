"""A stand-in for another install's PROJ data: Rasterio's own database with UTM 29N moved 1 km east."""

import importlib.util
import shutil
import sqlite3
import sys
from pathlib import Path

folder = Path(sys.argv[1])
folder.mkdir(parents=True, exist_ok=True)
shutil.copy(Path(importlib.util.find_spec("rasterio").origin).parent / "proj_data" / "proj.db", folder / "proj.db")
with sqlite3.connect(folder / "proj.db") as db:
    db.execute("PRAGMA foreign_keys = OFF")
    for (name,) in db.execute("SELECT name FROM sqlite_master WHERE type = 'trigger'").fetchall():
        db.execute(f'DROP TRIGGER "{name}"')
    changed = 0  # EPSG 16029 is UTM 29N; parameter 8806 is the false easting
    for n in range(1, 8):
        changed += db.execute(f"UPDATE conversion_table SET param{n}_value = 501000 WHERE auth_name = 'EPSG' AND code = 16029 AND param{n}_code = 8806").rowcount
if changed != 1:
    sys.exit(f"decoy: changed {changed} rows")
