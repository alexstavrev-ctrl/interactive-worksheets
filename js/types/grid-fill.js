/* SHEET TYPE: grid-fill. "Look at the sample grid. Say each number. Fill in the missing numbers."
   A skip-count grid with some numbers missing (count by 5s to 50, by 10s to 120). The blanks are filled one at a
   time, in reading order, by picking one of three number cards. Every blank is one scored response.

   item:   { part: 0, step: 5, cols: 5, cells: [5, 10, null, 20, ...], answers: [15, ...] }
   sheet:  parts[item.part] = { sample: [5, 10, ... 50], cols: 5, step: 5 }   the full count, shown small on top

   The wrong cards are named mistakes: one step too far (20 where 15 goes) and counting on by ones (11 after 10).
   The sample grid is the support the printed sheet gives. The first time a part comes up, the sample is shown
   number by number (a light and a rising tone on each), while the working grid waits.
   Model (after a miss, and for Help): the numbers that lead up to the blank are counted, then the blank pulses.
   After a second miss the count goes on to the answer.
   There is no practice round at the end: a missed blank is put right on the spot.

   The voice (engine/runner.js, THE VOICE): "What number goes here?" is the problem, read once for each grid, and
   written again at the bottom for every blank. The count of the model is said by the voice, and after a second
   miss the voice says the answer as the next number of that count. The sample's first showing, "Count with me.",
   "What comes next?", "It is 15." and the number after a right pick are written or shown only. The sample grid
   can be picked to hear its whole count ("Count by 5s." and every number, each one lit as it is said), by a click
   or a tap only, never from a resting pointer; picking it again stops it. A blank that is open when a number of
   that count is said counts as "with help".
   The three cards are always in the same three places. After a right pick they rest for a moment (REST) before the
   next three are dealt, so a pointer that is still moving from that pick does not start a hold on a new card.
   "Skip this problem" in the aide's menu skips the rest of the grid; every skipped blank is written in the record. */

import { el, sleep } from '../engine/util.js';

const ASK = 'What number goes here?';
const seenParts = new WeakMap();      // one entry per run of a sheet: the parts whose sample was already shown
const REST = 300;                     // ms the cards rest after a right pick before the next three are dealt

/* the finished grid: the given numbers with the answers put into the blanks, in reading order */
function complete(item) {
  let a = 0;
  return item.cells.map(v => v == null ? item.answers[a++] : v);
}

/* three numbers for a blank: the answer and two named mistakes */
function numbersFor(answer, before, step) {
  const out = [answer];
  const add = n => { if (out.length < 3 && n > 0 && !out.includes(n)) out.push(n); };
  add(answer + step);                     // one step too far
  if (before != null) add(before + 1);    // counting on by ones
  add(answer - step);                     // the number before, again
  add(answer + 2 * step);
  add(answer + 1);
  return out;
}

/* the aide skipped a blank: the other blanks of this grid are skipped too, each one through the engine, so the
   record counts them and the problem gets its mark. (If this ever fails, the cards are there and can be picked.) */
async function skipOn(isOver) {
  let skipNow = null;
  try { ({ skipNow } = await import('../engine/runner.js')); } catch (e) { return; }
  for (let n = 0; n < 200 && !isOver(); n++) { skipNow(); await sleep(30); }
}

