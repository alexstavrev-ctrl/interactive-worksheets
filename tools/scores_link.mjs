#!/usr/bin/env node
/* Turns a "Share scores" link from a student's device into rows for the teacher's SCORES.csv.

     node tools/scores_link.mjs "<the link>"             the rows, with the header line
     node tools/scores_link.mjs "<the link>" --rows      the rows only (to add to a SCORES.csv that has its header)
     node tools/scores_link.mjs "<the link>" --json      the score records themselves
     pbpaste | node tools/scores_link.mjs --rows         the link can also come in on standard input
     node tools/scores_link.mjs "<the link>" --tz America/Los_Angeles
                                                          the day and time of a session as the school's clock
                                                          shows them (a row's date is a LOCAL day: without
                                                          --tz it is the day on the computer that runs this)

   The link is read on this computer only. Nothing is sent anywhere and nothing is written to a file: the rows are
   printed. Scores and names are student data: they go into the teacher's own records, never into this repository.

   The link holds the same small records the Scores page shows (no response-by-response detail). They are cleaned
   with the page's own rules (js/engine/store.js), and the rows are made by the page's own CSV code, so a row from
   a link and a row from "Save CSV" are the same. */

import { inflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { cleanSession, toCSV } from '../js/engine/store.js';

const args = process.argv.slice(2);
const tzAt = args.indexOf('--tz');
const tz = tzAt >= 0 ? args.splice(tzAt, 2)[1] : '';
if (tzAt >= 0) {
  let ok = !!tz && !tz.startsWith('--');
  if (ok) try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch (e) { ok = false; }
  if (!ok) { console.error('--tz needs the name of a time zone, for example: --tz America/Los_Angeles'); process.exit(2); }
  process.env.TZ = tz;          // the page's own date code then gives the day and the time in that zone
}
const flags = new Set(args.filter(a => a.startsWith('--')));
let text = args.filter(a => !a.startsWith('--')).join(' ').trim();
if (!text && !process.stdin.isTTY) text = readFileSync(0, 'utf8').trim();
if (!text || flags.has('--help')) {
  console.error('Give the "Share scores" link:  node tools/scores_link.mjs "<the link>" [--rows | --json] [--tz America/Los_Angeles]');
  process.exit(text ? 0 : 2);
}

/* the scores are the part after "#scores=" (a link that was cut or changed on its way is told plainly) */
const at = text.indexOf('scores=');
const code = (at >= 0 ? text.slice(at + 7) : text).split(/[&\s]/)[0];
let list;
try {
  const bytes = Buffer.from(code.slice(1).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const json = code[0] === 'z' ? inflateRawSync(bytes, { maxOutputLength: 4e6 }).toString('utf8') : code[0] === 'j' ? bytes.toString('utf8') : null;
  if (json == null) throw new Error('not a scores link');
  list = JSON.parse(json).sessions;
  if (!Array.isArray(list)) throw new Error('no sessions');
} catch (e) {
  console.error('This scores link could not be read. Copy the whole link again (it is long) and try once more.');
  process.exit(1);
}

const seen = new Set();
const clean = list.map(cleanSession).filter(s => s && !seen.has(s.id) && seen.add(s.id))
  .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
if (clean.length < list.length) console.error((list.length - clean.length) + ' record(s) in the link could not be used and were left out.');
if (!clean.length) { console.error('The link holds no scored session.'); process.exit(1); }

if (flags.has('--json')) console.log(JSON.stringify(clean, null, 1));
else {
  const csv = toCSV(clean);
  process.stdout.write(flags.has('--rows') ? csv.slice(csv.indexOf('\n') + 1) : csv);
}
console.error(clean.length + ' session' + (clean.length === 1 ? '' : 's') + ' read from the link.');
