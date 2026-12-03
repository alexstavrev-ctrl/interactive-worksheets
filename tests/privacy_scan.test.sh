#!/usr/bin/env bash
set -euo pipefail

SCAN="${1:-tools/privacy_scan.sh}"
case "$SCAN" in
  /*) ;;
  *) SCAN="$PWD/$SCAN" ;;
esac
if [ ! -f "$SCAN" ]; then
  printf 'FAIL setup: scan script is not at %s\n' "$SCAN"
  exit 1
fi

TEST_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/privacy-tests.XXXXXX")"
trap 'rm -rf "$TEST_ROOT"' EXIT
trap 'exit 1' HUP INT TERM
mkdir "$TEST_ROOT/tmp"
export TMPDIR="$TEST_ROOT/tmp"
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR
export GIT_CEILING_DIRECTORIES="$TEST_ROOT"

passed=0
failed=0
NAMES="$TEST_ROOT/names.txt"
printf '%s\n' Quillon > "$NAMES"
OK_NAMES='ok: none of the 1 names on the private list is in any file'
OK_END="ok: no file points at a student's education plan"
FAIL_NAME='FAIL: a name from the private list is in the file(s) above'
FAIL_TEXT="FAIL: the line(s) above point at a student's education plan or quote it. A public file says what a sheet practises, never whose plan asks for it."
TEXT_WORD="obje""ctive"

new_repo() {
  REPO="$TEST_ROOT/$1"
  mkdir "$REPO"
  git init -q --template= "$REPO"
}

run_scan() {
  if (cd "$REPO"; IW_NAMES_FILE="$NAMES" "$BASH" "$SCAN") \
      > "$TEST_ROOT/stdout" 2> "$TEST_ROOT/stderr"; then
    scan_status=0
  else
    scan_status=$?
  fi
}

expect() {
  case_name=$1
  expected_status=$2
  stderr_rule=$3
  shift 3
  printf '%s\n' "$@" > "$TEST_ROOT/expected"
  reason=''
  if [ "$scan_status" -ne "$expected_status" ]; then
    reason="exit $scan_status, expected $expected_status; "
  fi
  if ! cmp -s "$TEST_ROOT/expected" "$TEST_ROOT/stdout"; then
    reason="${reason}stdout did not match the exact expected lines; "
  fi
  case "$stderr_rule" in
    empty)
      if [ -s "$TEST_ROOT/stderr" ]; then reason="${reason}unexpected stderr; "; fi ;;
    present)
      if [ ! -s "$TEST_ROOT/stderr" ]; then reason="${reason}missing error on stderr; "; fi ;;
  esac
  if [ "$case_name" = batch-name ] && \
      grep -F -e Quillon -- "$TEST_ROOT/stdout" "$TEST_ROOT/stderr" > /dev/null; then
    reason="${reason}the private name appeared in output; "
  fi
  if [ -z "$reason" ]; then
    printf 'ok %s\n' "$case_name"
    passed=$((passed + 1))
  else
    printf 'FAIL %s: %s\n' "$case_name" "$reason"
    diff -u "$TEST_ROOT/expected" "$TEST_ROOT/stdout" || :
    if [ "$stderr_rule" = empty ] && [ -s "$TEST_ROOT/stderr" ]; then
      cat "$TEST_ROOT/stderr"
    fi
    failed=$((failed + 1))
  fi
}

# Long relative paths exceed both systems' usual argument limits with few files.
# Three 170-byte directory components keep the complete path below Mac limits.
new_repo bulk
padding="$(awk 'BEGIN { for (i = 0; i < 170; i++) printf "x" }')"
bulk_dir="files/$padding/$padding/$padding"
mkdir -p "$REPO/$bulk_dir"
awk -v dir="$bulk_dir" -v pad="$padding" \
  'BEGIN { for (i = 1; i <= 3200; i++) printf "%s/%04d-%s.txt\n", dir, i, pad }' \
  | tr '\n' '\0' > "$TEST_ROOT/create-list"
(cd "$REPO"; xargs -0 touch -- < "$TEST_ROOT/create-list")
printf '%s\n' 'A public activity.' > "$REPO/leak.txt"
(cd "$REPO"; git ls-files -z --cached --others --exclude-standard) > "$TEST_ROOT/bulk-list"
batches="$(xargs -0 sh -c 'echo x' sh < "$TEST_ROOT/bulk-list" | wc -l | tr -d '[:space:]')"
if [ "$batches" -ge 2 ]; then
  printf 'ok batching (%s xargs runs over 3201 files)\n' "$batches"
  passed=$((passed + 1))
else
  printf 'FAIL batching: expected at least 2 xargs runs, got %s\n' "$batches"
  exit 1
fi

run_scan
expect clean 0 empty "$OK_NAMES" "$OK_END"

printf '%s\n' Quillon > "$REPO/leak.txt"
run_scan
expect batch-name 1 empty leak.txt "$FAIL_NAME"

printf '%s\n' "$TEXT_WORD" > "$REPO/leak.txt"
run_scan
expect batch-plan 1 empty "$OK_NAMES" "leak.txt:1:$TEXT_WORD" "$FAIL_TEXT"

new_repo clips
mkdir -p "$REPO/voice/clips"
printf '%s\n' Quillon > "$REPO/voice/clips/sample.txt"
run_scan
expect clips-ignored 0 empty "$OK_NAMES" "$OK_END"

new_repo binary
printf '\000Quillon\n%s\n' "$TEXT_WORD" > "$REPO/sample.bin"
run_scan
expect binary-ignored 0 empty "$OK_NAMES" "$OK_END"

REPO="$TEST_ROOT/outside"
mkdir "$REPO"
run_scan
expect not-a-repo 1 present "FAIL: could not list the repository's files"

new_repo missing
printf '%s\n' 'Public material.' > "$REPO/vanished.txt"
(cd "$REPO"; git add -- vanished.txt)
rm "$REPO/vanished.txt"
run_scan
expect missing-file 1 present 'FAIL: the name scan could not read every file'

new_repo path
mkdir "$REPO/content"
printf '%s\n' 'Public material.' > "$REPO/content/Quillon-notes.json"
run_scan
expect name-in-path 1 empty content/Quillon-notes.json "$FAIL_NAME"

new_repo formatting
printf '\r\n  Zorbett Ames  \r\n \r\n\n' > "$NAMES"
printf '%s\n' 'zorbett ames' > "$REPO/text.txt"
run_scan
expect list-format 1 empty text.txt "$FAIL_NAME"

NAMES="$TEST_ROOT/absent-names.txt"
run_scan
expect no-list 1 empty "FAIL: the private name list is not at $NAMES (one name per line; it must never be in this repository)"
NAMES="$TEST_ROOT/names.txt"
printf '%s\n' Quillon > "$NAMES"

# Small fixtures exercise empty input, one-file output, and the retained rules.
new_repo empty
run_scan
expect empty-repo 0 empty "$OK_NAMES" "$OK_END"

new_repo single
printf '%s\n' "$TEXT_WORD" > "$REPO/text.txt"
run_scan
expect single-file-text 1 empty "$OK_NAMES" "text.txt:1:$TEXT_WORD" "$FAIL_TEXT"

new_repo clips-text
mkdir -p "$REPO/voice/clips"
printf '%s\n' "$TEXT_WORD" > "$REPO/voice/clips/sample.txt"
run_scan
expect clips-text-ignored 0 empty "$OK_NAMES" "$OK_END"

new_repo clips-path
mkdir -p "$REPO/voice/clips"
printf '%s\n' 'Public material.' > "$REPO/voice/clips/Quillon.wav"
run_scan
expect clips-path-ignored 0 empty "$OK_NAMES" "$OK_END"

new_repo boundaries
printf '%s\n' 'preQuillonpost' "pre${TEXT_WORD}post" > "$REPO/preQuillonpost.txt"
run_scan
expect whole-word-boundaries 0 empty "$OK_NAMES" "$OK_END"

new_repo missing-text
printf '%s\n' 'Public material.' > "$REPO/vanished.txt"
(cd "$REPO"; git add -- vanished.txt)
rm "$REPO/vanished.txt"
: > "$NAMES"
run_scan
expect missing-file-text 1 present \
  'ok: none of the 0 names on the private list is in any file' \
  'FAIL: the plan-word scan could not read every file'
printf '%s\n' Quillon > "$NAMES"

new_repo tracked-score
printf '%s\n' '{}' > "$REPO/scores.json"
(cd "$REPO"; git add -- scores.json)
run_scan
expect tracked-score 1 empty "$OK_NAMES" scores.json 'FAIL: a score or progress file is in the repository'

new_repo untracked-score
printf '%s\n' '{}' > "$REPO/scores.json"
run_scan
expect untracked-score 0 empty "$OK_NAMES" "$OK_END"

if [ "$failed" -gt 0 ]; then
  printf 'privacy scan tests: %s failed\n' "$failed"
fi
printf 'privacy scan tests: %s passed\n' "$passed"
[ "$failed" -eq 0 ]
