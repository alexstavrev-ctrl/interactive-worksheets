/* The aide's menu (the student may use it too). Everything that changes how the sheets behave lives here, so the
   student's own path stays clear of settings. Every button works by a click, a tap, or by holding the pointer on it.
   The Menu button itself needs a longer hold, so it does not open by accident: twice the hold time that is set
   right now for an answer, and never less than 2.6 s. The same long hold guards the buttons that a student could
   not undo by himself or that change the score record: "Click only" (it turns hover off), "Skip this problem",
   "End sheet" and, in a sheet, "Scores" (it ends the sheet). A click or a tap on them works at once. */

import { el, esc } from '../util.js';
import { settings, saveSettings, profile, saveProfile, roster, saveRoster, clearRoster, goodName, ROSTER_MAX, ROSTER_SAYS } from '../store.js';
import { arm, disarmAll, setScope } from '../access.js';
import { applySoundSetting, Snd, unlock } from '../audio.js';
import { hush, deviceReads } from '../speech.js';
import { running, skipNow, holdRun, nowOpen } from '../runner.js';
import { TYPES } from '../../types/index.js';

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
  /* what the open sheet's type offers an adult right now (the Morning Routine's class sheet: "Fix a mark"). Such
     a tool is a dialog of its own over the page, for a tap or a click only: the Menu's own box goes, the sheet
     stays held, and nothing under the dialog can be picked until it is done. */
  const now = inSheet ? nowOpen() : null, type = now && TYPES[now.sheet.type];
  if (type && type.teacher) for (const tool of type.teacher(now.item, now.sheet)) {
    act(tool.label, 'mtool', () => {
      disarmAll(m); m.innerHTML = ''; m.hidden = true;
      setScope(tool.open(() => close()));
    });
  }
  act('Scores', '', () => { close(); nav.openScores(); }, inSheet);
  act(inSheet ? 'Back to the sheet' : 'Close', 'next', () => close());

  const body = box.appendChild(el('div', 'mbody'));
  if (now && now.sheet.teacherNote) body.appendChild(row('Sheet note', now.sheet.teacherNote));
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

  body.appendChild(row('Look first', 'How long a question stands before its answers open.',
    ...[['short', 'Short'], ['normal', 'Normal'], ['long', 'Long']].map(([v, label]) => chip(label, (st.look || 'normal') === v, set({ look: v })))));

  const nameRow = el('div', 'mrow');
  nameRow.appendChild(el('div', 'mlabel', '<b>Student</b><span>First name. It stays on this device only.</span>'));
  const nk = nameRow.appendChild(el('div', 'mchips'));
  const input = nk.appendChild(el('input', 'mname'));
  input.type = 'text'; input.maxLength = 24; input.value = who.name || ''; input.placeholder = 'First name';
  input.setAttribute('autocomplete', 'off'); input.setAttribute('autocapitalize', 'words');
  input.addEventListener('input', () => saveProfile({ name: input.value }));   // kept letter by letter: the Menu can be closed with no click
  body.appendChild(nameRow);
  body.appendChild(classBlock(st, chip, set));
  box.appendChild(el('p', 'mfoot', 'Scores are saved on this device after every problem. Open Scores to see, share or save them.'));
}

/* MY CLASS: the classmates' first names for the attendance page of the Morning Routine, each with a boy / girl
   switch (which generic portrait). They stay on this device only (their own storage key), and this is also where a
   name is fixed, a classmate added or taken off. A name is never cut: a box whose name does not fit the rule is
   marked, and nothing is kept until every box is good. Typed letter by letter, like the student's name. */
function classBlock(st, chip, set) {
  const r = roster(), box = el('div', 'mrow mclass');
  const state = el('span', 'mclass-state');
  const says = () => {
    const now = roster();
    state.textContent = now.mates.length ? 'Class list: ' + now.mates.length + ' classmate' + (now.mates.length === 1 ? '' : 's') + ', on this device only.'
      : now.refused === 'long' ? 'Class list: not set (a name in the link was too long).'
        : now.refused === 'same' ? 'Class list: not set (two names in the link were the same).'
          : now.refused === 'count' ? 'Class list: not set (the link did not have ' + ROSTER_MAX + ' classmates).' : 'Class list: not set.';
  };
  const label = box.appendChild(el('div', 'mlabel', '<b>My class</b><span>First names of the classmates, for the attendance page. Up to 10 letters; a last initial is fine: Sam T. Without a class list that page is left out.</span>'));
  label.appendChild(state);
  label.appendChild(el('span', 'mclass-voice', 'Names are read aloud: ' + (deviceReads() ? 'yes' : 'no') + ' on this iPad.'));
  const note = label.appendChild(el('span', 'mclass-note')); note.setAttribute('role', 'alert');
  const list = box.appendChild(el('div', 'mchips mclass-list'));
  const rows = Array.from({ length: ROSTER_MAX }, (_, k) => {
    const have = r.mates[k] || { name: '', girl: false };
    const line = list.appendChild(el('div', 'mclass-row'));
    const input = line.appendChild(el('input', 'mname mclass-name'));
    input.type = 'text'; input.maxLength = 14; input.value = have.name; input.placeholder = 'Classmate ' + (k + 1);
    input.setAttribute('autocomplete', 'off'); input.setAttribute('autocapitalize', 'words'); input.setAttribute('aria-label', 'Classmate ' + (k + 1) + ', first name');
    const girl = line.appendChild(el('button', 'tool chip mclass-girl'));
    const row = { input, girl: !!have.girl };
    const show = () => { girl.textContent = row.girl ? 'Girl' : 'Boy'; girl.setAttribute('aria-label', 'Portrait of classmate ' + (k + 1) + ': ' + (row.girl ? 'girl' : 'boy')); };
    show();
    girl.addEventListener('click', () => { row.girl = !row.girl; show(); keep(); });      // a tap or a click only
    input.addEventListener('input', () => keep());
    return row;
  });
  /* every change: the whole list is kept when every box is good, and nothing is kept (and nothing lost) when one is not */
  function keep() {
    const typed = rows.map(x => ({ name: x.input.value.replace(/\s+/g, ' ').trim(), girl: x.girl, x })).filter(x => x.name);
    const low = typed.map(x => x.name.toLowerCase());
    let fault = '';
    rows.forEach(x => x.input.classList.remove('bad'));
    typed.forEach((t, k) => {
      const long = !goodName(t.name), same = low.indexOf(t.name.toLowerCase()) !== k || low.lastIndexOf(t.name.toLowerCase()) !== k;
      if (long || same) { t.x.input.classList.add('bad'); fault = fault || (long ? 'long' : 'same'); }
    });
    if (fault) note.textContent = ROSTER_SAYS[fault];
    else { note.textContent = ''; if (typed.length) saveRoster(typed.map(t => ({ name: t.name, girl: t.girl }))); else clearRoster(); }
    says();
  }
  says();
  const opt = box.appendChild(el('div', 'mchips mclass-opt'));
  opt.appendChild(el('span', 'mclass-optlab', 'When he comes back to the class sheet the same day:'));
  opt.appendChild(chip('Keep his marks', !st.rollFresh, set({ rollFresh: false })));
  opt.appendChild(chip('Start fresh', !!st.rollFresh, set({ rollFresh: true })));
  return box;
}

export const menuOpen = () => isOpen;
