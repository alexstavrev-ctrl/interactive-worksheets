/* What the device remembers: the aide's settings, who is working, and every scored session.
   Everything stays in this browser on this device (localStorage). Nothing is sent anywhere.
   The Scores page reads from here; "Share scores" and the CSV file are the way out. */

import { todayISO, hash } from './util.js';

const KEY = 'iw1.';
const DETAIL = 40;        // the response-by-response list is kept for this many of the newest sessions; every summary is kept for good

export const DEFAULTS = {
  hover: true,            // hold the pointer on an answer to pick it (no click)
  dwellMs: 1500,          // how long to hold
  sounds: true,
  voice: true,            // the recorded voice (off: nothing is said and nothing can be picked to hear it)
  deviceVoice: true,      // a line with no recorded clip is read by the device's own voice
  hoverSound: true,       // soft rising tone while holding
  halo: true,             // big ring around the pointer
  narration: 'count',     // what the voice says by itself: 'count' (the problem once, and the way after a miss),
                          // 'problem' (the problem once, nothing else) or 'none'. The rest is written (engine/runner.js, THE VOICE).
  countAloud: false,      // say the running count as bills are touched (a support; it is written in the score record)
  touchFirst: true,       // hover only: touch every bill before the answers open
  look: 'normal',         // look-first time before answers open: short, normal, long
  typing: false,          // reading sheet: type the sentence instead of picking it (not built yet)
  rollFresh: false        // the class sheet when he comes back to it the same day: false = his marks are kept, true = the page starts fresh
};

function read(name, fallback) {
  try { const v = localStorage.getItem(KEY + name); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
}
function write(name, value) {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; } catch (e) { return false; }
}

/* ---------- settings and profile ---------- */
let settingsCache = null, saved = null;
const visit = {};         // settings from a test link (?hover=, ?dwell=): for this visit only, never written to the device
export function settings() {
  if (!settingsCache) {
    saved = read('settings', {});
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
    /* the switch "Read problems aloud" (until 2026-12-02) is now "Voice by itself": a device that had it off keeps the voice quiet */
    if ('readAloud' in saved) { if (saved.readAloud === false && saved.narration == null) saved.narration = 'none'; delete saved.readAloud; }
    settingsCache = Object.assign({}, DEFAULTS, saved, visit);
  }
  return settingsCache;
}
export function saveSettings(patch) {
  settings();
  for (const k of Object.keys(patch)) delete visit[k];      // what the aide picks in the Menu wins over a test switch, and is kept
  Object.assign(saved, patch); Object.assign(settingsCache, patch);
  write('settings', saved);
  return settingsCache;
}
/* a setting for this visit only (the test switches in the link). It is not written to the device. */
export function visitSettings(patch) { Object.assign(visit, patch); return Object.assign(settings(), patch); }

/* the student's name lives only on this device (and in the link the teacher opens); never in the public files */
/* a first name as it is kept: one line, no control characters (a link could carry them), at most 24 letters */
export const cleanName = v => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24).trim();
export function profile() { return Object.assign({ name: '', packet: '' }, read('profile', {})); }
export function saveProfile(patch) {
  if (patch && patch.name != null) patch = Object.assign({}, patch, { name: cleanName(patch.name) });
  const p = Object.assign(profile(), patch); write('profile', p); return p;
}

/* ---------- the class list (the roster) ----------
   The first names of the classmates on the attendance page of the Morning Routine. They live ONLY on this device,
   under a key of their own (iw1.roster), never inside the profile or the scores: nothing that reads, shares or
   exports those can carry a classmate's name by accident. They get here two ways: the link, in the part after the
   # (c=Name:g,Name,...; a browser never sends that part to a server), or the Teacher menu ("My class").
   A name: a first name of letters (with ' or -), and if needed a space, one capital letter and a period ("Sam T."),
   10 characters at the most, all counted. A name that does not fit is REFUSED, never cut: a shortened or wrong
   name is never shown. Two people with the same name are refused too (add a last initial). */
