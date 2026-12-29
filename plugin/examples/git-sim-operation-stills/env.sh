# Sourced by run.sh. Everything git-sim and git may read or write stays in output/, and nothing can open or reach out.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT="$HERE/output"
mkdir -p "$OUT/home" "$OUT/tmp" "$OUT/bin" "$OUT/work"
printf '[user]\n\tname = Ada Example\n\temail = ada@example.com\n[init]\n\tdefaultBranch = main\n[advice]\n\tdetachedHead = false\n[gc]\n\tauto = 0\n' >"$OUT/home/gitconfig"
export HOME="$OUT/home" XDG_CONFIG_HOME="$OUT/home/.config" XDG_CACHE_HOME="$OUT/home/.cache" TMPDIR="$OUT/tmp"
export GIT_CONFIG_GLOBAL="$OUT/home/gitconfig" GIT_CONFIG_NOSYSTEM=1 GIT_CEILING_DIRECTORIES="$OUT/work" GIT_TERMINAL_PROMPT=0
export GIT_AUTHOR_DATE="2026-01-05T09:00:00Z" GIT_COMMITTER_DATE="2026-01-05T09:00:00Z" TZ=UTC LC_ALL=C.UTF-8
export HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9 NO_PROXY=
export http_proxy=$HTTP_PROXY https_proxy=$HTTPS_PROXY all_proxy=$ALL_PROXY no_proxy=
export PYTHONDONTWRITEBYTECODE=1
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE BROWSER
# Any attempt to open a viewer lands here and is recorded instead.
export OPENED_LOG="$OUT/opened.txt"
cat >"$OUT/bin/xdg-open" <<'SH'
#!/bin/sh
printf '%s\n' "$1" | cut -c1-60 >>"$OPENED_LOG"
SH
chmod +x "$OUT/bin/xdg-open"
export PATH="$OUT/bin:$PATH"