export default {
  id: 'grid-fill',
  name: 'Fill in a skip-count grid',
  practice: false,

  /* scored responses in one problem: its blanks */
  count(item) { return item.cells.filter(v => v == null).length; },

  /* every line this type can say for an item (the voice tool records them). The sample's numbers are the same as
     the finished grid's on these sheets; when the tool also hands over the sheet, a longer sample is covered too. */
  lines(item, sheet) {
    const part = sheet && sheet.parts && sheet.parts[item.part];
    const numbers = [...new Set([...((part && part.sample) || []), ...complete(item)])];
    return ['Count by ' + (item.step || (part && part.step) || 1) + 's.', ASK, 'Count with me.', 'What comes next?',
      ...numbers.map(String), ...item.answers.map(n => 'It is ' + n + '.')];
  },

  async run(ctx, item) {
    const part = (ctx.sheet.parts || [])[item.part] || {};
    const step = item.step || part.step || 1, cols = item.cols || part.cols || 5;
    const full = complete(item);
    const sample = part.sample && part.sample.length ? part.sample : full;
    const max = Math.max(...sample, ...full);
    const blanks = [];
    item.cells.forEach((v, k) => { if (v == null) blanks.push(k); });

    let seen = seenParts.get(ctx);
    if (!seen) seenParts.set(ctx, seen = new Set());
    const firstOfPart = !seen.has(item.part);
    seen.add(item.part);
    ctx.warm(this.lines(item, ctx.sheet));

    /* ---------- the page: sample grid (small), working grid, three cards ---------- */
    const row = (cls, tag) => {
      const r = el('div', 'gf-row ' + cls);
      r.appendChild(el('span', 'gf-tag')).textContent = tag;
      const g = r.appendChild(el('div', 'gf-grid'));
      r.appendChild(el('span', 'gf-tag'));                  // an empty twin of the tag keeps the grid in the middle
      return [r, g];
    };
    const [sampleRow, sGrid] = row('gf-samplerow', 'Sample');
    sGrid.classList.add('gf-small');
    sGrid.style.setProperty('--cols', part.cols || cols);
    const sCells = sample.map(n => sGrid.appendChild(el('span', 'gf-cell', String(n))));
    const [workRow, grid] = row('gf-workrow', item.label || '');
    grid.classList.add('gf-work');
    grid.style.setProperty('--cols', cols);
    const cells = item.cells.map(v => grid.appendChild(el('span', 'gf-cell' + (v == null ? ' gf-blank' : ''), v == null ? '' : String(v))));
    const tray = el('div', 'choices gf-cards');
    ctx.stage.append(sampleRow, workRow, tray);

    const unlight = list => list.forEach(c => c.classList.remove('gf-lit', 'gf-said'));
    /* cell n of a count lights up; the ones already said keep a soft tint */
    const light = (list, n) => { list.forEach(c => { if (c.classList.contains('gf-lit')) { c.classList.remove('gf-lit'); c.classList.add('gf-said'); } }); list[n].classList.add('gf-lit'); };
    const pulse = c => { c.classList.remove('gf-look'); void c.offsetWidth; c.classList.add('gf-look'); };
    /* a number goes into its cell */
    const put = (c, n, out) => {
      c.textContent = n; c.dataset.out = out;
      c.classList.remove('gf-blank', 'gf-ask', 'gf-look', 'gf-ghost');
      c.classList.add('gf-got');
    };
    /* three new cards, always in the same three places */
    const deal = k => {
      tray.replaceChildren();
      return ctx.order(numbersFor(full[k], k > 0 ? full[k - 1] : null, step), false, full[k]).map(n => {
        const b = tray.appendChild(el('button', 'choice big gf-card', String(n)));
        return { el: b, correct: n === full[k], label: String(n) };
      });
    };

    /* the sample, shown number by number once per part. The working grid waits, dimmed, so the look is on the
       sample. role 'text': lights and tones only (the first look at a part); 'count': the voice counts with it
       ("Do it together"). */
    const countSample = async role => {
      workRow.classList.add('gf-wait');
      try {
        await ctx.say('Count by ' + step + 's.');
        await ctx.sayEach(sample.map(String), n => { light(sCells, n); ctx.snd.hop(sample[n], max); }, 140, { role });
        await ctx.wait(350);
      } finally { unlight(sCells); workRow.classList.remove('gf-wait'); }
    };
    /* the sample can be picked to hear its count: "Count by 5s.", then every number, lit as it is said. That count
       has the missing number in it, so a blank that is open when a number of it is said counts as "with help" (the
       same as the Help button, whose count leads to the blank), and the record says "sample count heard".
       Only a click or a tap reads it (hover false): the directions tell him to look at the sample and say each
       number, so his pointer rests on it, and a resting pointer must never have the app say the count unasked. */
    ctx.hear(sGrid, ['Count by ' + step + 's.', ...sample.map(String)],
      { each: n => { if (n > 0) light(sCells, n - 1); }, end: () => unlight(sCells), help: 'sample count heard', helpFrom: 1, hover: false });
    /* the working grid, counted aloud up to the cell before blank k (the last three numbers when the way is long) */
    const countTo = async k => {
      unlight(cells);
      const at = [];
      for (let j = k > 4 ? k - 3 : 0; j < k; j++) at.push(j);
      const lead = at.map(j => cells[j]);
      if (at.length) await ctx.sayEach(at.map(j => String(full[j])), n => { light(lead, n); ctx.point(lead[n]); ctx.snd.hop(full[at[n]], max); }, 140);
      pulse(cells[k]);
    };
    /* a finished grid: a quick ripple over every cell */
    const ripple = async () => {
      for (let j = 0; j < cells.length; j++) { cells[j].classList.add('gf-wave'); ctx.snd.found(j + 1); await ctx.wait(65); }
      await ctx.wait(420);
    };

    /* ---------- the blanks, in reading order ---------- */
    /* (For the test robot only, tests/robot.mjs: it tells one response from the next by the number of things on the
       stage, and a grid has many responses on one page. So a hidden mark comes and goes with every blank.) */
    const mark = el('i', 'gf-mark');
    mark.hidden = true;
    let skipping = false, picked = -1e9;
    for (let b = 0; b < blanks.length; b++) {
      const k = blanks[b], answer = full[k], cell = cells[k], last = b === blanks.length - 1;
      const what = 'blank ' + (b + 1) + ' (' + answer + ')';
      if (b % 2) ctx.stage.appendChild(mark); else mark.remove();
      /* the new cards come in the same three places, and the pointer is still on the card just picked. They are
         dealt a moment after the pick (real time, also when the voice is off), so a pointer that is still moving
         from that pick has come to rest: the engine then waits for a new move before a hold can start. */
      const rest = REST - (performance.now() - picked);
      if (rest > 0) { await sleep(rest); await ctx.wait(0); }
      const targets = deal(k);

      if (skipping) {
        put(cell, answer, 'skip');
        let over = false;
        const asked = ctx.ask({ targets, light: true, more: !last, what }).finally(() => { over = true; });
        skipOn(() => over);
        await asked;
        continue;
      }

      cell.classList.add('gf-ask');
      const intro = b === 0 && firstOfPart;                // the sample is counted aloud before this blank
      const spec = {
        targets, light: true, more: !last, what,
        praise: String(answer),
        model: async o => {
          if (intro && o && o.guided) await countSample('count');   // "Do it together" has no look step: the sample is counted here
          await ctx.say('Count with me.', { stays: true }); await countTo(k); await ctx.say('What comes next?');   // "Count with me." stays up over the count
        },
        /* the count goes on to the answer: the voice says it as the next number, the line "It is 15." is written */
        reveal: async () => {
          await countTo(k); cell.textContent = answer; cell.classList.add('gf-ghost');
          ctx.coach('It is ' + answer + '.');
          await Promise.all([ctx.say(String(answer), { role: 'count', caption: false }), ctx.wait(900)]);
        },
        onRight: (t, out) => { picked = performance.now(); unlight(cells); put(cell, answer, out); ctx.snd.hop(answer, max); }
      };
      if (intro) spec.look = async () => { await countSample('text'); await ctx.say(ASK, { role: 'problem' }); };
      else if (b === 0) spec.say = ASK;
      else ctx.coach(ASK, '', true);                       // the question is back at the bottom for every blank (written, with no bounce)
      const got = await ctx.ask(spec);
      if (got.out === 'skip') { unlight(cells); put(cell, answer, 'skip'); skipping = true; }
    }
    if (!skipping) await ripple();
  }
};