export const ROSTER_MAX = 7;                             // the page holds the student and up to 7 classmates
export const ROSTER_NAME = /^[A-Za-zÀ-ɏ'\-]{1,10}( [A-Z]\.)?$/;
export const goodName = x => typeof x === 'string' && ROSTER_NAME.test(x) && x.length <= 10;
export const ROSTER_SAYS = {
  long: 'Use a first name of up to 10 letters. A last initial is fine: Sam T.',
  same: 'Two people have the same name. Add a last initial.',
  count: 'The class list in a link has ' + ROSTER_MAX + ' classmates.'
};
/* what is wrong with a list of {name, girl}: '' (nothing), 'long', 'same' or 'count' */
export function rosterFault(list, exact) {
  if (!Array.isArray(list) || !list.length || list.length > ROSTER_MAX || (exact && list.length !== ROSTER_MAX)) return 'count';
  if (!list.every(x => x && goodName(x.name))) return 'long';
  const low = list.map(x => x.name.toLowerCase());
  return new Set(low).size === low.length ? '' : 'same';
}
const sorted = list => list.map(x => ({ name: x.name, girl: !!x.girl })).sort((a, b) => a.name.localeCompare(b.name));
/* the classmates as a link carries them: "Ana:g,Ben,Sam T." (":g" = the girl portrait; a boy is the default).
   Gives { mates } (A to Z) or { refused: 'long' | 'same' | 'count' }. A link's list has all seven classmates. */
export function parseRoster(c) {
  const list = String(c == null ? '' : c).split(',').map(x => x.trim()).filter(Boolean).map(x => ({ name: x.replace(/:[gb]$/, ''), girl: /:g$/.test(x) }));
  const fault = rosterFault(list, true);
  return fault ? { refused: fault } : { mates: sorted(list) };
}
/* the class list on this device: { mates: [{name, girl}] A to Z, refused: '' or why the link's list was not taken }.
   Something stored that is not a good list counts as no list. */
export function roster() {
  const r = read('roster', null), ok = r && typeof r === 'object' && Array.isArray(r.mates) && !rosterFault(r.mates);
  return { mates: ok ? sorted(r.mates) : [], refused: r && typeof r.refused === 'string' && !ok ? r.refused : '', link: r && typeof r.link === 'string' ? r.link : '' };
}
/* keep a list typed in the Teacher menu. Gives '' when it was kept, or what is wrong with it (nothing is kept then) */
export function saveRoster(list) {
  const fault = rosterFault(list);
  if (fault) return fault;
  write('roster', { mates: sorted(list), link: roster().link });
  return '';
}
export function clearRoster() { write('roster', { mates: [], link: roster().link }); }
/* the list of a link (the text after c=). It is taken when the link is new to this device: the same link opened
   again (the Home Screen icon, every morning) does not put its list back over one fixed in the Teacher menu since.
   id: a short number made from the text, so the link's own text is not kept twice. A list that is refused stores
   NO names at all, only why. */
export function takeLinkRoster(c, id) {
  if (c == null || roster().link === id) return;
  const r = parseRoster(c);
  write('roster', r.mates ? { mates: r.mates, link: id } : { mates: [], refused: r.refused, link: id });
}

/* ---------- the marks of the class sheet ----------
   What he marked on the attendance page, kept ONLY for as long as the page is worked on, in the tab's short-lived
   storage (sessionStorage: gone when the tab closes, never in the score record, never sent), so a reload or a
   return from Home does not lose them. { day, marks: { me: 'present', 0: 'absent', ... }, done } per sheet. */
// Bind positional marks to the student and ordered roster, without copying names into tab storage.
export const rollIdentity = (mates = roster().mates) => hash(JSON.stringify([
  (profile().name || '').trim().toLowerCase(), mates.map(p => p.name.toLowerCase())
]));
export function rollRead(sheetId, identity = rollIdentity()) {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY + 'roll.' + sheetId) || 'null');
    if (!v || typeof v !== 'object' || v.day !== todayISO() || v.identity !== identity || !v.marks || typeof v.marks !== 'object') return { marks: {}, done: false };
    const marks = {};
    for (const [k, m] of Object.entries(v.marks)) if (m === 'present' || m === 'absent') marks[k] = m;
    return { marks, done: !!v.done };
  } catch (e) { return { marks: {}, done: false }; }
}
export function rollWrite(sheetId, marks, done, identity = rollIdentity()) {
  try { sessionStorage.setItem(KEY + 'roll.' + sheetId, JSON.stringify({ day: todayISO(), identity, marks: done ? {} : marks, done: !!done })); } catch (e) { /* the marks then live in the page only */ }
}
export function rollClear(sheetId) { try { sessionStorage.removeItem(KEY + 'roll.' + sheetId); } catch (e) { /* nothing kept */ } }

