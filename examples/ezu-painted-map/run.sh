#!/usr/bin/env bash
# Paints a local vector tileset as watercolour with ezu, judges it against projected coordinates, diffs with expected/.
# Usage: ./run.sh [--record]   The first run builds ezu with cargo (about 10 minutes at two jobs); later runs reuse it.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
VERSION=0.15.0
mkdir -p output/dl expected

EZU="$PWD/output/ezu/bin/ezu"
if [ "$("$EZU" --version 2>/dev/null)" != "ezu $VERSION" ]; then
  command -v cargo >/dev/null || { echo "ezu-painted-map: cargo not on PATH" >&2; exit 1; }
  CARGO_HOME="$PWD/output/cargo-home" CARGO_TARGET_DIR="$PWD/output/cargo-target" \
    cargo install ezu-cli --version "$VERSION" --locked -j 2 --root "$PWD/output/ezu"
fi
PY="$PWD/output/venv/bin/python"
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  python3 -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi

fetch() { # sha256 file url
  echo "$1  output/dl/$2" | sha256sum --check --status 2>/dev/null && return
  curl -fsSL --retry 3 -o "output/dl/$2" "$3"
  echo "$1  output/dl/$2" | sha256sum --check --status || { echo "ezu-painted-map: checksum of $2 is wrong" >&2; exit 1; }
}
fetch 032e7765f2ce00edaeafec23ff22bc3b77e42987c257da944cc585b452c05b97 wa.tgz https://registry.npmjs.org/world-atlas/-/world-atlas-2.0.2.tgz
fetch 6dbddb17d5c33c04a58a58f9e9a448e969d2a4fce27c90d2991727944ff170dd inter.tgz https://registry.npmjs.org/@fontsource/inter/-/inter-6.0.0.tgz
fetch a583464b16f48d4355731b7fcb28662870e6f24075156971bb8511125d3afc2e ezu.crate https://static.crates.io/crates/ezu/ezu-0.15.0.crate

# From here on nothing may use the network.
export HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
export http_proxy=$HTTP_PROXY https_proxy=$HTTP_PROXY all_proxy=$HTTP_PROXY
unset NO_PROXY no_proxy

W=output/work
rm -rf "$W"; mkdir -p "$W"
tar xzOf output/dl/wa.tgz package/land-50m.json > "$W/land.json"
tar xzOf output/dl/inter.tgz package/files/inter-latin-500-normal.woff2 > "$W/inter.woff2"
tar xzOf output/dl/ezu.crate ezu-0.15.0/examples/styles/brushes/watercolor_glazing.myb > "$W/watercolor_glazing.myb"
tar xzOf output/dl/ezu.crate ezu-0.15.0/examples/styles/watercolor.json > "$W/shipped.json"
"$PY" -c "from fontTools.ttLib import TTFont; f = TTFont('$W/inter.woff2'); f.flavor = None; f.save('$W/inter.ttf')"
"$PY" build_tiles.py "$W/land.json" "$W/tiles.pmtiles" 256
"$PY" build_tiles.py "$W/land.json" "$W/tiles-0.pmtiles" 0 >/dev/null
"$PY" build_tiles.py "$W/land.json" "$W/tiles-80.pmtiles" 80 >/dev/null
cp style.json "$W/style.json"
sed 's/"layer": "water"/"layer": "watr"/' style.json > "$W/style-misspelt.json"
sed 's/"seed": 7/"seed": 8/' style.json > "$W/style-seed.json"

