#!/usr/bin/env bash
# Turns a drawn still and its depth map into a looping parallax shot with DepthFlow on software OpenGL and checks it. --record rewrites expected/.
set -euo pipefail
cd "$(dirname "$0")"
NAME=depthflow-parallax-still
root="$PWD/output"
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "$NAME: this fixture pins Linux x86_64 packages" >&2; exit 1; }
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "$NAME: ffmpeg and ffprobe are required" >&2; exit 1; }
rm -rf output/home output/tmp output/input output/clips
mkdir -p output/{downloads,home,tmp,input,clips} expected
export PYTHONDONTWRITEBYTECODE=1 PYTHONNOUSERSITE=1

fetch() { # url sha256
  local file="$root/downloads/${1##*/}"
  [[ -f "$file" ]] || curl -fsSL --retry 3 -o "$file" "$1"
  echo "$2  $file" | sha256sum -c --quiet
}
if [[ $(ldconfig -p | grep -cE 'libEGL\.so\.1 |libGLESv2\.so\.2 ') -lt 2 ]]; then
  pool=http://archive.ubuntu.com/ubuntu/pool/main
  fetch "$pool/libg/libglvnd/libegl1_1.7.0-1build1_amd64.deb" e549f7776216f7bd3b1c216729fb40a97a562e2eb7c563cde632b4931f9a4e57
  fetch "$pool/libg/libglvnd/libgles2_1.7.0-1build1_amd64.deb" 9dec2d79a2eebb80522f7cce77995f7a8ded22f0e3916f13353d066c62f97fac
  fetch "$pool/m/mesa/libegl-mesa0_25.2.8-0ubuntu0.24.04.5_amd64.deb" c04cdb8c4d29667ab9d2c3abac6bb38dc066f5cdb874d867f85f5e238d546f82
  for deb in "$root"/downloads/*.deb; do dpkg-deb -x "$deb" "$root/egl"; done
  export LD_LIBRARY_PATH="$root/egl/usr/lib/x86_64-linux-gnu"
  export __EGL_VENDOR_LIBRARY_DIRS="$root/egl/usr/share/glvnd/egl_vendor.d"
fi
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))' || { echo "$NAME: Python 3.12 or later is needed" >&2; exit 1; }
  rm -rf output/venv
  python3 -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check --no-cache-dir -r requirements.txt
  # DepthFlow declares torch, torchvision and transformers; the supplied-depth route never imports them.
  output/venv/bin/pip install -q --disable-pip-version-check --no-cache-dir --no-deps depthflow==1.0.1
  cp requirements.txt output/venv/
fi

# From here on: no network, no home folder, software OpenGL without a display.
export HOME="$root/home" TMPDIR="$root/tmp" XDG_CACHE_HOME="$root/home/.cache" XDG_CONFIG_HOME="$root/home/.config" XDG_DATA_HOME="$root/home/.local/share" XDG_STATE_HOME="$root/home/.local/state"
for name in http_proxy https_proxy all_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY; do export "$name=http://127.0.0.1:9"; done
unset no_proxy NO_PROXY
export HF_HUB_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1
export LIBGL_ALWAYS_SOFTWARE=1 EGL_PLATFORM=surfaceless GLCONTEXT_LINUX_LIBEGL=libEGL.so.1 GLCONTEXT_LINUX_LIBGL=libGL.so.1
output/venv/bin/python make.py output/input
output/venv/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "$NAME: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
sed -nE 's/^ +"(.*)": false,?$/KNOWN FAIL: \1/p' <(sed -n '/"checks"/,/}/p' output/result.json)
echo "$NAME: OK"
