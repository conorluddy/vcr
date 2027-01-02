#!/usr/bin/env bash
# Runs a command in one example with no way to reach the network, the repository's write access or the user's files.
# For third-party code nobody has vetted (routines/EVIDENCE.md). Linux only; refuses to run if it cannot isolate.
#   scripts/sandbox-run.sh examples/<dir> ./run.sh [--record]
# Inside: no network but loopback; everything read-only except the example's output/ and expected/ and a blank /tmp;
# an empty home folder; a bare environment. Download and install first, with the example's setup.sh.
set -euo pipefail

die() { echo "sandbox-run: $*" >&2; exit 2; }
[[ $# -ge 2 ]] || die "usage: scripts/sandbox-run.sh examples/<dir> <command> [args…]"
[[ "$(uname -s)" == Linux ]] || die "Linux only"

if [[ "${1:-}" != --inside ]]; then
  repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
  example="$(cd "$1" 2>/dev/null && pwd -P)" || die "no such directory: $1"
  shift
  [[ "$example" == "$repo"/examples/* ]] || die "$example is not under $repo/examples"
  for hidden in /tmp /root /run "$HOME"; do [[ "$repo/" != "$hidden"/* ]] || die "the repository is under $hidden, which the sandbox hides; clone it elsewhere"; done
  for writable in output expected; do
    [[ ! -L "$example/$writable" ]] || die "$writable is a symlink"
    mkdir -p "$example/$writable"
  done
  user=(); [[ "$(id -u)" == 0 ]] || user=(--user --map-root-user)
  unshare "${user[@]}" --mount --net --pid --ipc --uts --fork true 2>/dev/null || die "this machine cannot create the namespaces; treat the tool as blocked"
  exec unshare "${user[@]}" --mount --net --pid --ipc --uts --fork --kill-child -- "$BASH" "${BASH_SOURCE[0]}" --inside "$example" "$HOME" "${PLAYWRIGHT_BROWSERS_PATH:-}" "$@"
fi

shift; example="$1" home="$2" browsers="$3"; shift 3
mount --make-rprivate /
# Loopback, for examples that serve a page to a local browser. Not every image has `ip`.
ip link set lo up 2>/dev/null || python3 -c '
import fcntl, socket, struct
handle = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
fcntl.ioctl(handle, 0x8914, struct.pack("16sH14x", b"lo", 0x41))  # SIOCSIFFLAGS, IFF_UP | IFF_RUNNING
' || die "cannot bring up loopback; install iproute2 or python3"

# Keep handles on what must stay reachable, before hiding the directories they may sit in.
stage=/mnt
mount -t tmpfs -o mode=755 tmpfs "$stage"
mkdir "$stage"/{output,expected,browsers,dev}
mount --bind "$example/output" "$stage/output"
mount --bind "$example/expected" "$stage/expected"
[[ -z "$browsers" ]] || mount --bind "$browsers" "$stage/browsers"
for device in null zero full random urandom; do touch "$stage/dev/$device"; mount --bind "/dev/$device" "$stage/dev/$device"; done

# Everything that exists becomes read-only. A mount that refuses would leave a hole, so it stops the run.
while read -r _ _ _ _ target _; do
  target="$(printf '%b' "$target")"
  case "$target" in "$stage"|"$stage"/*|/proc|/proc/*) continue ;; esac
  mount -o remount,bind,ro "$target" 2>/dev/null || mount -t tmpfs -o ro tmpfs "$target" 2>/dev/null || die "cannot make $target read-only"
done < /proc/self/mountinfo

# Blank out places that hold credentials, sockets, disks or other people's files.
for hidden in /tmp /var/tmp /run /root "$home"; do [[ ! -d "$hidden" ]] || mount -t tmpfs -o mode=1777 tmpfs "$hidden"; done
mount -t tmpfs -o mode=755 tmpfs /dev
mkdir /dev/shm; mount -t tmpfs -o mode=1777 tmpfs /dev/shm
for device in null zero full random urandom; do touch "/dev/$device"; mount --bind "$stage/dev/$device" "/dev/$device"; done
ln -s /proc/self/fd /dev/fd; ln -s /proc/self/fd/0 /dev/stdin; ln -s /proc/self/fd/1 /dev/stdout; ln -s /proc/self/fd/2 /dev/stderr
mount -t proc -o nosuid,nodev,noexec proc /proc
# The kernel settings in /proc belong to root, and the command below still has root's user id on disk.
for settings in sys sysrq-trigger irq bus fs acpi; do
  [[ ! -e "/proc/$settings" ]] || { mount --bind "/proc/$settings" "/proc/$settings"; mount -o remount,bind,ro "/proc/$settings"; }
done
mount --bind "$stage/output" "$example/output"
mount --bind "$stage/expected" "$example/expected"
if [[ -n "$browsers" ]]; then mkdir -p "$browsers"; mount --bind "$stage/browsers" "$browsers"; mount -o remount,bind,ro "$browsers"; fi
umount -R "$stage" 2>/dev/null || umount -Rl "$stage"

mkdir -p /tmp/home
cd "$example"
environment=(PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin HOME=/tmp/home TMPDIR=/tmp LANG=C.UTF-8 VCR_SANDBOX=1)
node="$(command -v node || true)"; [[ -z "$node" ]] || environment[0]="PATH=$(dirname "$node"):${environment[0]#PATH=}"
[[ -z "$browsers" ]] || environment+=("PLAYWRIGHT_BROWSERS_PATH=$browsers")
# A new user namespace that owns none of these mounts: root inside it cannot undo them.
exec env -i "${environment[@]}" setpriv --no-new-privs unshare --user --map-root-user -- "$@"
