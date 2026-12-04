/* The aide's menu (the student may use it too). Everything that changes how the sheets behave lives here, so the
   student's own path stays clear of settings. Every button works by a click, a tap, or by holding the pointer on it.
   The Menu button itself needs a longer hold, so it does not open by accident: twice the hold time that is set
   right now for an answer, and never less than 2.6 s. The same long hold guards the buttons that a student could
   not undo by himself or that change the score record: "Click only" (it turns hover off), "Skip this problem",
   "End sheet" and, in a sheet, "Scores" (it ends the sheet). A click or a tap on them works at once. */

import { el, esc } from '../util.js';
import { settings, saveSettings, profile, saveProfile } from '../store.js';
import { arm, disarmAll, setScope } from '../access.js';
import { applySoundSetting, Snd, unlock } from '../audio.js';
import { hush } from '../speech.js';
import { running, skipNow, holdRun } from '../runner.js';

const $ = id => document.getElementById(id);
let app = null, nav = null, isOpen = false;
const LONG = () => Math.max(2600, settings().dwellMs * 2);   // the long hold, by hover only

export function initMenu(theApp, theNav) {
  app = theApp; nav = theNav;
  for (const id of ['menubtn', 'menubtn1']) {
    arm($(id), () => open(), { dwellMs: LONG, gate: false, keep: true });
  }
  /* Home: straight back to the page of sheets. What he answered so far stays in the record (not finished). By hover
     it needs the same long hold as the Teacher button, so a resting pointer does not leave the sheet by accident. */
  arm($('homebtn'), () => { if (!isOpen) nav.goHome(); }, { dwellMs: LONG, gate: false, keep: true });
}

export function open() {
  if (isOpen) return;
  isOpen = true; holdRun(true); hush(); Snd.holdStop();    // a sheet under the Menu holds still until the Menu closes
  const m = $('menu'); m.hidden = false;
  setScope(m);
  draw();
}

export function close() {
  if (!isOpen) return;
  isOpen = false;
  const m = $('menu'); disarmAll(m); m.hidden = true; m.innerHTML = '';
  setScope(null);
  holdRun(false);
}

function draw() {
  const m = $('menu'), st = settings(), who = profile(), inSheet = running();
  disarmAll(m);
  const chip = (label, on, fn, slow) => {
    const b = el('button', 'tool chip', label);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    arm(b, (node, how) => { fn(how); applySoundSetting(); draw(); }, { gate: false, dwellMs: slow ? LONG : 0 });
    return b;
  };
  const row = (title, note, ...kids) => {
    const r = el('div', 'mrow');
    r.appendChild(el('div', 'mlabel', '<b>' + esc(title) + '</b>' + (note ? '<span>' + esc(note) + '</span>' : '')));
    const k = r.appendChild(el('div', 'mchips')); kids.forEach(x => k.appendChild(x));
    return r;
  };
  const set = patch => () => saveSettings(patch);

  m.innerHTML = '';
  const box = m.appendChild(el('div', 'mbox'));
  const head = box.appendChild(el('div', 'mhead'));
  head.appendChild(el('h2', '', 'Teacher'));
  const act = (label, cls, fn, slow) => { const b = head.appendChild(el('button', 'nav ' + cls, label)); arm(b, fn, { gate: false, dwellMs: slow ? LONG : 0 }); return b; };
  if (inSheet) {
    act('Skip this problem', '', () => { close(); skipNow(); }, true);
    act('End sheet', '', () => { close(); nav.goHome(); }, true);
  }
  act('Scores', '', () => { close(); nav.openScores(); }, inSheet);
  act(inSheet ? 'Back to the sheet' : 'Close', 'next', () => close());

  const body = box.appendChild(el('div', 'mbody'));
  body.appendChild(row('Picking an answer', 'Hover: hold the pointer still on an answer. A click or tap always works too.',
    chip('Hover and click', st.hover, set({ hover: true })),
    chip('Click only', !st.hover, set({ hover: false }), true)));
  body.appendChild(row('Hold time', 'How long the pointer must stay on an answer.',
    ...[1000, 1500, 2000, 3000].map(ms => chip((ms / 1000) + ' s', st.dwellMs === ms, set({ dwellMs: ms })))));
  body.appendChild(row('Sound', '',
    chip('Sounds', st.sounds, how => { saveSettings({ sounds: !st.sounds }); if (how !== 'hover') unlock(); }),   // only a real click or tap can wake the sound
    chip('Voice', st.voice, set({ voice: !st.voice })),
    chip('Hold tone', st.hoverSound, set({ hoverSound: !st.hoverSound })),
    chip('Pointer ring', st.halo, set({ halo: !st.halo }))));
  /* what the voice says by itself (the teacher's rule of 2026-12-02: little, and the rest only when it is picked) */
  const says = st.narration === 'none' || st.narration === 'problem' ? st.narration : 'count';
  body.appendChild(row('Voice by itself', 'The count is also said on Help, in "Do it together" and in practice. Pick the question or the line at the bottom to hear it.',
    chip('Problem once, count after a miss', says === 'count', set({ narration: 'count' })),
    chip('Problem once, nothing else', says === 'problem', set({ narration: 'problem' })),
    chip('Nothing by itself', says === 'none', set({ narration: 'none' }))));
  body.appendChild(row('Help that is written in the score record', 'Count aloud gives the total, so an answer then counts as "with help".',
    chip('Count aloud', st.countAloud, set({ countAloud: !st.countAloud })),
    chip('Touch first, then answer', st.touchFirst, set({ touchFirst: !st.touchFirst }))));

  const nameRow = el('div', 'mrow');
  nameRow.appendChild(el('div', 'mlabel', '<b>Student</b><span>First name. It stays on this device only.</span>'));
  const nk = nameRow.appendChild(el('div', 'mchips'));
  const input = nk.appendChild(el('input', 'mname'));
  input.type = 'text'; input.maxLength = 24; input.value = who.name || ''; input.placeholder = 'First name';
  input.setAttribute('autocomplete', 'off'); input.setAttribute('autocapitalize', 'words');
  input.addEventListener('input', () => saveProfile({ name: input.value }));   // kept letter by letter: the Menu can be closed with no click
  body.appendChild(nameRow);
  box.appendChild(el('p', 'mfoot', 'Scores are saved on this device after every problem. Open Scores to see, share or save them.'));
}

export const menuOpen = () => isOpen;
