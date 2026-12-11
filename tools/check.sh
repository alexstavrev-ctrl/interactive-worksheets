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

step "Morning Routine: every content rule finds its break (no sign-in, Do it together on every page, marks with no right answer, no name in the content, no ties)"
node tests/content_rules.mjs

# ---- calc-story: times and divide (designs 02 and 03 of 12/11/2026) ----
step "Calculator sheets: every content rule finds its break (+ as before, × and ÷: the answer, the things, the story, the named mistakes, the sheet)"
node tests/calc_rules.mjs
step "Calculator sheets, times and divide: the cards, the box, the display, wrong keys, the voice, the record, the fit at 1366x1024 and 1366x940; M0146-B looks as before"
node tests/calc-story.mjs
# ---- end calc-story ----

step "The voice list is current"
node tools/voice_lines.mjs --check

step "The privacy scan catches a name or a plan word in any file and stops on an error"
bash tests/privacy_scan.test.sh

step "No student names or student data in the public files"
bash tools/privacy_scan.sh

step "The voice rule: what is said by itself, picking writing to hear it, the score record"
node tests/voice.mjs

step "Pay at Mata Mart: he touches each bill, then picks Pay"
node tests/pay.mjs

step "Total the Bills, Part A: he types the total on a number pad and picks OK"
node tests/total-type.mjs

step "Where and When?: after the right line he finishes the answer sentence from four choices"
node tests/finish-sentence.mjs

step "Word bank sheets (N2Y packets): the converter, tap the sentence to open the bank (read once), right is instant, a wrong pick grays the page 1.1 s, the first-letter cue, bank words never said, 8 of 9, the fit"
node tests/word-bank.mjs

step "Fill In the Grid: a stop between the 5s and the 10s, a score for each part"
node tests/grid-stop.mjs

step "Do it together: the cue is said right after the directions, and the example starts at once"
node tests/together.mjs

step "Do it together: a pointer shows the way and the right pick blinks; Home and Teacher in the top bar"
node tests/pointer.mjs

step "What's Going On Now?: nothing shows the answer before his pick; the way starts where the activity started"
node tests/schedule.mjs

step "Morning Routine: every screen of both forms fits on each of their days, Do it together opens every page, a tied place is never asked, one tile"
node tests/morning.mjs

step "Morning Routine, the class sheet: the class list only from after the #, names refused and never cut, marks not scored, the count, Fix a mark"
node tests/roster.mjs

step "Morning Routine, the class sheet's marks: Fix a mark at any moment keeps help and misses, a new class list or student never takes old marks"
node --experimental-vm-modules --no-warnings tests/roll-logic.mjs

# ======== say-sentence (What Do You Say at Mata Mart?) ========
step "What Do You Say at Mata Mart?: the fit on the iPad Pro, the voice, the order slip's two fields with one score, the record, the cards' places"
node tests/say-sentence.mjs
# ======== end say-sentence ========

step "The robot plays every sheet"
if [ "${FULL:-}" = 1 ]; then node tests/all.mjs; else node tests/all.mjs --quick; fi

printf '\nALL CHECKS PASSED\n'
