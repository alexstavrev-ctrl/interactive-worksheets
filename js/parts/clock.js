/* A digital clock, drawn in the page: a dark screen with the time on it, the way the printed schedule sheets
   show a clock. The digits are the same letter shapes as the times on the timeline and on the answer cards, so
   "8:30" on the clock and "8:30" on the timeline look alike and can be matched by eye.

     clock('8:30', { label: 'Now' })   a clock with a word over it
     clock(null,  { label: 'End' })    an empty clock that shows "?" until setClock() fills it
     cls: 'ck-side'  the word sits left of the screen     'ck-mid', 'ck-small'  smaller clocks (answer cards, chips)

   The clock's own class is "ck-clock". (Never the bare "ck": that is the engine's check mark in a stamp.)
   Styles: css/parts-time.css. */

import { el, esc } from '../engine/util.js';

export function clock(time, o = {}) {
  const c = el('span', 'ck-clock' + (o.cls ? ' ' + o.cls : ''));
  if (o.label) { c.dataset.label = o.label; c.appendChild(el('span', 'ck-label', esc(o.label))); }
  c.appendChild(el('span', 'ck-face', '<span class="ck-time"></span>'));
  c.setAttribute('role', 'img');
  setClock(c, time);
  return c;
}

/* show a time on a clock; null empties it again ("?") */
export function setClock(c, time) {
  const t = c.querySelector('.ck-time'), label = c.dataset.label ? c.dataset.label + ': ' : '';
  if (time == null || time === '') {
    t.textContent = '?';
    c.classList.add('ck-empty'); delete c.dataset.time;
    c.setAttribute('aria-label', label + 'not filled in yet');
    return;
  }
  const [h, m] = String(time).split(':');
  t.innerHTML = '<b>' + esc(h) + '</b><i class="ck-colon">:</i><b>' + esc(m == null ? '00' : m) + '</b>';
  c.classList.remove('ck-empty'); c.dataset.time = time;
  c.setAttribute('aria-label', label + time);
}

/* the screen of a clock: the part to hand to ctx.touchAll (it carries the hold band and the tick) */
export const clockFace = c => c.querySelector('.ck-face');

/* a short show on a clock. 'ck-pulse' = look here, 'ck-tick' = the colon blinks, 'ck-fill' = a time just landed in it */
export function pulseClock(c, cls = 'ck-pulse') {
  c.classList.remove('ck-pulse', 'ck-tick', 'ck-fill');
  void c.offsetWidth;
  c.classList.add(cls);
}
