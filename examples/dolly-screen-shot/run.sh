#!/usr/bin/env bash
# Films a drawn screenshot and recording with Dolly on software OpenGL and checks the result. --record rewrites expected/.
set -euo pipefail
cd "$(dirname "$0")"
root="$PWD/output"
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "this fixture pins the Linux x86_64 archive" >&2; exit 1; }
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "ffmpeg and ffprobe are needed" >&2; exit 1; }
mkdir -p "$root/downloads" "$root/home" "$root/tmp"
rm -rf "$root/project"
export PYTHONDONTWRITEBYTECODE=1

fetch() { # url sha256
  local file="$root/downloads/${1##*/}"
  [[ -f "$file" ]] || curl -fsSL -o "$file" "$1"
  echo "$2  $file" | sha256sum -c --quiet
}

tag=v0.3.1
fetch "https://github.com/0xBreadguy/dolly/releases/download/$tag/dolly-$tag-linux-x86_64.tar.gz" ec7da8d74e3352faf90c73751075d7f0653d4649981ae3138a4c122e7e5682de
[[ -d "$root/dolly-$tag-linux-x86_64" ]] || tar -xzf "$root/downloads/dolly-$tag-linux-x86_64.tar.gz" -C "$root"

if [[ $(ldconfig -p | grep -cE 'libEGL\.so\.1 |libGLESv2\.so\.2 ') -lt 2 ]]; then
  pool=http://archive.ubuntu.com/ubuntu/pool/main
  fetch "$pool/libg/libglvnd/libegl1_1.7.0-1build1_amd64.deb" e549f7776216f7bd3b1c216729fb40a97a562e2eb7c563cde632b4931f9a4e57
  fetch "$pool/libg/libglvnd/libgles2_1.7.0-1build1_amd64.deb" 9dec2d79a2eebb80522f7cce77995f7a8ded22f0e3916f13353d066c62f97fac
  fetch "$pool/m/mesa/libegl-mesa0_25.2.8-0ubuntu0.24.04.5_amd64.deb" c04cdb8c4d29667ab9d2c3abac6bb38dc066f5cdb874d867f85f5e238d546f82
  for deb in "$root"/downloads/*.deb; do dpkg-deb -x "$deb" "$root/egl"; done
  export LD_LIBRARY_PATH="$root/egl/usr/lib/x86_64-linux-gnu"
  export __EGL_VENDOR_LIBRARY_DIRS="$root/egl/usr/share/glvnd/egl_vendor.d"
fi

if ! cmp -s requirements.txt "$root/venv/requirements.txt"; then
  python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))' || { echo "Python 3.12 or later is needed" >&2; exit 1; }
  rm -rf "$root/venv"
  python3 -m venv "$root/venv"
  "$root/venv/bin/pip" install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt "$root/venv/"
fi

# Software OpenGL without a display; Mesa's shader cache and any home-folder writes stay in output/.
export LIBGL_ALWAYS_SOFTWARE=1 EGL_PLATFORM=surfaceless
export HOME="$root/home" XDG_CACHE_HOME="$root/home/.cache" TMPDIR="$root/tmp"
exec "$root/venv/bin/python" check.py "$root/dolly-$tag-linux-x86_64/bin/dolly" "$@"
