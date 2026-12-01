/* What the device remembers: the aide's settings, who is working, and every scored session.
   Everything stays in this browser on this device (localStorage). Nothing is sent anywhere.
   The Scores page reads from here; "Share scores" and the CSV file are the way out. */

const KEY = 'iw1.';

export const DEFAULTS = {
  hover: true,            // hold the pointer on an answer to pick it (no click)
  dwellMs: 1500,          // how long to hold
  sounds: true,
  voice: true,            // the voice reads directions and feedback
  deviceVoice: true,      // a line with no recorded clip is read by the device's own voice
  hoverSound: true,       // soft rising tone while holding
  halo: true,             // big ring around the pointer
  readAloud: true,        // math sheets: read each problem aloud
  countAloud: false,      // say the running count as bills are touched (a support; it is written in the score record)
  touchFirst: true,       // hover only: touch every bill before the answers open
  look: 'normal',         // look-first time before answers open: short, normal, long
  typing: false           // reading sheet: type the sentence instead of picking it (not built yet)
};

function read(name, fallback) {
  try { const v = localStorage.getItem(KEY + name); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
}
function write(name, value) {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; } catch (e) { return false; }
}

/* ---------- settings and profile ---------- */
let settingsCache = null;
export function settings() {
  if (!settingsCache) settingsCache = Object.assign({}, DEFAULTS, read('settings', {}));
  return settingsCache;
}
export function saveSettings(patch) {
  Object.assign(settings(), patch);
  write('settings', settingsCache);
  return settingsCache;
}

/* the student's name lives only on this device (and in the link the teacher opens); never in the public files */
export function profile() { return Object.assign({ name: '', packet: '' }, read('profile', {})); }
export function saveProfile(patch) { const p = Object.assign(profile(), patch); write('profile', p); return p; }

/* ---------- sessions ---------- */
export function sessions() { return read('sessions', []); }

export function addSession(s) {
  const all = sessions();
  const at = all.findIndex(x => x.id === s.id);
  if (at >= 0) all[at] = s; else all.push(s);
  write('sessions', all);
  return s;
}

/* sessions that came in through a "Share scores" link are merged by id */
export function mergeSessions(list) {
  const all = sessions(); const have = new Set(all.map(x => x.id)); let added = 0;
  for (const s of list) if (s && s.id && !have.has(s.id)) { all.push(s); have.add(s.id); added++; }
  all.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  write('sessions', all);
  return added;
}

export function clearSessions() { write('sessions', []); }

/* finished, scored sessions of one sheet, oldest first */
export function history(sheetId) {
  return sessions().filter(s => s.sheet === sheetId && s.done && s.scored > 0);
}

/* the goal in a student's plan is usually "80% in three sessions in a row": how many in a row so far */
export function streakAtGoal(sheetId) {
  const h = history(sheetId); let n = 0;
  for (let k = h.length - 1; k >= 0; k--) { if (h[k].pct >= (h[k].goalPct || 80)) n++; else break; }
  return n;
}

/* ---------- the way out ---------- */
function csvCell(v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }

/* one line per session, in the same columns as the teacher's SCORES.csv */
export function toCSV(list) {
  const rows = [['date_logged', 'date_given', 'student', 'sheet', 'part', 'score', 'prompts', 'note', 'source']];
  for (const s of list || sessions()) {
    if (!s.scored) continue;
    const day = (s.start || '').slice(0, 10);
    const helps = [];
    helps.push(s.mode === 'hover' ? 'hover select ' + (s.dwellMs / 1000) + ' s' : s.mode === 'click' ? 'click select' : 'hover and click');
    if (s.supports && s.supports.length) helps.push(...s.supports);
    const note = [];
    if (!s.done) note.push('NOT FINISHED: ' + s.answered + ' of ' + s.scored + ' answered');
    note.push(s.fixed + ' fixed on the second try', s.shown + ' answer' + (s.shown === 1 ? '' : 's') + ' shown');
    if (s.fast) note.push(s.fast + ' fast guess' + (s.fast === 1 ? '' : 'es'));
    if (s.slowDowns) note.push(s.slowDowns + ' slow-down pause' + (s.slowDowns === 1 ? '' : 's'));
    if (s.tts) note.push('read aloud used ' + s.tts + ' time' + (s.tts === 1 ? '' : 's'));
    note.push(Math.max(1, Math.round((s.secs || 0) / 60)) + ' min');
    if (s.missed && s.missed.length) note.push('missed: ' + s.missed.join('; '));
    rows.push([day, day, s.student || '', s.sheet.replace('-', ' '), s.title + ' (interactive)',
      s.first + '/' + s.scored + ' first try (' + s.pct + '%)', helps.join('; '), note.join('; '),
      'Interactive worksheet, session ' + s.id + ' ' + (s.start || '').slice(11, 16)]);
  }
  return rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

/* a link that carries the scores inside it (after the #), to open on the teacher's own device */
export function shareLink(list) {
  const data = JSON.stringify({ v: 1, sessions: list || sessions() });
  const b64 = btoa(unescape(encodeURIComponent(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return location.origin + location.pathname + '#scores=' + b64;
}
export function readShare(b64) {
  try {
    const s = decodeURIComponent(escape(atob(b64.replace(/-/g, '+').replace(/_/g, '/'))));
    const d = JSON.parse(s);
    return Array.isArray(d.sessions) ? d.sessions : [];
  } catch (e) { return []; }
}