/* ---------- sessions ---------- */
let mem = null;           // the list, kept in memory while the device will not store it (storage full or blocked)
let unsaved = false;
/* true when the last write failed: the scores then live only in this page, until it is closed */
export const scoresUnsaved = () => unsaved;
/* The list as the device holds it. Something in it that is not a score record is left out, so one bad entry can
   never stop the page. A list that cannot be read at all (cut short, or not a list) counts as empty. In both cases
   the text as it was found is first set aside under "sessions.damaged", so the next save does not destroy it. */
const isRecord = s => !!s && typeof s === 'object' && !Array.isArray(s) && typeof s.id === 'string' && typeof s.sheet === 'string' && Number.isFinite(s.scored);
function setAside(raw) {
  try { if (localStorage.getItem(KEY + 'sessions.damaged') == null) localStorage.setItem(KEY + 'sessions.damaged', raw); } catch (e) { /* the device stores nothing */ }
}
export function sessions() {
  if (mem) return mem;
  let raw = null, v;
  try { raw = localStorage.getItem(KEY + 'sessions'); } catch (e) { return []; }
  if (raw == null) return [];
  try { v = JSON.parse(raw); } catch (e) { v = null; }
  if (!Array.isArray(v)) { setAside(raw); return []; }
  const good = v.filter(isRecord);
  if (good.length !== v.length) setAside(raw);
  return good;
}

/* Write the list (oldest first). An old session keeps its summary for good, but not its response-by-response list.
   When the device will not take the list (it is full), more of those lists are dropped and it is tried again. If
   that fails too, the list stays in memory, so Share scores and Save CSV still work in this page.
   Returns true when the device has stored it. (now = the session being played: its list is never dropped.) */
function store(all, now) {
  for (const keep of [DETAIL, 5, 1]) {
    for (let k = 0; k < all.length - keep; k++) { const s = all[k]; if (s && s !== now && s.asks && s.asks.length) s.asks = []; }
    if (write('sessions', all)) { mem = null; unsaved = false; return true; }
  }
  mem = all; unsaved = true;
  return false;
}

/* put a session in the list, or its newer state in place of the older one. Returns true when the device stored it. */
export function addSession(s) {
  const all = sessions();
  const at = all.findIndex(x => x.id === s.id);
  if (at >= 0) all[at] = s; else all.push(s);
  return store(all, s);
}

/* A session that arrives in a link is somebody else's text: keep only what a score record can hold (numbers as
   numbers, short plain strings, a real date), so nothing in a link can put code on the Scores page. */
const NUMS = ['secs', 'dwellMs', 'goalPct', 'scored', 'answered', 'first', 'helped', 'fixed', 'shown', 'skipped', 'pct', 'fast', 'slowDowns', 'tts', 'clicks', 'holds', 'practiced'];
const text = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').slice(0, max);
export function cleanSession(s) {
  if (!s || typeof s !== 'object') return null;
  const o = { v: 1, id: text(s.id, 40), sheet: text(s.sheet, 40), title: text(s.title, 80), type: text(s.type, 40), packet: text(s.packet, 40), student: text(s.student, 24) };
  if (!/^[\w.-]+$/.test(o.id) || !/^[\w.-]+$/.test(o.sheet)) return null;
  const day = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(v) && !isNaN(Date.parse(v))) ? v : null;
  o.start = day(s.start); o.end = day(s.end);
  if (!o.start) return null;
  for (const k of NUMS) { const n = Math.round(+s[k]); o[k] = Number.isFinite(n) && n > 0 ? Math.min(n, 1e6) : 0; }
  /* the numbers of a real record add up: every answer has one outcome, and no more answers than the sheet scores */
  if (!o.scored || o.scored > 1000 || o.answered > o.scored || o.first + o.helped + o.fixed + o.shown + o.skipped !== o.answered) return null;
  o.pct = Math.round(o.first / o.scored * 100);
  o.goalPct = Math.min(100, Math.max(50, o.goalPct || 80));
  o.done = !!s.done && o.answered === o.scored; o.mode = s.mode === 'hover' ? 'hover' : s.mode === 'both' ? 'both' : 'click';
  o.supports = Array.isArray(s.supports) ? s.supports.slice(0, 8).map(x => text(x, 60)) : [];
  o.missed = Array.isArray(s.missed) ? s.missed.slice(0, 60).map(x => text(x, 160)) : [];
  /* a sheet in parts with a stop between them: the score of each part done (numbers as numbers) */
  if (Array.isArray(s.parts)) o.parts = s.parts.slice(0, 8).filter(p => p && typeof p === 'object').map(p => {
    const n = v => { const x = Math.round(+v); return Number.isFinite(x) && x > 0 ? Math.min(x, 1000) : 0; };
    return { name: text(p.name, 40), scored: n(p.scored), first: n(p.first), goal: n(p.goal) };
  });
  if (Array.isArray(s.kinds)) o.kinds = s.kinds.slice(0, 8).filter(p => p && typeof p === 'object').map(p => {
    const n = v => { const x = Math.round(+v); return Number.isFinite(x) && x > 0 ? Math.min(x, 1000) : 0; };
    return { name: text(p.name, 40), scored: n(p.scored), first: n(p.first), routine: !!p.routine };
  });
  o.asks = []; o.from = 'link';
  return o;
}

