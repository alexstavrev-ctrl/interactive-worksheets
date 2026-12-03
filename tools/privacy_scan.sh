#!/usr/bin/env bash
set -euo pipefail

# Run from the repository root, just like the containing publish check.
grep_no_match_ok() {
  local status
  if grep "$@"; then
    return 0
  else
    status=$?
    [ "$status" -eq 1 ] && return 0
    return "$status"
  fi
}

scan_error() {
  echo "FAIL: the $1 scan could not read every file"
  exit 1
}

NAMES_FILE="${IW_NAMES_FILE:-/mnt/project-files/interactive-worksheets/private/student-names.txt}"
if [ -f "$NAMES_FILE" ]; then
  SCAN_TMP="$(mktemp -d "${TMPDIR:-/tmp}/privacy-scan.XXXXXX")"
  trap 'rm -rf "$SCAN_TMP"' EXIT
  trap 'exit 1' HUP INT TERM
  if ! git ls-files -z --cached --others --exclude-standard > "$SCAN_TMP/files"; then
    echo "FAIL: could not list the repository's files"; exit 1
  fi
  # The file arguments stay NUL-delimited; this copy lets grep check the paths.
  if ! tr '\0' '\n' < "$SCAN_TMP/files" > "$SCAN_TMP/paths"; then
    scan_error name
  fi
  found=0
  while IFS= read -r name || [ -n "$name" ]; do
    name="$(printf '%s' "$name" | tr -d '\r' | sed 's/^ *//; s/ *$//')"
    [ -z "$name" ] && continue
    if ! xargs -0 sh -c '
      name=$1
      shift
      [ "$#" -gt 0 ] || exit 0
      grep -I -i -l -w -F -e "$name" -- "$@"
      status=$?
      [ "$status" -eq 1 ] && exit 0
      exit "$status"
    ' sh "$name" < "$SCAN_TMP/files" > "$SCAN_TMP/raw"; then
      scan_error name
    fi
    if ! grep_no_match_ok -I -i -w -F -e "$name" -- "$SCAN_TMP/paths" >> "$SCAN_TMP/raw"; then
      scan_error name
    fi
    if ! grep_no_match_ok -v '^voice/clips/' "$SCAN_TMP/raw" > "$SCAN_TMP/matches"; then
      scan_error name
    fi
    if [ -s "$SCAN_TMP/matches" ]; then
      cat "$SCAN_TMP/matches"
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
pattern='I[E]P|his pla[n]|pla[n] goal|pla[n].{1,3}s own|student.{1,3}s pla[n]|objectiv[e]'
if ! xargs -0 sh -c '
  pattern=$1
  shift
  [ "$#" -gt 0 ] || exit 0
  grep -I -i -H -n -w -E -e "$pattern" -- "$@"
  status=$?
  [ "$status" -eq 1 ] && exit 0
  exit "$status"
' sh "$pattern" < "$SCAN_TMP/files" > "$SCAN_TMP/raw"; then
  scan_error plan-word
fi
if ! grep_no_match_ok -v '^voice/clips/' "$SCAN_TMP/raw" > "$SCAN_TMP/matches"; then
  scan_error plan-word
fi
if [ -s "$SCAN_TMP/matches" ]; then
  cat "$SCAN_TMP/matches"
  echo "FAIL: the line(s) above point at a student's education plan or quote it. A public file says what a sheet practises, never whose plan asks for it."; exit 1
fi
echo "ok: no file points at a student's education plan"
