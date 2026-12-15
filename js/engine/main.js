/* Start-up: read the link, load the packet and its sheets, show the opening page, then the home page.

   THE LINK
     .../#p=2026-11-30-a&n=Sam        which packet, and the student's first name (kept on this device only;
     ...&l=Lopez                      the last name too, for a sheet that signs in with the full name;
                                       what comes after # is never sent to the web server)
     ...&c=Ana:g,Ben,Sam T.,...       the class list of the Morning Routine's attendance page: the classmates' first
                                       names (":g" = the girl portrait). Read ONLY here, after the #: a c= or an n=
                                       before the # (the query) or in the path reaches the server and its logs,
                                       so it is ignored and never stored. Kept on this device only (iw1.roster)
     .../#scores=...                   a "Share scores" link: opens the Scores page with those scores
   FOR TESTING (after ?)
     ?sheet=M0121-G   straight into one sheet        ?item=3      start at that problem (0 = first; with test=1 or marks=1 only)
     ?seed=7          the same order every time      ?test=1      no voice, tiny waits (for robots)
     ?hover=0|1       hover picking off or on        ?dwell=600   hold time in ms
                      (these two are for this visit only: they are never saved on the device)
     ?marks=1         marks the right and wrong answers in the page for a test robot, at normal speed with the
                      real voice (test mode marks them too). For this visit only. Nothing on the screen changes.
     ?says=count|problem|none   what the voice says by itself (the Menu's "Voice by itself"), for this visit only
     ?screen=scores   straight to the Scores page
     ?date=YYYY-MM-DD  local calendar date (weekends use the coming Monday)
     ?day=Mon|Tue|Wed|Thu|Fri   the weekday a sheet that follows the week takes (the Morning Routine's schedule
                      page), for this visit only                                                     */

import { settings, visitSettings, profile, saveProfile, cleanName, readShare, mergeSessions, takeLinkRoster } from './store.js';
import { schoolDate, weekdays } from './morning-date.js';
import { hash as shortId } from './util.js';
import { TYPES } from '../types/index.js';
import { initAccess, arm, disarmAll } from './access.js';
import { unlock, resumeAudio, voicePrimed, applySoundSetting, awake, Snd } from './audio.js';
import { loadVoice, onCaption, setQuick, say } from './speech.js';
import * as UI from './ui.js';
import { runSheet, stopRun, running } from './runner.js';
import { showHome, initHome } from './screens/home.js';
import { showResult } from './screens/result.js';
import { initMenu } from './screens/menu.js';
import { showScores } from './screens/scores.js';
import { PHRASES } from './phrases.js';
import { loadTypes } from '../types/index.js';

const $ = id => document.getElementById(id);
const DEFAULT_PACKET = '2026-11-30-a';

export const app = { packet: null, sheets: {}, order: [], q: new URLSearchParams(location.search) };

async function getJSON(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error('Could not load ' + path);
  return r.json();
}

function readHash() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const out = {};
  for (const [k, v] of h) out[k] = v;
  return out;
}

async function loadPacket(id) {
  app.packet = await getJSON('content/packets/' + id + '.json');
  /* packet.hidden: sheets kept loaded (?sheet= and the tests open them) but left off Home */
  const hidden = new Set(app.packet.hidden || []);
  app.order = app.packet.sheets.slice();
  const list = await Promise.all(app.order.map(s => getJSON('content/sheets/' + s + '.json')));
  list.forEach(s => {
    // Home shows the strand before prepare runs; never expose its template marker on a tile.
    if (s.type === 'morning') {
      const date = schoolDate(app.q.get('date'));
      s.strand = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      s.day = weekdays[date.getDay()];
    }
    app.sheets[s.id] = s;
  });
  /* a sheet with several forms (the same "code": Morning Routine A and B) has ONE tile: the form of today. A sheet
     type says which days a form is for (type.today); with no form for today (a weekend) the first one stands in.
     Every form stays loaded: ?sheet=<id> opens any of them, and the scores page lists them all. */
  const day = app.q.get('day') || weekdays[schoolDate(app.q.get('date')).getDay()].slice(0, 3);
  const byCode = {};
  list.forEach(s => { if (s.code) (byCode[s.code] = byCode[s.code] || []).push(s); });
  const hide = new Set();
  for (const forms of Object.values(byCode)) {
    if (forms.length < 2) continue;
    const on = forms.find(s => TYPES[s.type] && TYPES[s.type].today && TYPES[s.type].today(s, day)) || forms[0];
    forms.forEach(s => { if (s !== on) hide.add(s.id); });
  }
  app.order = app.order.filter(id => !hide.has(id) && !hidden.has(id));
}

export function goHome() {
  startRequest++;
  stopRun();
  showHome(app, startSheet, openScores);
}

let startRequest = 0;
export async function startSheet(id, o = {}) {
  const request = ++startRequest;
  const raw = app.sheets[id];
  if (!raw) return goHome();
  /* a sheet type may make today's sheet from the sheet's data (type.prepare: the Morning Routine takes the
     weekday's schedule page, and leaves the class sheet out while this device has no class list) */
  const type = TYPES[raw.type], day = app.q.get('day');
  const options = { date: app.q.get('date'), day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(day) ? day : undefined, fresh: true };
  if (type && type.load) {
    stopRun();
    Object.assign(options, await type.load(raw, options));
    if (request !== startRequest) return;
  }
  const sheet = type && type.prepare ? type.prepare(raw, options) : raw;
  disarmAll();
  runSheet(sheet, Object.assign({
    onDone: (session, info) => showResult(app, sheet, session, info, { startSheet, goHome })
  }, o)).catch(e => { console.error(e); UI.coach('Something went wrong. Press Home.'); });
}

