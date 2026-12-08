/* WRITING THAT CAN BE PICKED TO HEAR IT (the teacher's rule of 2026-12-02 for every interactive worksheet: the
   voice reads little by itself, and writing is read again "only if you click it").

   A piece of writing is made hearable with hearable(node, lines). It is then picked the same way as an answer: a
   click, a tap, or holding the pointer still on it for the hold time that is set in the Menu. Picking it reads it
   aloud, and nothing else happens: it is never an answer, it is never scored, and it never opens or changes
   anything. A sheet type hands its writing to the runner (ctx.hear); the runner makes it hearable while the
   student is asked to do something (a look step, the answers).

   What keeps this safe for a pointer that is hard to steer (docs/DESIGN.md, "The voice", has the sources):
   - it takes the full hold, never less, with the pointer in one place: passing over a line reads nothing, and
     neither does a pointer that moves along the words while he reads them himself;
   - nothing sounds while the hold fills (no tick, no tone): only the pointer's ring and a thin dashed frame show it;
   - one thing is read at a time: a new line, an answer that is picked or the Menu stops it at once;
   - a line that was read is not read again while the pointer rests on it, and a line that came up under the
     resting pointer is not read at all: the pointer has to leave it first;
   - picking a line while it is being read stops it (so a long reading, a whole count, can be cut short);
   - the line shows a solid frame for as long as it is being read.
   Only lines the voice has a recording for are made hearable (tools/voice_lines.mjs checks every one).
   With the voice or the sounds off in the Menu nothing is hearable: the writing is plain writing. */

import { arm } from './access.js';
import { say, hush, voiceTurn, quick } from './speech.js';
import { settings } from './store.js';

const BEAT = 120;           // ms between two lines of one reading
let turn = 0;               // every reading has a number: only the newest one may go on to its next line
const reading = new Map();  // the piece of writing that is being read right now (it shows the frame) -> its options

/* can anything be read aloud at all? (the Menu: Sounds and Voice) */
export const canHear = () => { const st = settings(); return !!(st.voice && st.sounds); };

/* a reading is over, or was cut off: its frame goes, and its own "end" is told */
function stop(node) {
  const o = reading.get(node);
  if (!o) return;
  reading.delete(node); node.classList.remove('saying');
  if (o.end) { try { o.end(); } catch (e) { /* the page it belonged to is gone */ } }
}

/* Make one piece of writing hearable. Returns a function that takes that back (and stops its reading).
   lines:  the lines to read, each one a line the voice has a recording for (a list, or a function that gives the
           list at the moment of the pick, for writing that changes)
   o.onHeard(list)   called once for every use (the runner counts the uses for the teacher)
   o.each(k)         called as line k starts (a count can light its numbers)
   o.end()           called when the reading is over or was cut off
   o.hover           false: only a click or a tap reads it (for writing the pointer follows while it is read)
   o.device          true: the lines hold a name from this device's class list: they are read by the device's own
                     voice only, never from a recorded clip (engine/speech.js) */
export function hearable(node, lines, o = {}) {
  if (!node || !canHear()) return () => {};
  node.classList.add('hear');
  const off = arm(node, () => { read(node, lines, o); }, { tone: false, quiet: true, once: true, still: true, gate: false, hover: o.hover !== false });
  return () => {
    off();
    node.classList.remove('hear');
    if (reading.has(node)) { turn++; stop(node); hush(); }
  };
}

async function read(node, lines, o) {
  if (reading.has(node)) { turn++; stop(node); hush(); return; }     // picked while it is being read: it stops
  const list = (typeof lines === 'function' ? lines() : lines || []).filter(Boolean);
  if (!list.length || !canHear()) return;
  const my = ++turn;
  for (const n of [...reading.keys()]) stop(n);
  reading.set(node, o); node.classList.add('saying');
  if (o.onHeard) o.onHeard(list);
  if (quick || settings().marks) {                  // a test link only: the robot checks what was read on a pick, and as which recorded lines
    (window.__heard = window.__heard || []).push(list.join(' '));
    (window.__heardLines = window.__heardLines || []).push(list.slice());
  }
  try {
    for (let k = 0; k < list.length; k++) {
      if (o.each) o.each(k);
      const p = say(list[k], { caption: false, role: 'picked', device: !!o.device }), mine = voiceTurn();
      await p;
      if (my !== turn || voiceTurn() !== mine) break;     // another line, an answer or the Menu took the voice: stop here
      if (k < list.length - 1 && !quick) { await new Promise(r => setTimeout(r, BEAT)); if (my !== turn || voiceTurn() !== mine) break; }
    }
  } finally {
    if (my === turn) stop(node);
  }
}