/* Sessions that came in through a "Share scores" link are merged by id. A session that is here already is
   replaced only by a copy that has gone further (the link was made again after more was answered, or after the
   sheet was finished). Returns {added, updated}. */
export function mergeSessions(list) {
  const all = sessions(); let added = 0, updated = 0;
  for (const raw of (Array.isArray(list) ? list : []).slice(0, 2000)) {
    const s = cleanSession(raw); if (!s) continue;
    const at = all.findIndex(x => x.id === s.id);
    if (at < 0) { all.push(s); added++; }
    else if (s.answered > all[at].answered || (s.done && !all[at].done)) { all[at] = s; updated++; }
  }
  all.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  store(all);
  return { added, updated };
}

export function clearSessions() { mem = null; unsaved = !write('sessions', []); }

/* a session that was made with a test link (the record says so): it is never a student's score */
export const isTest = s => !!s && Array.isArray(s.supports) && s.supports.includes('test mode');
/* a student's name as every page compares it: however it was typed ("Sam", "sam "), it is one student */
export const nameKey = v => String(v || '').trim().toLowerCase();
const sameName = (a, b) => nameKey(a) === nameKey(b);

/* The finished, scored sessions of one sheet, oldest first, of the student who is working on this device now (the
   name in the Menu): the home page, the end page and the goal count never show one student another student's
   scores. Sessions made with a test link are left out. */
export function history(sheetId) {
  const who = profile().name;
  return sessions().filter(s => s.sheet === sheetId && s.done && s.scored > 0 && sameName(s.student, who) && !isTest(s));
}

/* the goal of a session, in first-try answers: its goal percent of what was scored, rounded up (80% of 5 is 4, of 7 is 6) */
export const goalOf = s => Math.ceil(s.scored * (s.goalPct || 80) / 100 - 1e-9);
/* did this session meet its goal? Every page asks here, so the home page, the end page and the Scores page agree. */
export const metGoal = s => !!s && s.scored > 0 && s.first >= goalOf(s);

/* a common mastery goal is "80% in three sessions in a row": how many goal sessions in a row so far */
export function goalRun(list) {
  let n = 0;
  for (let k = list.length - 1; k >= 0; k--) { if (metGoal(list[k])) n++; else break; }
  return n;
}
export function streakAtGoal(sheetId) { return goalRun(history(sheetId)); }

