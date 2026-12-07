/* SHEET TYPE: morning. The morning routine (Alex 12/07/2026): sign in, the calendar, the week's weather, the
   temperature on a thermometer and the morning schedule, in the order of his class slides. Each part of the sheet
   is one SCREEN: a shared picture of the day (a month calendar, a 5-day forecast, a thermometer, a schedule with the
   time now) and 3 to 5 questions about it, all on the page at once so the screen is full ("more to do in a single
   worksheet than just circling a single thing", Alex 12/07). The question being asked has a blue ring; the ones
   answered keep their answer and a check; the ones still to come wait, pale.

   Each question is one problem of the engine (one item), so every rule of the engine holds for it: the first pick
   scores, a miss shows the way, missed ones come back once as practice, the stop card between the screens.

   item kinds:
     cards   pick one of the item's own cards       { kind:'cards', ask, choices:[{text, picture?}], answer }
     panel   pick a thing in the screen's picture    { kind:'panel', ask, answer: '7' (a date) | 'Tue' (a day) | 'Reading' (a card) }
     match   one day of the "match each day" row     { kind:'match', group:'match', ask, day:'Mon', choices:[71,73,76], answer:71 }
     order   one place in the "coldest to warmest" row (Alex's card 12/07): the day is picked in the forecast
             { kind:'order', group:'order', ask, slot:0, answer:71 }   answer = the high this place takes; a day
             with that high that is not in the row yet is right, so days with the same high go in either order
   every item: way (the line written when the way is shown), point (what the way points at: 'col:Mon', 'day:Tue',
   'date:7', 'card:Weather', 'tick:70', 'clock'), group (items of one group share one question box).

   The student's own name: a card text "{name}" is the name saved on this device (never a name in the data: the
   public files hold no student names).

   The voice: the question (ask) is the problem, read once. Everything else is written only; the cards are never
   read aloud. */

import { el, esc } from '../engine/util.js';
import { picture } from '../parts/picture.js';
import { profile } from '../engine/store.js';

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const answered = new WeakMap();          // per run: item id -> what was picked right (kept for the boxes of the screen)
const shown = ctx => { if (!answered.has(ctx)) answered.set(ctx, new Map()); return answered.get(ctx); };
const myName = () => (profile().name || 'Me').trim() || 'Me';
const cardText = t => String(t).replace('{name}', myName());
const deg = v => v + '°';

/* ---------- the shared pictures of the screens ---------- */
function calendar(m) {
  const box = el('div', 'mr-panel mr-cal');
  box.appendChild(el('div', 'mr-ptitle', esc(m.month.name)));
  const grid = box.appendChild(el('div', 'mr-calgrid'));
  WEEK.forEach(d => { const h = grid.appendChild(el('b', 'mr-wd', d)); h.dataset.k = 'col:' + d; });
  for (let i = 0; i < m.month.start; i++) grid.appendChild(el('span', 'mr-blank'));
  for (let d = 1; d <= m.month.days; d++) { const c = grid.appendChild(el('button', 'mr-date', String(d))); c.dataset.k = 'date:' + d; }
  return box;
}
function forecast(m) {
  const box = el('div', 'mr-panel mr-fc');
  m.forecast.forEach((f, i) => {
    const c = box.appendChild(el('button', 'mr-day' + (i === 0 ? ' mr-today' : '')));
    c.dataset.k = 'day:' + f.day;
    c.appendChild(el('span', 'mr-dname', f.day));
    c.appendChild(picture(f.picture, 'mr-wpic'));
    c.appendChild(el('span', 'mr-temp', deg(f.temp)));
    c.appendChild(el('span', 'mr-dsub', i === 0 ? 'TODAY' : esc(f.weather)));
    c.setAttribute('aria-label', f.day + ', ' + f.weather + ', ' + f.temp + ' degrees');
  });
  return box;
}
function thermometer(m) {
  const t = m.thermo, box = el('div', 'mr-panel mr-th');
  const y = v => 100 - v;                              // % from the top of the scale (0 to 100 degrees)
  const tube = box.appendChild(el('div', 'mr-tube'));
  (t.bands || []).forEach(b => { const n = tube.appendChild(el('i', 'mr-band')); n.style.top = y(b.to) + '%'; n.style.height = (b.to - b.from) + '%'; n.style.background = b.color; });
  const mer = tube.appendChild(el('i', 'mr-mer')); mer.style.top = y(t.value) + '%';
  box.appendChild(el('i', 'mr-bulb'));
  const scale = box.appendChild(el('div', 'mr-scale'));
  for (let v = 0; v <= 100; v += 5) {
    const k = scale.appendChild(el('span', 'mr-tick' + (v % 10 ? ' mr-minor' : ''), v % 10 ? '' : '<b>' + v + '</b>'));
    k.style.top = y(v) + '%'; k.dataset.k = 'tick:' + v;
  }
  return box;
}
function schedule(m) {
  const s = m.schedule, box = el('div', 'mr-panel mr-sched');
  const now = box.appendChild(el('div', 'mr-now'));
  now.dataset.k = 'clock';
  now.appendChild(el('span', 'mr-nowlab', 'The time now'));
  now.appendChild(el('span', 'mr-digital', esc(s.now)));
  const row = box.appendChild(el('div', 'mr-cards'));
  s.cards.forEach(c => {
    const b = row.appendChild(el('button', 'mr-act'));
    b.dataset.k = 'card:' + c.name;
    b.appendChild(picture(c.picture, 'mr-apic'));
    b.appendChild(el('span', 'mr-aname', esc(c.name)));
    b.appendChild(el('span', 'mr-atime', esc(c.time)));
    b.setAttribute('aria-label', c.name + ' at ' + c.time);
  });
  return box;
}
const PANELS = { calendar, forecast, thermometer, schedule };

