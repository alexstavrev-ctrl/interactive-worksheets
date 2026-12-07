/* The parts of the page every sheet shares: which screen is showing, the score strip at the top (one stamp per
   problem, the first-try count, the streak), and the coach line at the bottom (the voice's words, written out).

   The look is the Fun Friday engine's (css/ff-engine.css): the same strip, stamps, star and cheer line. */

/* global P, calm, centre, unit, burst */
import { el } from './util.js';
import { Snd } from './audio.js';

const $ = id => document.getElementById(id);

export function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  document.body.dataset.screen = id;
}

/* ---------- coach line ---------- */
/* The words sit in their own box inside the line (#coachtext), as wide as the words and no wider: that box is what
   is picked to hear the line (engine/hear.js), so the empty rest of the bottom strip never reads anything. */
export function coach(text, kind, still) {
  const c = $('coach'); if (!c) return;
  ($('coachtext') || c).textContent = text || '';
  c.className = 'coach' + (kind ? ' ' + kind : '');
  if (text && !still) { void c.offsetWidth; c.classList.add('in'); }      // still: the words change with no bounce
}

/* ---------- top strip ---------- */
export function setTop(title, sub, made) {
  $('sheetname').textContent = title || '';
  $('sheetsub').textContent = sub || '';
  $('sheetsub').hidden = !sub;
  if ($('made')) $('made').textContent = made || '';
}
export function together(on, label) { const t = $('together'); t.hidden = !on; if (label) t.textContent = label; }

/* one stamp per scored problem. States: '' (to do), 'star' (first try), 'help' (right with help),
   'fixed' (right on the second try), 'shown' (the answer had to be shown) */
let stampState = [];
export function stampsInit(n) {
  stampState = Array.from({ length: n }, () => '');
  drawStamps(-1);
}
export function stampNow(k) { drawStamps(k); }
export function stampSet(k, state) { stampState[k] = state; drawStamps(k, true); }
export const stampEl = k => $('stamps').children[k] || null;

function drawStamps(now, land) {
  const row = $('stamps'); row.innerHTML = '';
  row.classList.toggle('many', stampState.length > 10);
  row.classList.toggle('lots', stampState.length > 16);       // a long sheet (the morning routine): small dots, no numbers
  stampState.forEach((s, k) => {
    const d = el('span', 'stamp' + (s ? ' ' + s : '') + (k === now && !s ? ' now' : ''));
    if (s === 'star') { d.classList.add('done', 'art'); d.innerHTML = P('star', '★'); }
    else if (s === 'help' || s === 'fixed') d.innerHTML = '<i class="mk ck"></i>';
    else if (s === 'shown') d.innerHTML = '<i class="mk dot"></i>';
    else if (stampState.length <= 16) d.textContent = k + 1;
    if (land && k === now && s) d.classList.add('land');
    d.setAttribute('aria-label', 'Problem ' + (k + 1) + (s === 'star' ? ': right on the first try' : s === 'fixed' ? ': fixed on the second try' : s === 'help' ? ': right with help' : s === 'shown' ? ': answer shown' : ''));
    row.appendChild(d);
  });
}

/* the gold star flies from the right answer up to its stamp (the Fun Friday star flight) */
export function flyStar(from, k) {
  return new Promise(done => {
    const tgt = stampEl(k);
    if (calm || !tgt || !from || !from.animate || !from.isConnected) { done(); return; }
    const [sx, sy] = centre(from), [ex, ey] = centre(tgt), s = el('span', 'fly');
    s.innerHTML = P('star', '★'); s.style.left = sx + 'px'; s.style.top = sy + 'px'; document.body.appendChild(s);
    const an = s.animate([{ transform: 'translate(-50%,-50%) scale(.3) rotate(0deg)' },
      { transform: 'translate(-50%,calc(-50% - ' + unit() * 9 + 'px)) scale(1.6) rotate(30deg)', offset: .35 },
      { transform: 'translate(calc(-50% + ' + (ex - sx) + 'px),calc(-50% + ' + (ey - sy) + 'px)) scale(.55) rotate(360deg)' }],
      { duration: 850, easing: 'ease-in-out' });
    const fin = () => { s.remove(); Snd.star(); done(); };
    an.onfinish = fin; an.oncancel = fin;
  });
}

/* the count the student works for: right on the first try, next to the goal */
export function scoreSet(first, goal, total) {
  $('scorenum').textContent = first;
  $('scoregoal').textContent = goal ? 'Goal ' + goal : '';
  const s = $('score'); s.classList.toggle('met', !!goal && first >= goal);
  s.setAttribute('aria-label', first + ' right on the first try' + (goal ? ', goal ' + goal + ' of ' + total : ''));
}
export function scoreBump() { const s = $('score'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }

export function streakSet(n) {
  const s = $('streak');
  if (n >= 2) { s.hidden = false; s.textContent = n + ' in a row'; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }
  else s.hidden = true;
}

/* a plain warning for the top of a page, for as long as the device will not store the scores (see store.js) */
export function unsavedNote() {
  const p = el('p', 'unsaved', 'Scores could not be saved on this iPad. Use Share scores now.');
  p.setAttribute('role', 'alert');
  return p;
}

export function confettiAt(node, n) {
  if (!node || !node.isConnected) return;
  const [x, y] = centre(node); burst(x, y, n || 24);
}
