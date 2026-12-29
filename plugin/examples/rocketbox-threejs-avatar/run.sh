#!/usr/bin/env bash
# rocketbox-threejs: two avatars play a shared clip sought by frame, judged by an own GLB reader, then a diff with expected/.
set -euo pipefail
cd "$(dirname "$0")"
RELEASE="https://github.com/ch-bas/rocketbox-threejs/releases/download/v0.2.1"
ASSETS="output/assets"

# The avatars are not in the npm package and not in this repository: pinned release zips, checked before use.
fetch() { # <zip> <file>...
  local zip="$1"; shift
  local missing=0
  for file in "$@"; do [[ -f "$ASSETS/$file" ]] || missing=1; done
  [[ $missing == 0 ]] && return
  curl -fsSL -o "$ASSETS/$zip" "$RELEASE/$zip"
  (cd "$ASSETS" && grep "  $zip\$" ../../assets.sha256 | shasum -a 256 -c - >/dev/null) || { echo "sha256 mismatch: $zip" >&2; exit 1; }
  unzip -qo "$ASSETS/$zip" "$@" -d "$ASSETS"
  rm -- "${ASSETS:?}/${zip:?}"
}
mkdir -p "$ASSETS" expected
fetch rocketbox-threejs-mid.zip Female_Adult_01.mid.glb Female_Child_01.mid.glb index.json LICENSE-ROCKETBOX.md
fetch rocketbox-threejs-low.zip Female_Adult_01.low.glb
fetch rocketbox-threejs-animations.zip rocketbox-anims-female.glb rocketbox-anims-male.glb

# Chromium reads proxy variables. A dead address means a stray request fails here instead of leaving through a proxy.
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
rm -rf output/frames output/result.json output/measured.json output/contact.png
node_modules/.bin/tsx check.ts > output/check.log 2>&1 || { tail -40 output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "rocketbox-threejs-avatar: recorded expectations"; exit 0; fi
grep '": false' output/result.json | grep viseme_moves_only_the_face && echo "KNOWN FAIL: the viseme also moves and re-shades the top of the neck (README)"
diff -u expected/result.json output/result.json
echo "rocketbox-threejs-avatar: OK"