/* ---------- the questions of the screen ---------- */
function groupsOf(items) {
  const out = [];
  for (const it of items) {
    const g = it.group || it.id, last = out[out.length - 1];
    if (last && last.g === g) last.items.push(it); else out.push({ g, items: [it] });
  }
  return out;
}

export default {
  id: 'morning',
  name: 'Morning routine: sign in, calendar, weather, temperature, schedule',
  practice: true,

  lines(item) { return [item.ask, item.way].filter(Boolean); },

  async run(ctx, item) {
    const sheet = ctx.sheet, m = sheet.morning, part = sheet.parts[item.part || 0];
    const mine = sheet.items.filter(i => (i.part || 0) === (item.part || 0));
    const done = shown(ctx);

    const page = el('div', 'mr-page mr-' + part.screen);
    const panel = PANELS[part.screen](m);
    const qs = el('div', 'mr-qs');
    page.append(panel, qs);
    ctx.stage.appendChild(page);
    const find = k => k && page.querySelector('[data-k="' + CSS.escape(k) + '"]');

    let targets = [], askBox = null;
    groupsOf(mine).forEach((g, gi) => {
      const here = g.items.includes(item);
      const allDone = g.items.every(i => done.has(i.id));
      const box = qs.appendChild(el('div', 'mr-q' + (here ? ' on' : allDone ? ' done' : ' wait') + (['match', 'order'].includes(g.items[0].kind) || (g.items[0].kind === 'panel' && part.screen === 'forecast') ? ' mr-wide' : '')));
      box.appendChild(el('span', 'mr-n', allDone && !here ? '✓' : String(gi + 1)));
      const first = g.items[0];
      const ask = box.appendChild(el('p', 'mr-ask', esc(first.kind === 'match' || first.kind === 'order' ? first.groupAsk || first.ask : first.ask)));
      if (here) { askBox = box; ctx.hear(ask, [item.ask]); }

      if (first.kind === 'match') {
        const row = box.appendChild(el('div', 'mr-match'));
        g.items.forEach(it => {
          const col = row.appendChild(el('div', 'mr-mcol' + (it === item ? ' mr-mnow' : '')));
          col.appendChild(el('span', 'mr-mday', esc(it.day)));
          col.appendChild(el('span', 'mr-mslot' + (done.has(it.id) ? ' filled' : ''), done.has(it.id) ? deg(done.get(it.id)) : '?'));
        });
        if (here) {
          const tiles = box.appendChild(el('div', 'mr-choices mr-tiles'));
          targets = ctx.order(item.choices, true, v => v === item.answer).map(v => {
            const b = tiles.appendChild(el('button', 'choice mr-card mr-tile', deg(v)));
            return { el: b, correct: v === item.answer, label: deg(v), v };
          });
        }
        return;
      }
      if (first.kind === 'order') {
        box.appendChild(el('p', 'mr-hint', esc(here ? item.ask + ' ' + (item.hint || '') : first.hint || '')));
        const row = box.appendChild(el('div', 'mr-match mr-order'));
        g.items.forEach((it, k) => {
          const col = row.appendChild(el('div', 'mr-mcol' + (it === item ? ' mr-mnow' : '')));
          col.appendChild(el('span', 'mr-mday mr-olab', k === 0 ? 'coldest' : k === g.items.length - 1 ? 'warmest' : '&nbsp;'));
          const d = done.get(it.id);
          col.appendChild(el('span', 'mr-mslot' + (d ? ' filled' : ''), d ? esc(d) : '?'));
        });
        if (here) {
          const placed = new Set(g.items.filter(it => it.slot < item.slot).map(it => done.get(it.id)).filter(Boolean));
          targets = [...panel.querySelectorAll('button[data-k^="day:"]')].map(n => {
            const day = n.dataset.k.slice(4), f = m.forecast.find(x => x.day === day);
            if (placed.has(day)) n.classList.add('mr-placed');
            /* the coldest day not yet in the row (the same as item.answer unless the aide skipped a place) */
            const left = m.forecast.filter(x => !placed.has(x.day)).map(x => x.temp);
            return { el: n, correct: !placed.has(day) && f.temp === Math.min(...left), label: day, day };
          });
        }
        return;
      }
      if (first.kind === 'cards') {
        const row = box.appendChild(el('div', 'mr-choices'));
        const list = here ? ctx.order(first.choices, false, c => c.text === first.answer) : first.choices;
        list.forEach(c => {
          const b = row.appendChild(el(here ? 'button' : 'div', 'choice mr-card' + (c.picture ? ' mr-haspic' : '')));
          if (c.picture) b.appendChild(picture(c.picture, 'mr-cpic'));
          b.appendChild(el('span', 'mr-ctext', esc(cardText(c.text))));
          if (!here && done.has(first.id) && c.text === first.answer) b.classList.add('mr-was');
          if (here) targets.push({ el: b, correct: c.text === first.answer, label: cardText(c.text), c });
        });
        return;
      }
      /* panel: the answer is picked in the screen's picture */
      /* an answered panel question shows its answer in its own box, never a mark on the shared picture: a mark
         there would point at an answer of a later question (Astra's check 12/07) */
      if (done.has(first.id) && !here) { box.appendChild(el('p', 'mr-hint mr-got', '✓ ' + esc(String(first.answer)))); return; }
      box.appendChild(el('p', 'mr-hint', esc(first.hint || 'Pick it in the ' + ({ calendar: 'calendar', forecast: 'forecast', schedule: 'schedule', thermometer: 'thermometer' })[part.screen] + '.')));
      if (here) {
        targets = [...panel.querySelectorAll('button[data-k]')].map(n => ({ el: n, correct: n.dataset.k === answerKey(first), label: n.textContent }));
      }
    });
    /* the panel's things are only picks while a panel question is asked */
    if (item.kind !== 'panel' && item.kind !== 'order') panel.querySelectorAll('button[data-k]').forEach(n => { n.tabIndex = -1; n.classList.add('mr-still'); });

    await ctx.ask({
      targets,
      say: item.ask,
      sayAlways: true,                          // the directions do not say the question: it is read too
      model: async () => {
        const p = item.kind === 'order' ? (targets.find(t => t.correct) || {}).el : find(item.point);
        if (p) { p.classList.remove('mr-pulse'); void p.offsetWidth; p.classList.add('mr-pulse'); ctx.point(p); }
        if (item.way) await ctx.say(item.way);
      },
      /* only a right pick fills its box (a problem the aide skipped stays open). A problem met again in practice
         keeps the answer already in its box: in the coldest-to-warmest row a new pick of a tied day would put that
         day in the row twice */
      onRight: t => {
        if (askBox) askBox.classList.add('mr-good');
        if (!done.has(item.id)) done.set(item.id, item.kind === 'order' ? t.day : item.answer);
      },
      praise: item.praise
    });
  }
};

function answerKey(it) {
  const a = String(it.answer);
  if (/^\d+$/.test(a)) return 'date:' + a;
  if (WEEK.includes(a)) return 'day:' + a;
  return 'card:' + a;
}