/* a "Share scores" link was opened: its scores are taken in. Resolves with one line for the Scores page. */
let linkNote = '';
async function takeScores(code) {
  const list = await readShare(code);
  if (!list) return 'This scores link could not be read.';
  const { added, updated } = mergeSessions(list);
  const said = [];
  if (added) said.push(added + ' session' + (added === 1 ? '' : 's') + ' added');
  if (updated) said.push(updated + ' session' + (updated === 1 ? '' : 's') + ' brought up to date');
  return said.length ? said.join(', ') + ' from the link.' : 'This link has no new sessions.';
}

export function openScores() { const note = linkNote; linkNote = ''; stopRun(); disarmAll(); showScores(app, goHome, note); }

async function boot() {
  const q = app.q, h = readHash();
  if (q.get('test')) setQuick(true);
  if (q.get('hover') != null) visitSettings({ hover: q.get('hover') !== '0' });
  if (q.get('dwell')) visitSettings({ dwellMs: Math.max(200, +q.get('dwell') || 1500) });
  if (q.get('marks')) visitSettings({ marks: true });
  if (['count', 'problem', 'none'].includes(q.get('says'))) visitSettings({ narration: q.get('says') });
  /* The name in the link is taken when the link is new to this device. The same link opened again (the Home Screen
     icon, every morning) does not put its name back over a name typed in the Menu since. */
  const linkName = cleanName(h.n);
  if (linkName && linkName !== profile().linkName) saveProfile({ name: linkName, linkName });
  /* the last name in the link (&l=), for a sheet that signs in with the full name (Morning Routine, Alex's card
     12/07/2026); kept like the first name, on this device only */
  if (h.l != null && cleanName(h.l) !== (profile().last || '')) saveProfile({ last: cleanName(h.l) });
  if (h.p) saveProfile({ packet: h.p });
  /* the class list: from the part after the # only (readHash reads nothing else). app.q, the query, is never
     asked for a name. */
  if (h.c != null) takeLinkRoster(h.c, shortId(String(h.c)));
  if (h.scores) { linkNote = await takeScores(h.scores); history.replaceState(null, '', location.pathname + location.search + '#'); }
  /* the name and packet stay in the link (after #, which is never sent to the server), so "Add to Home Screen" keeps them */
  applySoundSetting();
  initAccess();
  onCaption((text, kind) => UI.coach(text, kind));
  initMenu(app, { goHome, openScores, startSheet });
  initHome(app, startSheet, openScores);

  await loadTypes();
  const who = profile();
  try { await loadPacket(q.get('packet') || who.packet || DEFAULT_PACKET); }
  catch (e) { await loadPacket(DEFAULT_PACKET); }
  loadVoice();

  /* opening page: the first real tap or click wakes the sound. Holding the pointer on Start also goes on (no sound
     until the first click; a small "Tap for sound" reminder stays on the page). */
  $('opentitle').textContent = who.name ? who.name + "'s Worksheets" : 'My Worksheets';
  $('opensub').textContent = 'Tap or click once to turn the sound on.';
  let started = false;
  const go = how => {
    if (started) return; started = true;
    if (how !== 'hover') { unlock(); Snd.chime(); }
    $('open').classList.add('leave');
    setTimeout(() => { $('open').hidden = true; }, 240);
    if (linkNote || q.get('screen') === 'scores') return openScores();
    /* ?item= starts in the middle of a sheet: a test switch, so only with ?test=1 or ?marks=1 (a part of a sheet is never a score) */
    const from = q.get('test') || q.get('marks') ? +q.get('item') || 0 : 0;
    if (q.get('sheet')) return startSheet(q.get('sheet'), { from, seed: q.get('seed') != null ? +q.get('seed') : undefined });
    goHome();
  };
  arm($('startbtn'), (el, how) => go(how), { dwellMs: Math.max(settings().dwellMs, 1500) });
  if (h.scores) go('hover');

  /* a "Share scores" link opened while the app is already open here: its scores are taken in too. The Scores page
     opens with them, unless a sheet is being worked on (then they wait there until the Scores page is opened). */
  addEventListener('hashchange', async () => {
    const code = readHash().scores;
    if (!code) return;
    linkNote = await takeScores(code);
    history.replaceState(null, '', location.pathname + location.search + '#');
    if (!started) go('hover'); else if (!running()) openScores();
  });

  /* any later real click, tap or key press also wakes the sound, wherever it lands, and the device's own voice with
     it (an iPad lets a page speak only after it was asked from inside one of these; the first touch of a finger on
     the glass is not one, so that is not listened for). The small "Tap or click once for sound" note shows whenever
     the sound is wanted and asleep (before the first click, or after the device slept).
     The first one also asks the browser to keep what this page stores (the scores), where a browser lets a page ask. */
  let asked = false;
  const wake = () => {
    if (!awake() || !voicePrimed()) unlock();
    if (!asked) { asked = true; try { const p = navigator.storage && navigator.storage.persist && navigator.storage.persist(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* an older browser */ } }
  };
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, wake, true);
  const note = () => document.body.classList.toggle('nosound', !!settings().sounds && !awake() && !q.get('test'));
  note(); setInterval(note, 800);
  /* the page is in front again: the sound may go on by itself. (Waking the device voice needs a real tap.) */
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resumeAudio(); });
}

boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<p class="bootfail">This page could not start. Check the internet connection and open it again.</p>'); });

export { say, PHRASES };