/* the day and the time of a session by this device's own clock (the record keeps the exact moment in "start") */
export function localDay(s) { const d = new Date(s && s.start); return isNaN(d) ? '' : todayISO(d); }
export function localTime(s) { const d = new Date(s && s.start); return isNaN(d) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

/* ---------- the way out ---------- */
function csvCell(v) {
  v = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;                 // a spreadsheet must never read a cell as a formula
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;   // a bare line break of either kind would start a new row
}

/* one line per session, in the same columns as the teacher's SCORES.csv.
   A session made with a test link is not a student's score: its score cell says so first, so the row can never be
   read or added up as one. */
export function toCSV(list) {
  const rows = [['date_logged', 'date_given', 'student', 'sheet', 'part', 'score', 'prompts', 'note', 'source']];
  for (const s of list || sessions()) {
    if (!s.scored) continue;
    const day = localDay(s);
    const helps = [];
    helps.push(s.mode === 'hover' ? 'hover select ' + (s.dwellMs / 1000) + ' s' : s.mode === 'click' ? 'click select' : 'hover and click');
    if (s.supports && s.supports.length) helps.push(...s.supports);
    const note = [];
    if (!s.done) note.push('NOT FINISHED: ' + s.answered + ' of ' + s.scored + ' answered');
    if (s.parts && s.parts.length) note.push(s.parts.map(p => p.name + ' ' + p.first + '/' + p.scored + ' first try (goal ' + p.goal + ')').join(', '));
    if (s.kinds && s.kinds.length) note.push('by kind (of the whole sheet): ' + s.kinds.map(p => p.name + (p.routine ? ' (routine, teacher-set)' : '') + ' ' + p.first + '/' + p.scored).join(', '));
    if (s.helped) note.push(s.helped + ' right with help');
    note.push(s.fixed + ' fixed on the second try', s.shown + ' answer' + (s.shown === 1 ? '' : 's') + ' shown');
    if (s.skipped) note.push(s.skipped + ' skipped');
    if (s.fast) note.push(s.fast + ' fast guess' + (s.fast === 1 ? '' : 'es'));
    if (s.slowDowns) note.push(s.slowDowns + ' slow-down pause' + (s.slowDowns === 1 ? '' : 's'));
    if (s.tts) note.push('read aloud used ' + s.tts + ' time' + (s.tts === 1 ? '' : 's'));
    note.push(Math.max(1, Math.round((s.secs || 0) / 60)) + ' min');
    if (s.missed && s.missed.length) note.push('missed: ' + s.missed.join('; '));
    rows.push([day, day, s.student || '', s.sheet.replace('-', ' '), s.title + ' (interactive)',
      (isTest(s) ? 'TEST LINK (not a score): ' : '') + s.first + '/' + s.scored + ' first try (' + s.pct + '%)', helps.join('; '), note.join('; '),
      'Interactive worksheet, session ' + s.id + ' ' + localTime(s)]);
  }
  return rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

/* A link that carries scores inside it (after the #), to open on the teacher's own device.
   A link must stay short enough to send, so it carries small records (no response-by-response detail), packed, and
   as many of the newest sessions as fit. The CSV file always has everything. */
const LINK_MAX = 7000;      // letters of score data in a link
const b64 = bytes => { let t = ''; for (let k = 0; k < bytes.length; k += 0x8000) t += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000)); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = code => Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function pack(str) {
  const raw = new TextEncoder().encode(str);
  try {
    if (typeof CompressionStream === 'function') {
      const buf = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
      return 'z' + b64(new Uint8Array(buf));
    }
  } catch (e) { /* an older browser: send it unpacked */ }
  return 'j' + b64(raw);
}
async function unpack(code) {
  const kind = code[0], bytes = unb64(code.slice(1));
  if (kind === 'j') return new TextDecoder().decode(bytes);
  if (kind !== 'z') throw new Error('unknown link');
  const buf = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  if (buf.byteLength > 4e6) throw new Error('too large');
  return new TextDecoder().decode(buf);
}
const small = s => { const o = Object.assign({}, s); delete o.asks; delete o.seed; delete o.clicks; delete o.holds; delete o.end; delete o.type; delete o.packet; o.missed = (o.missed || []).slice(0, 12); return o; };

/* resolves with {link, count, total}: the link, how many sessions it carries, how many there are */
export async function shareLink(list) {
  const all = (list || sessions()).filter(s => s.scored > 0);
  let n = all.length, code = '';
  for (;;) {
    code = await pack(JSON.stringify({ v: 2, sessions: all.slice(all.length - n).map(small) }));
    if (code.length <= LINK_MAX || n <= 1) break;
    n = Math.max(1, Math.min(n - 1, Math.floor(n * LINK_MAX / code.length)));
  }
  return { link: location.origin + location.pathname + '#scores=' + code, count: n, total: all.length };
}
/* resolves with the sessions a link carries, or with null when the link cannot be read (cut short or damaged) */
export async function readShare(code) {
  try {
    const d = JSON.parse(await unpack(String(code)));
    return d && Array.isArray(d.sessions) ? d.sessions : null;
  } catch (e) { return null; }
}
