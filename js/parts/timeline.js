/* A timeline: clock times in order on a line, as the printed schedule sheets draw it under a problem.

     const tl = timeline(['8:00', '8:30', '9:00', '9:30']);
     flag(tl, '8:30', 'Now', 'tl-flag-a');      a flag over a time ("Now", "Start"). 'tl-flag-b' = where a hop lands
     lightTick(tl, '8:30', true, 'tl-from');    mark a time on the line ('tl-from' start, 'tl-lit' landing, 'tl-good' right)
     arc(tl, '8:30', '9:00', '+ 30 minutes');   draw one hop from a time to a later time (the words are optional)
     stepsBetween(tl, '8:30', '10:00')          -> ['9:00', '9:30', '10:00']  the stops of a walk along the line
     clearMarks(tl);                            take the hops, the landing flags and the landing marks off again

   Everything is placed in percent of the line, so the page can change size or turn and the marks stay on their
   times. A time that is not one of the labels is placed between its neighbours.
   The part has no timers: the sheet type decides how long to wait (ctx.wait), so a test can run fast.
   The timeline's own class is "tl-timeline"; everything in it is "tl-...". Styles: css/parts-time.css. */

import { el, esc } from '../engine/util.js';
import { minutes } from '../engine/words.js';

const info = new WeakMap();   // timeline element -> { labels, mins }

export function timeline(labels, o = {}) {
  const tl = el('div', 'tl-timeline' + (o.cls ? ' ' + o.cls : ''));
  info.set(tl, { labels: labels.slice(), mins: labels.map(minutes) });
  tl.appendChild(el('i', 'tl-line'));
  labels.forEach((t, k) => {
    const tick = el('span', 'tl-tick', '<i class="tl-knob"></i><b class="tl-lab">' + esc(t) + '</b>');
    tick.dataset.at = t;
    tick.style.left = place(tl, k);
    tl.appendChild(tick);
  });
  tl.setAttribute('role', 'img');
  tl.setAttribute('aria-label', 'Timeline: ' + labels.join(', '));
  return tl;
}

/* where a time sits on the line, counted in labels (2 = the third label, 2.5 = halfway to the fourth) */
function index(tl, time) {
  const { labels, mins } = info.get(tl);
  const k = labels.indexOf(time);
  if (k >= 0) return k;
  const m = minutes(time);
  for (let j = 0; j < mins.length - 1; j++) {
    if (m >= mins[j] && m <= mins[j + 1]) return j + (m - mins[j]) / ((mins[j + 1] - mins[j]) || 1);
  }
  return m < mins[0] ? -.4 : mins.length - .6;           // off the line: just past its end
}
const place = (tl, k) => ((k + .5) / info.get(tl).labels.length * 100) + '%';

/* the mark of one label (null when the time is not a label) */
export function tickAt(tl, time) {
  for (const t of tl.querySelectorAll('.tl-tick')) if (t.dataset.at === time) return t;
  return null;
}

/* a flag over a time. cls: 'tl-flag-a' (where it starts: "Now", "Start") or 'tl-flag-b' (where a hop lands) */
export function flag(tl, time, text, cls) {
  const f = el('span', 'tl-flag' + (cls ? ' ' + cls : ''), '<b>' + esc(text) + '</b><i></i>');
  f.dataset.at = time;
  f.style.left = place(tl, index(tl, time));
  tl.appendChild(f);
  return f;
}

/* mark a label on the line, or take the mark off */
export function lightTick(tl, time, on = true, cls = 'tl-lit') {
  const t = tickAt(tl, time);
  if (t) t.classList.toggle(cls, on);
  return t;
}

/* one hop from a time to a later time, drawn as an arc over the line (it wipes in from the start side) */
export function arc(tl, from, to, text) {
  const a = index(tl, from), b = index(tl, to), n = info.get(tl).labels.length;
  const hop = el('span', 'tl-arc' + (text ? ' tl-arc-worded' : ''),
    '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M 2 100 Q 50 -90 98 100" vector-effect="non-scaling-stroke"/></svg>' +
    '<i class="tl-arrow"></i>' + (text ? '<b class="tl-arc-lab">' + esc(text) + '</b>' : ''));
  hop.style.left = place(tl, Math.min(a, b));
  hop.style.width = (Math.abs(b - a) / n * 100) + '%';
  tl.appendChild(hop);
  void hop.offsetWidth;                                    // so the wipe starts from "hidden"
  hop.classList.add('tl-drawn');
  return hop;
}

/* the labels a walk passes on the way from one time to a later one, the last stop included */
export function stepsBetween(tl, from, to) {
  const { labels, mins } = info.get(tl), a = minutes(from), b = minutes(to);
  const stops = labels.filter((t, k) => mins[k] > a && mins[k] <= b);
  if (!stops.length || stops[stops.length - 1] !== to) stops.push(to);
  return stops;
}

/* take the hops, the landing flags and the landing marks off (the start flag and its mark stay) */
export function clearMarks(tl) {
  tl.querySelectorAll('.tl-arc, .tl-flag-b').forEach(x => x.remove());
  tl.querySelectorAll('.tl-tick').forEach(t => t.classList.remove('tl-lit', 'tl-good'));
}

/* a short pulse on a flag or a mark (look here) */
export function pulse(node) {
  if (!node) return;
  node.classList.remove('tl-pulse'); void node.offsetWidth; node.classList.add('tl-pulse');
}