PLATE="frame --center=-7.6,53.4 --scale 1750000 --dpi 96 --size-px 1920x1080 --png-compression fast"
MOSAIC="bbox --bbox=-10.7,51.3,-5.3,55.5 --zoom 7 --tile-size 512 --png-compression fast"
NETNS=""; unshare -rn true 2>/dev/null && NETNS="unshare -rn"
S="--style $W/style.json"
{ # one job per line: output name, then the command
  echo "plate $EZU $PLATE $S"
  echo "mosaic $EZU $MOSAIC $S"
  for mark in towns:town route:route labels:label; do
    echo "plate-no-${mark%:*} $EZU $PLATE $S --param ${mark#*:}-opacity=0"
    echo "mosaic-no-${mark%:*} $EZU $MOSAIC $S --param ${mark#*:}-opacity=0"
  done
  echo "plate-again $NETNS $EZU $PLATE $S"
  echo "mosaic-again $EZU $MOSAIC $S"
  echo "plate-one-thread env RAYON_NUM_THREADS=1 $EZU $PLATE $S --concurrency 1"
  echo "mosaic-one-thread env RAYON_NUM_THREADS=1 $EZU $MOSAIC $S --concurrency 1"
  echo "mosaic-no-buffer $EZU $MOSAIC $S --pmtiles $W/tiles-0.pmtiles"
  echo "mosaic-buffer-80 $EZU $MOSAIC $S --pmtiles $W/tiles-80.pmtiles"
  echo "misspelt-layer $EZU $PLATE --style $W/style-misspelt.json"
  echo "tile $EZU tile --tile 7/60/41 $S"
  echo "tile-again $EZU tile --tile 7/60/41 $S"
  echo "tile-other-seed $EZU tile --tile 7/60/41 --style $W/style-seed.json"
} > "$W/jobs.txt"
# Two at a time: ezu uses every core for part of a render only.
xargs -P 2 -L 1 bash -c 'name=$1; shift; "$@" --out '"$W"'/$name.png 2> '"$W"'/$name.log' _ < "$W/jobs.txt"

"$PY" traps.py "$EZU" "$W" "$W/traps.json" & traps=$!
"$PY" judge.py "$W" "$W/judged.json" > "$W/judge.log"
wait "$traps"
same() { cmp -s "$W/$1.png" "$W/$2.png" && echo true || echo false; }
"$PY" - "$W" "$("$EZU" --version)" "$(same plate plate-again)" "$(same mosaic mosaic-again)" \
  "$(same plate plate-one-thread)" "$(same mosaic mosaic-one-thread)" "$(same tile tile-again)" "$(same tile tile-other-seed)" > "$W/result.json" <<'PYTHON'
import json, sys
work, version, *same = sys.argv[1:]
again, mosaic_again, one, mosaic_one, seed_kept, seed = (s == "true" for s in same)
judged, traps = json.load(open(f"{work}/judged.json")), json.load(open(f"{work}/traps.json"))
blocked = traps["shipped_style_hosted_basemap_blocked"]
judged["checks"] |= {
    "plate_repeat": again, "mosaic_repeat": mosaic_again, "plate_one_thread": one, "mosaic_one_thread": mosaic_one,
    "seed_changes_picture": seed_kept and not seed, "hosted_style_blocked": blocked["refused"] and not blocked["wrote_file"],
}
print(json.dumps({"version": version, **judged, "traps": traps}, indent=1, sort_keys=True))
PYTHON

[ "${1:-}" = "--record" ] && cp "$W/result.json" expected/result.json && echo "ezu-painted-map: recorded"
diff -u expected/result.json "$W/result.json" || { echo "ezu-painted-map: FAIL, differs from expected/result.json" >&2; exit 1; }
"$PY" - "$W/result.json" <<'PYTHON'
import json, sys
r = json.load(open(sys.argv[1]))
failed = [k for group in ("checks", "wrong_inputs") for k, v in r[group].items() if not v]
for name in failed:
    print("ezu-painted-map: KNOWN FAIL", name)
print(f"ezu-painted-map: OK ({r['version']}, plate {r['plate'][0]}x{r['plate'][1]}, mosaic {r['mosaic'][0]}x{r['mosaic'][1]}, "
      f"{sum(r['checks'].values())}/{len(r['checks'])} checks, {sum(r['wrong_inputs'].values())}/{len(r['wrong_inputs'])} wrong inputs caught)")
PYTHON
