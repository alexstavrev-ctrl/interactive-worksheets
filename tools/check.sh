#!/usr/bin/env bash
# Run before EVERY publish. It stops at the first thing that is wrong, and nothing should go live until it ends
# with "ALL CHECKS PASSED".
#
#   tools/check.sh             the checks, with the short robot run (one pass per sheet)
#   FULL=1 tools/check.sh      the same, with the full robot run (every sheet, click and hover, every plan)
#
# It needs, next to this folder: ../classroom-assets (the shared art library) and the Fun Friday game
# (../fun-friday-game or ../alexstavrev-ctrl/fun-friday-game).
# Student names are checked from a private list that is NOT in this repository: one name per line in the file
# named by $IW_NAMES_FILE (default /mnt/project-files/interactive-worksheets/private/student-names.txt).
set -euo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n== %s\n' "$1"; }

step "JavaScript has no syntax errors"
for f in js/engine/*.js js/engine/screens/*.js js/types/*.js js/parts/*.js tools/*.mjs tests/*.mjs; do node --check "$f"; done
echo "ok"

step "The Fun Friday engine is an exact copy"
FF=""
for p in "${FUN_FRIDAY:-}" ../fun-friday-game/index.html ../alexstavrev-ctrl/fun-friday-game/index.html; do
  if [ -n "$p" ] && [ -f "$p" ]; then FF="$p"; break; fi
done
if [ -z "$FF" ]; then echo "FAIL: the Fun Friday game is not checked out next to this folder (set FUN_FRIDAY=path/to/index.html)"; exit 1; fi
python3 tools/ff_engine.py check "$FF"
echo "0db5b61bcb2bdd2390da6b828f85bc7eebb632c2bf01a364810a9d7194192e0e  js/winfx-astra.js
13f2a06a5e7dc2ad3535ca4cec480a36aa81fad0b722c4d89a3257c456d2eba8  css/winfx-astra.css" | sha256sum -c -

step "Pictures and fonts come from the art library, in their current versions"
if [ ! -f ../classroom-assets/tools/assets.py ]; then echo "FAIL: ../classroom-assets is not checked out next to this folder"; exit 1; fi
if git rev-parse -q --verify origin/gh-pages >/dev/null 2>&1; then
  python3 ../classroom-assets/tools/assets.py check --site . --baseline-git origin/gh-pages
else
  python3 ../classroom-assets/tools/assets.py check --site .
fi

step "Worksheet data: every answer is the right answer, every picture is here"
node tools/check_content.mjs

step "The voice list is current"
node tools/voice_lines.mjs --check

step "No student names or student data in the public files"
NAMES_FILE="${IW_NAMES_FILE:-/mnt/project-files/interactive-worksheets/private/student-names.txt}"
if [ -f "$NAMES_FILE" ]; then
  found=0
  while IFS= read -r name || [ -n "$name" ]; do
    name="$(printf '%s' "$name" | tr -d '\r' | sed 's/^ *//; s/ *$//')"
    [ -z "$name" ] && continue
    if git ls-files -z --cached --others --exclude-standard | xargs -0 grep -I -i -l -w -F -- "$name" 2>/dev/null | grep -v '^voice/clips/' ; then
      echo "FAIL: a name from the private list is in the file(s) above"; found=1
    fi
  done < "$NAMES_FILE"
  [ "$found" = 0 ] || exit 1
  echo "ok: none of the $(grep -c . "$NAMES_FILE") names on the private list is in any file"
else
  echo "FAIL: the private name list is not at $NAMES_FILE (one name per line; it must never be in this repository)"; exit 1
fi
if git ls-files | grep -i -E '(scores|sessions|progress).*\.(csv|json|md)$' | grep -v '^js/' ; then echo "FAIL: a score or progress file is in the repository"; exit 1; fi
# Words that point at one student's education plan do not belong in a public file either. (The letters in square
# brackets keep this line from finding itself.)
if git ls-files -z --cached --others --exclude-standard | xargs -0 grep -I -i -n -w -E -- 'I[E]P|his pla[n]|pla[n] goal|pla[n].{1,3}s own|student.{1,3}s pla[n]|objectiv[e]' 2>/dev/null | grep -v '^voice/clips/' ; then
  echo "FAIL: the line(s) above point at a student's education plan or quote it. A public file says what a sheet practises, never whose plan asks for it."; exit 1
fi
echo "ok: no file points at a student's education plan"

step "The voice rule: what is said by itself, picking writing to hear it, the score record"
node tests/voice.mjs

step "Pay at Mata Mart: he touches each bill, then picks Pay"
node tests/pay.mjs

step "What's Going On Now?: nothing shows the answer before his pick; the way starts where the activity started"
node tests/schedule.mjs

step "The robot plays every sheet"
if [ "${FULL:-}" = 1 ]; then node tests/all.mjs; else node tests/all.mjs --quick; fi

printf '\nALL CHECKS PASSED\n'
