/* Start-up: read the link, load the packet and its sheets, show the opening page, then the home page.

   THE LINK
     .../#p=2026-11-30-a&n=Sam        which packet, and the student's first name (kept on this device only;
                                       what comes after # is never sent to the web server)
     .../#scores=...                   a "Share scores" link: opens the Scores page with those scores
   FOR TESTING (after ?)
     ?sheet=M0121-G   straight into one sheet        ?item=3      start at that problem (0 = first)
     ?seed=7          the same order every time      ?test=1      no voice, tiny waits (for robots)
     ?hover=0|1       hover picking off or on        ?dwell=600   hold time in ms
     ?screen=scores   straight to the Scores page                                                    */

import { settings, saveSettings, profile, saveProfile, readShare, mergeSessions } from './store.js';
import { initAccess, arm, disarmAll } from './access.js';
import { unlock, applySoundSetting, awake, Snd } from './audio.js';
import { loadVoice, onCaption, setQuick, say } from './speech.js';
import * as UI from './ui.js';
import { runSheet, stopRun } from './runner.js';
import { showHome } from './screens/home.js';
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
  app.order = app.packet.sheets.slice();
  const list = await Promise.all(app.order.map(s => getJSON('content/sheets/' + s + '.json')));
  list.forEach(s => { app.sheets[s.id] = s; });
}

export function goHome() {
  stopRun();
  showHome(app, startSheet);
}

export function startSheet(id, o = {}) {
  const sheet = app.sheets[id];
  if (!sheet) return goHome();
  disarmAll();
  runSheet(sheet, Object.assign({
    onDone: (session, info) => showResult(app, sheet, session, info, { startSheet, goHome })
  }, o)).catch(e => { console.error(e); UI.coach('Something went wrong. Open the menu and go Home.'); });
}

export function openScores() { stopRun(); disarmAll(); showScores(app, goHome); }

async function boot() {
  const q = app.q, h = readHash();
  if (q.get('test')) setQuick(true);
  if (q.get('hover') != null) saveSettings({ hover: q.get('hover') !== '0' });
  if (q.get('dwell')) saveSettings({ dwellMs: Math.max(200, +q.get('dwell') || 1500) });
  if (h.n) saveProfile({ name: h.n.slice(0, 24) });
  if (h.p) saveProfile({ packet: h.p });
  if (h.scores) { mergeSessions(readShare(h.scores)); history.replaceState(null, '', location.pathname + location.search + '#'); }
  if (h.n || h.p) history.replaceState(null, '', location.pathname + location.search);   // keep the name out of the address bar
  applySoundSetting();
  initAccess();
  onCaption((text, kind) => UI.coach(text, kind));
  initMenu(app, { goHome, openScores, startSheet });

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
    if (h.scores || q.get('screen') === 'scores') return openScores();
    if (q.get('sheet')) return startSheet(q.get('sheet'), { from: +q.get('item') || 0, seed: q.get('seed') != null ? +q.get('seed') : undefined });
    goHome();
  };
  arm($('startbtn'), (el, how) => go(how), { dwellMs: Math.max(settings().dwellMs, 1500) });
  if (h.scores) go('hover');

  /* any later real click, tap or key press also wakes the sound, wherever it lands. The small "Tap or click once for
     sound" note shows whenever the sound is wanted and asleep (before the first click, or after the device slept). */
  const wake = () => { if (!awake()) unlock(); };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, wake, true);
  const note = () => document.body.classList.toggle('nosound', !!settings().sounds && !awake() && !q.get('test'));
  note(); setInterval(note, 800);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !awake()) { try { unlock(); } catch (e) { /* needs a tap */ } } });
}

boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<p class="bootfail">This page could not start. Check the internet connection and open it again.</p>'); });

export { say, PHRASES };
