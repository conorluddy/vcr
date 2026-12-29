#!/usr/bin/env bash
# Build a throwaway repository: fixed author, dates and messages, so commit ids are the same on every machine.
# Usage: fixture.sh <dir> [plain|conflict|applied|long|behind|subject|twin]
set -euo pipefail
repo="$1"; variant="${2:-plain}"
rm -rf "$repo"; mkdir -p "$(dirname "$repo")"; git init -q "$repo"; cd "$repo"
minute=0
commit() { # file, content, subject
  minute=$((minute + 1))
  local when; when="2026-01-05T09:$(printf %02d "$minute"):00Z"
  printf '%s\n' "$2" >"$1"; git add "$1"
  GIT_AUTHOR_DATE="$when" GIT_COMMITTER_DATE="$when" git commit -q -m "$3"
}
commit script.md "opening line" "Write the script"
commit music.txt "slow piano" "Add the music bed"
git switch -q -c titles
case "$variant" in
  subject) commit lower-third.txt "name, role" "Draw the lower third for every speaker, with name, role and company set" ;;
  *) commit lower-third.txt "name, role" "Draw lower third" ;;
esac
commit lower-third.css "ease out" "Animate lower third"
if [[ "$variant" == conflict ]]; then commit script.md "a colder opening" "Rewrite the opening"; fi
if [[ "$variant" == long ]]; then for n in 3 4 5 6 7; do commit "title-$n.txt" "$n" "Set title $n"; done; fi
if [[ "$variant" == twin ]]; then git branch review; fi # a second branch on the same commit as titles
git switch -q main
case "$variant" in
  behind) ;; # main stays an ancestor of titles, so a merge fast-forwards
  conflict) commit script.md "a warmer opening" "Warm up the opening" ;;
  applied) commit lower-third.txt "name, role" "Take lower third early" ;;
  *) commit grade.txt "night" "Grade night scene" ;;
esac
