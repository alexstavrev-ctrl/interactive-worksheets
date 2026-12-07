/* SHEET TYPE: morning. The morning routine (Alex 12/07/2026): sign in, the calendar, the week's weather, the
   temperature on a thermometer and the morning schedule, in the order of his class slides.

   Each part of the sheet is one PAGE: a picture of the day (a month calendar, a 5-day forecast, a thermometer, a
   schedule with a clock) and 3 to 5 questions about it. THE PICTURE STAYS, THE QUESTIONS TAKE TURNS (Alex 12/07:
   "calendar can stay on one side, and then you can have 1 or 2 questions on the other side ... the new questions
   can come in ... and the old ones could disappear"). On the screen at any moment:
     the picture   it never moves and is not drawn again between the questions of its page
     the OPEN card the one question being asked, with its big answer boxes (a thick ring, a filled number)
     the NEXT card the question after it, closed: its words only, no boxes, nothing to pick, never read aloud
                   (a dashed edge and the word "Next"); on the last question it says so instead
   The open card is as tall as the tallest card of its page, so the Next card never moves.

   Each question is one problem of the engine (one item), so every rule of the engine holds for it: the first pick
   scores, a miss shows the way, missed ones come back once as practice, the stop card between the pages. The
   number on the open card is the number of its stamp at the top (the stamps are the open page's: sheet.stampsByPart).

   SIZES: one unit for the page, --m, taken from the real size of the stage (measured here, again on every change
   of size: Safari's bars, full screen, turning the iPad), so a page always fits its place and nothing scrolls.
   Styles and the design boxes: css/types/morning.css.

   item kinds:
     cards   pick one of the item's own cards       { kind:'cards', ask, choices:[{text, picture?}], answer }
     panel   pick a thing in the page's picture      { kind:'panel', ask, answer: '7' (a date) | 'Tue' (a day) | 'Reading' (a card) }
     match   one day of the "match each day" row     { kind:'match', group:'match', ask, day:'Mon', choices:[71,73,76], answer:71 }
     order   one place in the "coldest to warmest" row (Alex's card 12/07): the day is picked in the forecast
             { kind:'order', group:'order', ask, slot:0, answer:71 }   answer = the high this place takes; a day
             with that high that is not in the row yet is right, so days with the same high go in either order
   every item: way (the line written when the way is shown), point (what the way points at: 'col:Mon', 'day:Tue',
   'date:7', 'card:Weather', 'tick:70', 'clock'), group (items of one group share one question card), preview (the
   words the Next card shows for it, where its own question would give the open one's answer away: "When does
   Reading start?" under "What comes next?"). A Next line that holds the open answer is never shown: a plain
   "One more question about the schedule." stands there instead.

   The student's own name: a card text "{name}" is the first name saved on this device, "{fullname}" the first and
   last name (the link's &l=, Alex's card 12/07: he signs in with his full name) (never a name in the data: the
   public files hold no student names).

   The voice: the question (ask) is the problem, read once. Everything else is written only; the cards are never
   read aloud, and neither is the Next card. */

import { el, esc } from '../engine/util.js';
import { picture } from '../parts/picture.js';
import { profile } from '../engine/store.js';

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const answered = new WeakMap();          // per run: item id -> what was picked right (kept for the boxes of the screen)
const shown = ctx => { if (!answered.has(ctx)) answered.set(ctx, new Map()); return answered.get(ctx); };
const myName = () => (profile().name || 'Me').trim() || 'Me';
const fullName = () => { const p = profile(); return (myName() + ' ' + (p.last || '')).trim(); };
const cardText = t => String(t).replace('{fullname}', fullName()).replace('{name}', myName());
const deg = v => v + '°';

/* ---------- the shared pictures of the screens ---------- */
function calendar(m) {
  const box = el('div', 'mr-panel mr-cal');
  box.appendChild(el('div', 'mr-ptitle', esc(m.month.name)));
  const grid = box.appendChild(el('div', 'mr-calgrid'));
  grid.style.setProperty('--weeks', Math.ceil((m.month.start + m.month.days) / 7));     // 5 weeks, or 6: the dates share the height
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
/* The thermometer, 0 to 100 by 10s: a drawing (thermoArt, at the foot of this file) in a box of its own shape,
   1 wide and 3 tall, so it is never stretched. Nothing in it is told by colour (Alex's student did not pass a
   colour screening): the line is the only filled thing in the tube, and a dark arrow-tab sits on its top and
   points at the scale, so "the top of the line" is a shape. No coloured bands: a band that ends at the
   temperature would give the answer away.
   Over each mark of the scale lies a see-through place (data-k "tick:70") for the way to point at; it is put in
   parts of the drawing's own box (a mark for v degrees is at 720 - 6v of 900), so it stays on its mark at every size. */
function thermometer(m) {
  const t = m.thermo, box = el('div', 'mr-panel mr-th');
  const y = v => 720 - 6 * Math.max(0, Math.min(100, Number(v) || 0));
  const art = box.appendChild(el('div', 'mr-thart', thermoArt(y(t.value))));
  for (let v = 0; v <= 100; v += 5) {
    const k = art.appendChild(el('span', 'mr-tick' + (v % 10 ? ' mr-minor' : '')));
    k.style.top = (y(v) / 9).toFixed(3) + '%'; k.dataset.k = 'tick:' + v;
  }
  box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'A thermometer from 0 to 100 degrees');
  return box;
}
/* The clock of the schedule: an analog face (his goal names "an analog clock showing the current time"), a
   drawing (clockArt, at the foot of this file). The hands are told apart by shape: the hour hand short and broad,
   the minute hand long and thin. */
function analog(time) {
  const [h, mi] = String(time).split(':').map(Number);
  return clockArt(((h % 12) * 30 + (mi || 0) * .5).toFixed(1), ((mi || 0) * 6).toFixed(1));
}
function schedule(m) {
  const s = m.schedule, box = el('div', 'mr-panel mr-sched');
  const now = box.appendChild(el('div', 'mr-now'));
  now.dataset.k = 'clock';
  now.appendChild(el('span', 'mr-nowlab', 'The time now'));
  now.insertAdjacentHTML('beforeend', analog(s.now));
  now.setAttribute('role', 'img'); now.setAttribute('aria-label', 'The time now: ' + s.now);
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
/* the TV weather report (from the paper packets Alex liked, 12/07): the real week's days and highs in a TV frame,
   and the reporter's numbered lines under it (lows too) */
function tvDays(days, opts) {
  const tv = el('div', 'mr-panel mr-tv');
  const head = tv.appendChild(el('div', 'mr-tvhead'));
  if (opts.pretend) head.appendChild(el('span', 'mr-pretend', 'PRETEND WEEK - not the real weather'));
  head.appendChild(el('span', 'mr-tvtitle', 'WEATHER REPORT'));
  const row = tv.appendChild(el('div', 'mr-fc mr-tvdays'));
  days.forEach((f, i) => {
    const c = row.appendChild(el('button', 'mr-day' + (opts.today && i === 0 ? ' mr-today' : '')));
    c.dataset.k = 'day:' + f.day;
    c.appendChild(el('span', 'mr-dname', f.day));
    c.appendChild(picture(f.picture, 'mr-wpic'));
    if (f.temp != null) c.appendChild(el('span', 'mr-temp', deg(f.temp)));
    c.appendChild(el('span', 'mr-dsub', esc(f.weather)));
    c.setAttribute('aria-label', f.day + ', ' + f.weather + (f.temp != null ? ', ' + f.temp + ' degrees' : ''));
  });
  return tv;
}
function report(m) {
  const box = el('div', 'mr-rep');
  box.appendChild(tvDays(m.forecast, { today: true }));
  const lines = box.appendChild(el('ol', 'mr-lines'));
  m.report.forEach(t => lines.appendChild(el('li', '', esc(t))));
  return box;
}
function pretend(m) { return tvDays(m.pretend, { pretend: true }); }
const PANELS = { calendar, forecast, thermometer, schedule, report, pretend };

/* a small thermometer drawn on a card ("Which thermometer shows 71?"): the scale from..to, the red line at value */
function miniThermo(t) {
  const b = el('span', 'mr-mini');
  const tube = b.appendChild(el('span', 'mr-mtube'));
  const pct = v => (v - t.from) / (t.to - t.from) * 100;
  const mer = tube.appendChild(el('i', 'mr-mmer')); mer.style.height = pct(t.value) + '%';
  const sc = b.appendChild(el('span', 'mr-mscale'));
  for (let v = t.from; v <= t.to; v += (t.step || 1)) {
    const k = sc.appendChild(el('span', 'mr-mtick' + ((v - t.from) % (t.label || 5) ? ' mr-minor' : ''), (v - t.from) % (t.label || 5) ? '' : '<b>' + v + '</b>'));
    k.style.bottom = pct(v) + '%';
  }
  b.appendChild(el('i', 'mr-mbulb'));
  return b;
}

/* ---------- the questions of the screen ---------- */
function groupsOf(items) {
  const out = [];
  for (const it of items) {
    const g = it.group || it.id, last = out[out.length - 1];
    if (last && last.g === g) last.items.push(it); else out.push({ g, items: [it] });
  }
  return out;
}

/* ---------- the size of the page ---------- */
/* The page has its own unit, --m: the smaller of stage width / design width and stage height / design height, from
   the stage's REAL size, so the page always fits its place. A page taller than wide (the iPad upright) is "mr-tall":
   its picture goes on top and its design box is the upright one. Where the stage is taller than the design needs
   (the iPad in full screen), --v (1 to 1.25) lets the tall things grow into the room: the dates, the pictures, the
   answer boxes, the thermometer. Measured again whenever the stage changes its size (Safari's bars come and go,
   full screen, the iPad is turned): the page is sized again, nothing is drawn again. */
const BOX = { wide: [172, 84], tall: [100, 118] };       // design width and height in m (css/types/morning.css is drawn to them)
const watched = new WeakSet();
function fit(stage) {
  const size = () => {
    const page = stage.querySelector('.mr-page'), w = stage.clientWidth, h = stage.clientHeight;
    if (!page || !w || !h) return;
    const tall = h > w * .95, [dw, dh] = tall ? BOX.tall : BOX.wide;
    const m = Math.min(w / dw, h / dh);
    page.classList.toggle('mr-tall', tall);
    page.style.setProperty('--m', m.toFixed(3) + 'px');
    page.style.setProperty('--v', Math.max(1, Math.min(1.25, h / (m * dh))).toFixed(3));
  };
  size();
  if (watched.has(stage)) return;
  watched.add(stage);
  if (window.ResizeObserver) new ResizeObserver(size).observe(stage);
  addEventListener('resize', size);
  addEventListener('orientationchange', () => setTimeout(size, 80));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', size);
}

/* the picture of the open page is kept from question to question (it must not blink or move): what the last
   question left on its things is taken off */
const kept = new WeakMap();              // per run: { part, panel }
const LEFT = ['tgt', 'locked', 'live', 'yes', 'no', 'soft', 'show', 'rest', 'guide', 'pale', 'dwelling', 'prs', 'sprg', 'mr-pulse', 'mr-placed', 'mr-still'];
function panelFor(ctx, pk, screen, m) {
  let k = kept.get(ctx), fresh = false;
  if (!k || k.part !== pk) { k = { part: pk, panel: PANELS[screen](m) }; kept.set(ctx, k); fresh = true; }
  k.panel.querySelectorAll('[data-k]').forEach(n => { n.classList.remove(...LEFT); delete n.dataset.t; n.removeAttribute('tabindex'); n.style.removeProperty('--i'); });
  return { panel: k.panel, fresh };
}

/* ---------- the Next card ---------- */
const DAYS = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
const ABOUT = { calendar: 'the calendar', forecast: 'the weather', report: 'the weather', pretend: 'the weather', thermometer: 'the temperature', schedule: 'the schedule' };
/* does this writing hold the answer of one of these questions, or one of their cards (as a whole word)? */
export function givesAway(text, items) {
  const t = ' ' + String(text).toLowerCase().replace(/[^a-z0-9:]+/g, ' ') + ' ';
  return items.some(it => {
    /* the answer, and every card of the open question: a wrong card's words under it would pull him to that card */
    const a = String(it.answer), list = [a, DAYS[a] || '', ...(it.kind === 'cards' ? it.choices.map(c => String(c.text)) : [])];
    return list.some(w => { w = w.toLowerCase().replace(/[^a-z0-9:{}]+/g, ' ').trim(); return w && !w.includes('{') && t.includes(' ' + w + ' '); });
  });
}
function nextWords(next, open, screen) {
  const first = next.items[0], words = first.preview || first.groupAsk || first.ask;
  return givesAway(words, open.items) ? 'One more question about ' + (ABOUT[screen] || 'the picture') + '.' : words;
}

export default {
  id: 'morning',
  name: 'Morning routine: sign in, calendar, weather, temperature, schedule',
  practice: true,

  lines(item) { return [item.ask, item.way].filter(Boolean); },

  async run(ctx, item) {
    const sheet = ctx.sheet, m = sheet.morning, pk = item.part || 0, part = sheet.parts[pk];
    const mine = sheet.items.filter(i => (i.part || 0) === pk);
    const done = shown(ctx);
    const groups = groupsOf(mine), gi = groups.findIndex(g => g.items.includes(item));
    const WHERE = { calendar: 'calendar', forecast: 'forecast', report: 'weather report', pretend: 'weather report', schedule: 'schedule', thermometer: 'thermometer' }[part.screen];

    const page = el('div', 'mr-page mr-' + part.screen);
    const { panel, fresh } = panelFor(ctx, pk, part.screen, m);
    if (fresh) page.classList.add('mr-new');
    const side = el('div', 'mr-side');
    page.append(panel, side);
    const find = k => k && page.querySelector('[data-k="' + CSS.escape(k) + '"]');

    /* one question card. live: the open one (its answers can be picked). Not live: a card nobody sees, only there
       so that the open card's place is as tall as the tallest card of the page */
    const card = (g, it, live) => {
      const first = g.items[0], kind = first.kind;
      const box = el('div', (live ? 'mr-q on' : 'mr-ghost') + ' mr-k-' + kind);
      if (!live) box.setAttribute('aria-hidden', 'true');
      const head = box.appendChild(el('div', 'mr-head'));
      head.appendChild(el('span', 'mr-n', String(mine.indexOf(it) + 1)));
      const words = head.appendChild(el('div', 'mr-words'));
      if (first.groupAsk) words.appendChild(el('p', 'mr-kicker', esc(first.groupAsk)));
      const ask = words.appendChild(el('p', 'mr-ask', esc(it.ask)));
      const body = box.appendChild(el('div', 'mr-body'));
      let targets = [];

      if (kind === 'match') {
        const row = body.appendChild(el('div', 'mr-match'));
        g.items.forEach(x => {
          const col = row.appendChild(el('div', 'mr-mcol' + (x === it ? ' mr-mnow' : '')));
          col.appendChild(el('span', 'mr-mday', esc(x.day)));
          const slot = col.appendChild(el('span', 'mr-mslot' + (done.has(x.id) ? ' filled' : ''), done.has(x.id) ? '' : '?'));
          if (done.has(x.id)) fillTile(slot, x, done.get(x.id));
        });
        /* tiles: numbers (a temperature) or a word with its picture (the pretend week's weather) */
        const tiles = body.appendChild(el('div', 'mr-choices mr-tiles' + (typeof it.choices[0] === 'object' ? ' mr-ptiles' : '')));
        const key = v => typeof v === 'object' ? v.text : v;
        const list = live ? ctx.order(it.choices, true, v => key(v) === it.answer) : it.choices;
        list.forEach(v => {
          const b = tiles.appendChild(el(live ? 'button' : 'div', 'choice mr-card mr-tile'));
          fillTile(b, it, key(v));
          if (live) targets.push({ el: b, correct: key(v) === it.answer, label: typeof v === 'object' ? v.text : deg(v), v });
        });
      } else if (kind === 'order') {
        const row = body.appendChild(el('div', 'mr-match mr-order'));
        g.items.forEach((x, k) => {
          const col = row.appendChild(el('div', 'mr-mcol' + (x === it ? ' mr-mnow' : '')));
          col.appendChild(el('span', 'mr-mday mr-olab', k === 0 ? 'coldest' : k === g.items.length - 1 ? 'warmest' : '&nbsp;'));
          const d = done.get(x.id);
          col.appendChild(el('span', 'mr-mslot' + (d ? ' filled' : ''), d ? esc(d) : '?'));
        });
        head.appendChild(pickHint(it.hint || first.hint || 'Pick the day in the ' + WHERE + '.'));     // beside the question, where there is room
        if (live) {
          const placed = new Set(g.items.filter(x => x.slot < it.slot).map(x => done.get(x.id)).filter(Boolean));
          targets = [...panel.querySelectorAll('button[data-k^="day:"]')].map(n => {
            const day = n.dataset.k.slice(4), f = m.forecast.find(x => x.day === day);
            if (placed.has(day)) n.classList.add('mr-placed');
            /* the coldest day not yet in the row (the same as item.answer unless the aide skipped a place) */
            const left = m.forecast.filter(x => !placed.has(x.day)).map(x => x.temp);
            return { el: n, correct: !placed.has(day) && f.temp === Math.min(...left), label: day, day };
          });
        }
      } else if (kind === 'cards') {
        /* "Check this card" (the reporter's card with a mistake, from the paper packets) */
        if (first.check) { const c = body.appendChild(el('div', 'mr-check')); c.appendChild(el('span', 'mr-checklab', 'CHECK THIS CARD')); c.appendChild(el('span', 'mr-checktext', esc(first.check))); }
        const row = body.appendChild(el('div', 'mr-choices' + (first.choices.some(c => c.picture || c.thermo) ? ' mr-pics' : '')));
        const list = live ? ctx.order(first.choices, false, c => c.text === first.answer) : first.choices;
        list.forEach(c => {
          const b = row.appendChild(el(live ? 'button' : 'div', 'choice mr-card' + (c.picture ? ' mr-haspic' : '')));
          if (c.picture) b.appendChild(picture(c.picture, 'mr-cpic'));
          if (c.thermo) b.appendChild(miniThermo(c.thermo));
          if (!c.thermo) b.appendChild(el('span', 'mr-ctext', rangeText(cardText(c.text))));   // a thermometer card shows no number: he reads the thermometer
          if (live) targets.push({ el: b, correct: c.text === first.answer, label: cardText(c.text), c });
        });
      } else {
        /* panel: the answer is picked in the page's picture */
        body.appendChild(pickHint(first.hint || 'Pick it in the ' + WHERE + '.'));
        if (live) targets = [...panel.querySelectorAll('button[data-k]')].map(n => ({ el: n, correct: n.dataset.k === answerKey(first), label: n.textContent }));
      }
      return { box, ask, targets };
    };

    /* the open card, in a place as tall as the tallest card of this page */
    const place = side.appendChild(el('div', 'mr-open'));
    const open = card(groups[gi], item, true);
    place.appendChild(open.box);
    mine.forEach(it => { if (it !== item) place.appendChild(card(groups.find(g => g.items.includes(it)), it, false).box); });
    /* heard only by a tap (hover: false): a new card opens right under the pointer still resting where "Start" or
       "Go on" was, and a hover would read the problem a second time by itself (review 12/07) */
    ctx.hear(open.ask, [item.ask], { hover: false });
    const targets = open.targets;

    /* the Next card: words only. Nothing in it can be picked, held, focused or heard */
    const after = groups[gi + 1];
    const next = side.appendChild(el('div', 'mr-q next' + (after ? '' : ' mr-last')));
    next.setAttribute('aria-hidden', 'true');
    if (after) next.appendChild(el('span', 'mr-nextlab', 'Next'));
    next.appendChild(el('p', 'mr-nextask', esc(after ? nextWords(after, groups[gi], part.screen) : 'Last question on this page.')));

    /* the picture's things are only picks while the answer is picked in the picture: then it has the ring too */
    if (item.kind === 'panel' || item.kind === 'order') page.classList.add('mr-inpic');
    else panel.querySelectorAll('button[data-k]').forEach(n => { n.tabIndex = -1; n.classList.add('mr-still'); });

    ctx.stage.appendChild(page);
    fit(ctx.stage);

    await ctx.ask({
      targets,
      say: item.ask,
      sayAlways: true,                          // the directions do not say the question: it is read too
      onPage: true,                             // the question stands in its card: it is not written again at the bottom
      model: async () => {
        const p = item.kind === 'order' ? (targets.find(t => t.correct) || {}).el : find(item.point);
        if (p) { p.classList.remove('mr-pulse'); void p.offsetWidth; p.classList.add('mr-pulse'); ctx.point(p); }
        if (item.way) await ctx.say(item.way);
      },
      /* only a right pick fills its place (a problem the aide skipped stays open). A problem met again in practice
         keeps the answer already in its place: in the coldest-to-warmest row a new pick of a tied day would put
         that day in the row twice */
      onRight: t => {
        open.box.classList.add('mr-good');
        if (!done.has(item.id)) done.set(item.id, item.kind === 'order' ? t.day : item.answer);
      },
      praise: item.praise
    });
  }
};

/* "Pick it in the calendar.": an arrow that points at the picture (to the side, or up when the picture is on
   top) and the words */
function pickHint(text) {
  const h = el('p', 'mr-hint mr-go');
  h.appendChild(el('i', 'mr-arrow'));
  h.appendChild(el('span', '', esc(text)));
  return h;
}

/* the words of a card. "between 70 and 80" is set in two lines, the numbers the bigger one: the same words, in
   the same order */
function rangeText(text) {
  const r = /^(between) (.+)$/.exec(text);
  return r ? '<span class="mr-rlead">' + esc(r[1]) + '</span> <span class="mr-rval">' + esc(r[2]) + '</span>' : esc(text);
}

/* what a match tile or a filled slot shows: a temperature, or a weather word with its picture */
function fillTile(node, it, v) {
  const c = (it.choices || []).find(x => typeof x === 'object' && x.text === v);
  if (c && c.picture) node.appendChild(picture(c.picture, 'mr-cpic'));
  node.appendChild(el('span', 'mr-ctext', c ? esc(c.text) : deg(v)));
}

function answerKey(it) {
  const a = String(it.answer);
  if (/^\d+$/.test(a)) return 'date:' + a;
  if (WEEK.includes(a)) return 'day:' + a;
  return 'card:' + a;
}


/* ---------- the drawn thermometer and clock (Astra's pencil drawings, 12/07/2026) ----------
   Both are whole SVG drawings with the numerals as outlines (no font is loaded for them), kept here as text so
   that nothing is fetched. Their ids begin with mrt- and mrc- so the two never meet on one page.
   thermoArt(y): y = 720 - 6 * degrees, in the drawing's own 300 x 900 box. Two things move with it: the window
   the red line is seen through, and the dark arrow-tab on its top.
   clockArt(hour, minute): the angles of the two hands, both turned around the middle (100, 100). */
const thermoArt = y => `<svg class="mr-thsvg" viewBox="0 0 300 900" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><defs><linearGradient id="mrt-glass" x1="0" x2="1"><stop stop-color="#CCDCE5"/><stop offset=".18" stop-color="#FFFFFF"/><stop offset=".72" stop-color="#FFFDF5"/><stop offset="1" stop-color="#DFEAF0"/></linearGradient><linearGradient id="mrt-red-pencil" x1="0" x2="1"><stop stop-color="#C93930"/><stop offset=".28" stop-color="#E66D59"/><stop offset=".65" stop-color="#DF5142"/><stop offset="1" stop-color="#CC382E"/></linearGradient><pattern id="mrt-glass-grain" patternUnits="userSpaceOnUse" width="31" height="37"><path d="M-10 17L13-6M-3 32L28 1M5 40L37 8M18 45L43 20" fill="none" stroke="#FFFFFF" stroke-width=".65" opacity=".2"/><path d="M-6 17L16-5M1 32L29 4M13 37L35 15M23 36L38 21M-2 20L10 7M7 29L23 12M17 34L28 23" fill="none" stroke="#FFFFFF" stroke-width=".4" opacity=".26"/><path d="M-7 25L15 3M3 38L27 14M17 39L36 20" fill="none" stroke="#8FA6C4" stroke-width=".6" opacity=".1"/></pattern><pattern id="mrt-red-grain" patternUnits="userSpaceOnUse" width="31" height="37"><path d="M-10 17L13-6M-3 32L28 1M5 40L37 8M18 45L43 20" fill="none" stroke="#FFF4E7" stroke-width=".65" opacity=".2"/><path d="M-6 17L16-5M1 32L29 4M13 37L35 15M23 36L38 21M-2 20L10 7M7 29L23 12M17 34L28 23" fill="none" stroke="#FFF4E7" stroke-width=".4" opacity=".26"/><path d="M-7 25L15 3M3 38L27 14M17 39L36 20" fill="none" stroke="#94332F" stroke-width=".6" opacity=".1"/></pattern>
<filter id="mrt-pencil-grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".78" numOctaves="3" seed="23" result="noise"/><feColorMatrix in="noise" type="saturate" values="0"/><feComponentTransfer result="grain"><feFuncA type="linear" slope=".2"/></feComponentTransfer><feBlend in="SourceGraphic" in2="grain" mode="multiply"/><feComposite in2="SourceGraphic" operator="in"/></filter><clipPath id="mrt-bore"><path d="M99 80 C88 80 79 89 79 100 L79 767 C57 775 42 792 42 814 C42 846 66 864 99 864 C132 864 156 845 156 814 C156 791 142 775 119 767 L119 100 C119 89 110 80 99 80 Z"/></clipPath><clipPath id="mrt-level-clip" clipPathUnits="userSpaceOnUse"><rect id="mrt-liquid-window" x="40" y="${y}" width="118" height="${870 - y}"/></clipPath></defs><path d="M99 38 C77 38 61 55 61 80 L61 748 C35 763 20 786 20 814 C20 856 53 882 99 882 C144 882 178 854 178 814 C178 786 163 762 137 748 L137 80 C137 55 121 38 99 38 Z" transform="translate(1 3)" fill="#12305C" opacity=".08"/><path d="M99 38 C77 38 61 55 61 80 L61 748 C35 763 20 786 20 814 C20 856 53 882 99 882 C144 882 178 854 178 814 C178 786 163 762 137 748 L137 80 C137 55 121 38 99 38 Z" fill="url(#mrt-glass)" stroke="#506983" stroke-width="3.4" stroke-linejoin="round"/>
<path d="M99 38 C77 38 61 55 61 80 L61 748 C35 763 20 786 20 814 C20 856 53 882 99 882 C144 882 178 854 178 814 C178 786 163 762 137 748 L137 80 C137 55 121 38 99 38 Z" fill="url(#mrt-glass-grain)"/><path d="M71 743L71 83C71 64 83 49 99 49" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".9"/><path d="M130 86L130 750C153 766 166 790 166 814C166 847 139 872 101 873" fill="none" stroke="#8FA6C4" stroke-width="1.3" opacity=".7"/><path d="M58 752L58 83C58 56 76 35 100 36M19 807C16 852 52 884 95 885" fill="none" stroke="#8FA6C4" stroke-width=".85" opacity=".58" stroke-linecap="round"/><path d="M99 80 C88 80 79 89 79 100 L79 767 C57 775 42 792 42 814 C42 846 66 864 99 864 C132 864 156 845 156 814 C156 791 142 775 119 767 L119 100 C119 89 110 80 99 80 Z" fill="#FFFDF8" stroke="#9BB0BF" stroke-width="1.7"/><g clip-path="url(#mrt-bore)"><g clip-path="url(#mrt-level-clip)"><rect x="40" y="78" width="118" height="792" fill="url(#mrt-red-pencil)" filter="url(#mrt-pencil-grain)"/><rect x="40" y="78" width="118" height="792" fill="url(#mrt-red-grain)"/><path d="M85 95L85 768" stroke="#FFF0DD" stroke-width="2.1" opacity=".48"/><path d="M52 816C53 839 75 853 99 853" fill="none" stroke="#A43029" stroke-width="2.3" opacity=".4"/></g></g><path d="M51 801C55 784 68 776 79 774M49 810L49 814" fill="none" stroke="#FFF9E9" stroke-width="3.2" stroke-linecap="round" opacity=".76"/><g id="mrt-scale" fill="none" stroke="#12305C" stroke-linecap="round">
<path data-value="0" d="M147 720H179" stroke-width="3.2"/><path data-value="5" d="M147 690H162" stroke-width="1.7"/><path data-value="10" d="M147 660H179" stroke-width="3.2"/><path data-value="15" d="M147 630H162" stroke-width="1.7"/><path data-value="20" d="M147 600H179" stroke-width="3.2"/><path data-value="25" d="M147 570H162" stroke-width="1.7"/><path data-value="30" d="M147 540H179" stroke-width="3.2"/><path data-value="35" d="M147 510H162" stroke-width="1.7"/><path data-value="40" d="M147 480H179" stroke-width="3.2"/><path data-value="45" d="M147 450H162" stroke-width="1.7"/><path data-value="50" d="M147 420H179" stroke-width="3.2"/><path data-value="55" d="M147 390H162" stroke-width="1.7"/><path data-value="60" d="M147 360H179" stroke-width="3.2"/><path data-value="65" d="M147 330H162" stroke-width="1.7"/><path data-value="70" d="M147 300H179" stroke-width="3.2"/><path data-value="75" d="M147 270H162" stroke-width="1.7"/><path data-value="80" d="M147 240H179" stroke-width="3.2"/><path data-value="85" d="M147 210H162" stroke-width="1.7"/><path data-value="90" d="M147 180H179" stroke-width="3.2"/><path data-value="95" d="M147 150H162" stroke-width="1.7"/><path data-value="100" d="M147 120H179" stroke-width="3.2"/></g><g id="mrt-scale-numbers" fill="#12305C"><g data-value="0" aria-label="0" transform="translate(193.390 733.961) scale(0.046 -0.046)">
<path transform="translate(0 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="10" aria-label="10" transform="translate(194.540 673.961) scale(0.046 -0.046)"><path transform="translate(0 0)" d="M325 131 L155 131 L155 446 L55 415 Q40 425 25 443 Q10 461 10 493 Q10 553 83 577 L195 615 L232 615 Q275 615 300 590 Q325 565 325 522 L325 131 Z M155 264 L325 264 L325 1 Q314 -2 293.5 -5 Q273 -8 249 -8 Q200 -8 177.5 9 Q155 26 155 72 L155 264 Z"/><path transform="translate(393 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="20" aria-label="20" transform="translate(193.390 613.961) scale(0.046 -0.046)">
<path transform="translate(0 0)" d="M60 520 Q60 555 82.5 577.5 Q105 600 145.5 611.5 Q186 623 241 623 Q320 623 373 598.5 Q426 574 453 532 Q480 490 480 437 Q480 384 450.5 334.5 Q421 285 361 237 L230 132 L470 132 Q476 122 481.5 104.5 Q487 87 487 67 Q487 31 471 15.5 Q455 0 429 0 L82 0 Q60 15 47.5 39 Q35 63 35 94 Q35 128 49.5 151.5 Q64 175 80 189 L218 307 Q270 351 289 378 Q308 405 308 427 Q308 455 285.5 471 Q263 487 223 487 Q183 487 151.5 474.5 Q120 462 99 448 Q83 460 71.5 478 Q60 496 60 520 Z"/><path transform="translate(522 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="30" aria-label="30" transform="translate(193.850 553.961) scale(0.046 -0.046)">
<path transform="translate(0 0)" d="M233 623 Q347 623 407.5 575.5 Q468 528 468 448 Q468 416 456.5 390.5 Q445 365 425.5 346 Q406 327 382 316 Q410 306 432.5 287.5 Q455 269 469 240 Q483 211 483 168 Q483 111 451 69.5 Q419 28 363.5 6 Q308 -16 235 -16 Q166 -16 119.5 -3 Q73 10 49 33.5 Q25 57 25 87 Q25 114 38 134 Q51 154 70 164 Q90 151 123.5 135 Q157 119 211 119 Q261 119 286 137.5 Q311 156 311 184 Q311 213 291.5 228 Q272 243 224 243 L130 243 Q123 254 118 270 Q113 286 113 308 Q113 331 118 348 Q123 365 130 375 L224 375 Q261 375 278.5 389 Q296 403 296 430 Q296 456 273 472 Q250 488 204 488 Q164 488 132.5 478.5 Q101 469 81 455 Q65 467 53.5 484.5 Q42 502 42 526 Q42 560 65.5 581 Q89 602 132 612.5 Q175 623 233 623 Z"/><path transform="translate(518 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="40" aria-label="40" transform="translate(193.574 493.961) scale(0.046 -0.046)">
<path transform="translate(0 0)" d="M53 294 L282 601 Q301 607 326 611 Q351 615 370 615 Q401 615 428 607 Q455 599 472.5 579 Q490 559 490 522 L490 256 L569 256 Q575 246 581 227.5 Q587 209 587 189 Q587 152 570 135.5 Q553 119 527 119 L490 119 L490 1 Q480 -1 457.5 -4.5 Q435 -8 415 -8 Q372 -8 348 3.5 Q324 15 324 63 L324 119 L87 119 Q64 131 47.5 154.5 Q31 178 31 212 Q31 231 35.5 254.5 Q40 278 53 294 Z M333 256 L333 444 L330 444 L206 256 L333 256 Z"/><path transform="translate(602 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="50" aria-label="50" transform="translate(192.930 433.961) scale(0.046 -0.046)">
<path transform="translate(0 0)" d="M244 608 L219 508 L209 377 Q228 382 247.5 386 Q267 390 297 390 Q367 390 411.5 363.5 Q456 337 478 292 Q500 247 500 192 Q500 137 474 89.5 Q448 42 393 13 Q338 -16 250 -16 Q189 -16 143 -3.5 Q97 9 71 33.5 Q45 58 45 94 Q45 122 61.5 141.5 Q78 161 97 171 Q125 150 157 134.5 Q189 119 238 119 Q285 119 306.5 140 Q328 161 328 191 Q328 220 309 239 Q290 258 247 258 Q220 258 202 252 Q184 246 161 235 Q112 237 83.5 262 Q55 287 55 337 Q55 344 55 350.5 Q55 357 56 370 L68 515 Q71 558 95 583 Q119 608 162 608 L244 608 Z M174 471 L174 608 L450 608 Q457 597 462.5 580 Q468 563 468 542 Q468 505 452 488 Q436 471 408 471 L174 471 Z"/><path transform="translate(522 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="60" aria-label="60" transform="translate(193.390 373.961) scale(0.046 -0.046)">
<path transform="translate(0 0)" d="M483 534 Q483 513 473.5 493.5 Q464 474 451 464 Q424 476 394.5 482.5 Q365 489 340 489 Q281 489 248 457.5 Q215 426 204 367 Q224 381 257 392.5 Q290 404 325 404 Q417 404 471.5 350.5 Q526 297 526 199 Q526 142 499 93 Q472 44 419.5 14 Q367 -16 288 -16 Q210 -16 153 19.5 Q96 55 65.5 123 Q35 191 35 288 Q35 371 55.5 434 Q76 497 114 539 Q152 581 203.5 602 Q255 623 318 623 Q371 623 408 613 Q445 603 464 583.5 Q483 564 483 534 Z M289 119 Q322 119 338.5 141 Q355 163 355 198 Q355 233 337.5 253.5 Q320 274 287 274 Q268 274 246.5 266 Q225 258 212 244 L212 219 Q212 166 234.5 142.5 Q257 119 289 119 Z"/><path transform="translate(558 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="70" aria-label="70" transform="translate(194.080 313.961) scale(0.046 -0.046)"><path transform="translate(0 0)" d="M80 608 L428 608 Q445 597 458.5 577.5 Q472 558 472 529 Q472 513 469 496.5 Q466 480 459 464 L251 -7 Q237 -8 224.5 -8 Q212 -8 201 -8 Q156 -8 128 9.5 Q100 27 100 68 Q100 89 110.5 113.5 Q121 138 137 172 L283 471 L38 471 Q32 482 26 500 Q20 518 20 538 Q20 576 37 592 Q54 608 80 608 Z"/>
<path transform="translate(482 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="80" aria-label="80" transform="translate(193.574 253.961) scale(0.046 -0.046)"><path transform="translate(0 0)" d="M196 342 L262 364 Q304 374 328 392 Q352 410 352 441 Q352 468 333.5 483 Q315 498 281 498 Q250 498 232 482 Q214 466 214 440 Q214 419 225 404.5 Q236 390 256 381.5 Q276 373 301 369 L402 330 Q434 319 464.5 300 Q495 281 515 249 Q535 217 535 166 Q535 109 503.5 67.5 Q472 26 415 4 Q358 -18 281 -18 Q207 -18 150.5 4.5 Q94 27 62.5 68.5 Q31 110 31 168 Q31 220 55.5 256 Q80 292 118 313.5 Q156 335 196 342 Z M409 307 L316 270 Q255 262 228 236 Q201 210 201 178 Q201 146 223 128 Q245 110 281 110 Q319 110 342 127 Q365 144 365 178 Q365 214 328.5 237.5 Q292 261 226 265 L184 299 Q121 315 84 353 Q47 391 47 449 Q47 504 76.5 543 Q106 582 159 603.5 Q212 625 281 625 Q392 625 455.5 578 Q519 531 519 450 Q519 392 487.5 358 Q456 324 409 307 Z"/>
<path transform="translate(560 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="90" aria-label="90" transform="translate(193.528 193.961) scale(0.046 -0.046)"><path transform="translate(0 0)" d="M69 73 Q69 94 78.5 113.5 Q88 133 101 143 Q128 131 157.5 124.5 Q187 118 212 118 Q256 118 287.5 133.5 Q319 149 336.5 177.5 Q354 206 353 243 Q340 233 321.5 225 Q303 217 282 213 Q261 209 237 209 Q177 209 131 231.5 Q85 254 58.5 298.5 Q32 343 32 408 Q32 466 59 514.5 Q86 563 139 593 Q192 623 270 623 Q349 623 405.5 587.5 Q462 552 492.5 484 Q523 416 523 319 Q523 208 487 133.5 Q451 59 387.5 21.5 Q324 -16 240 -16 Q161 -16 115 6.5 Q69 29 69 73 Z M276 337 Q295 337 314.5 345 Q334 353 347 367 L347 380 Q347 433 327.5 460.5 Q308 488 269 488 Q236 488 218.5 467.5 Q201 447 201 412 Q201 377 222.5 357 Q244 337 276 337 Z"/>
<path transform="translate(558 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g data-value="100" aria-label="100" transform="translate(194.540 133.961) scale(0.046 -0.046)"><path transform="translate(0 0)" d="M325 131 L155 131 L155 446 L55 415 Q40 425 25 443 Q10 461 10 493 Q10 553 83 577 L195 615 L232 615 Q275 615 300 590 Q325 565 325 522 L325 131 Z M155 264 L325 264 L325 1 Q314 -2 293.5 -5 Q273 -8 249 -8 Q200 -8 177.5 9 Q155 26 155 72 L155 264 Z"/><path transform="translate(393 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/>
<path transform="translate(999 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g><g aria-label="°F" transform="translate(203.609 73.377) scale(0.037 -0.037)"><path transform="translate(0 0)" d="M345 475 Q345 428 323.5 394.5 Q302 361 265 343.5 Q228 326 181 326 Q110 326 63 365 Q16 404 16 475 Q16 522 37.5 555 Q59 588 96.5 605.5 Q134 623 181 623 Q228 623 265 605.5 Q302 588 323.5 555 Q345 522 345 475 Z M181 527 Q162 527 148 515 Q134 503 134 475 Q134 447 148 434 Q162 421 181 421 Q200 421 213.5 434 Q227 447 227 475 Q227 503 213.5 515 Q200 527 181 527 Z"/><path transform="translate(361 0)" d="M238 250 L65 250 L65 513 Q65 556 90 581 Q115 606 158 606 Q182 606 204.5 603 Q227 600 238 597 L238 250 Z M156 215 L156 353 L457 353 Q464 342 470 324.5 Q476 307 476 286 Q476 249 459.5 232 Q443 215 415 215 L156 215 Z M158 466 L158 606 L491 606 Q498 595 503.5 577 Q509 559 509 538 Q509 501 492.5 483.5 Q476 466 448 466 L158 466 Z M65 293 L240 293 L240 1 Q229 -2 206 -5 Q183 -8 159 -8 Q107 -8 86 10.5 Q65 29 65 75 L65 293 Z"/></g></g><g id="mrt-level-cap" transform="translate(0 ${y})">
<path d="M72-4.5H127V-10L147 0L127 10V4.5H72Q69 4.5 69 1.5V-1.5Q69-4.5 72-4.5Z" fill="#12305C"/></g></svg>`;
const clockArt = (hour, minute) => `<svg class="mr-clock" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs><linearGradient id="mrc-rim" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#BED4E4"/><stop offset=".35" stop-color="#E8F1F4"/><stop offset=".73" stop-color="#CDDDE8"/><stop offset="1" stop-color="#A7BDCF"/></linearGradient><radialGradient id="mrc-paper" cx=".38" cy=".3" r=".8"><stop stop-color="#FFFFFF"/><stop offset=".78" stop-color="#FFFEFA"/><stop offset="1" stop-color="#F5F2E9"/></radialGradient><pattern id="mrc-rim-grain" patternUnits="userSpaceOnUse" width="31" height="37"><path d="M-10 17L13-6M-3 32L28 1M5 40L37 8M18 45L43 20" fill="none" stroke="#FFFFFF" stroke-width=".65" opacity=".2"/><path d="M-6 17L16-5M1 32L29 4M13 37L35 15M23 36L38 21M-2 20L10 7M7 29L23 12M17 34L28 23" fill="none" stroke="#FFFFFF" stroke-width=".4" opacity=".26"/><path d="M-7 25L15 3M3 38L27 14M17 39L36 20" fill="none" stroke="#66839D" stroke-width=".6" opacity=".1"/></pattern><filter id="mrc-pencil-grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".78" numOctaves="3" seed="23" result="noise"/><feColorMatrix in="noise" type="saturate" values="0"/><feComponentTransfer result="grain"><feFuncA type="linear" slope=".2"/></feComponentTransfer><feBlend in="SourceGraphic" in2="grain" mode="multiply"/><feComposite in2="SourceGraphic" operator="in"/></filter><clipPath id="mrc-rim-clip">
<path fill-rule="evenodd" d="M100 7A93 93 0 1 1 99.999 7ZM100 16A84 84 0 1 0 100.001 16Z"/></clipPath></defs><circle cx="100" cy="102" r="93" fill="#12305C" opacity=".09"/><circle cx="100" cy="100" r="93" fill="url(#mrc-rim)" stroke="#526B83" stroke-width="1.65" filter="url(#mrc-pencil-grain)"/><circle cx="100" cy="100" r="94.6" fill="none" stroke="#8FA6C4" stroke-width=".55" opacity=".6"/><circle cx="100" cy="100" r="89.8" fill="none" stroke="#F6FBFE" stroke-width="1.1" opacity=".86"/><rect x="4" y="4" width="192" height="192" fill="url(#mrc-rim-grain)" clip-path="url(#mrc-rim-clip)"/><circle cx="100" cy="100" r="84" fill="url(#mrc-paper)" stroke="#71889B" stroke-width=".95"/><path d="M25 114C23 108 23 103 23 99C23 64 48 32 80 25M124 175C149 166 168 144 175 121" fill="none" stroke="#E1DDD3" stroke-width=".65" opacity=".65"/><g id="mrc-hour-ticks" stroke="#12305C" stroke-linecap="round"><path d="M100 19V25" stroke-width="2.1" transform="rotate(0 100 100)"/><path d="M100 19V23" stroke-width="1.4" transform="rotate(30 100 100)"/><path d="M100 19V23" stroke-width="1.4" transform="rotate(60 100 100)"/><path d="M100 19V25" stroke-width="2.1" transform="rotate(90 100 100)"/><path d="M100 19V23" stroke-width="1.4" transform="rotate(120 100 100)"/><path d="M100 19V23" stroke-width="1.4" transform="rotate(150 100 100)"/><path d="M100 19V25" stroke-width="2.1" transform="rotate(180 100 100)"/><path d="M100 19V23" stroke-width="1.4" transform="rotate(210 100 100)"/>
<path d="M100 19V23" stroke-width="1.4" transform="rotate(240 100 100)"/><path d="M100 19V25" stroke-width="2.1" transform="rotate(270 100 100)"/><path d="M100 19V23" stroke-width="1.4" transform="rotate(300 100 100)"/><path d="M100 19V23" stroke-width="1.4" transform="rotate(330 100 100)"/></g><g id="mrc-clock-numbers" fill="#12305C"><g data-hour="1" aria-label="1" transform="translate(129.315 49.519) scale(0.022 -0.022)"><path transform="translate(0 0)" d="M325 131 L155 131 L155 446 L55 415 Q40 425 25 443 Q10 461 10 493 Q10 553 83 577 L195 615 L232 615 Q275 615 300 590 Q325 565 325 522 L325 131 Z M155 264 L325 264 L325 1 Q314 -2 293.5 -5 Q273 -8 249 -8 Q200 -8 177.5 9 Q155 26 155 72 L155 264 Z"/></g><g data-hour="2" aria-label="2" transform="translate(151.416 73.853) scale(0.022 -0.022)"><path transform="translate(0 0)" d="M60 520 Q60 555 82.5 577.5 Q105 600 145.5 611.5 Q186 623 241 623 Q320 623 373 598.5 Q426 574 453 532 Q480 490 480 437 Q480 384 450.5 334.5 Q421 285 361 237 L230 132 L470 132 Q476 122 481.5 104.5 Q487 87 487 67 Q487 31 471 15.5 Q455 0 429 0 L82 0 Q60 15 47.5 39 Q35 63 35 94 Q35 128 49.5 151.5 Q64 175 80 189 L218 307 Q270 351 289 378 Q308 405 308 427 Q308 455 285.5 471 Q263 487 223 487 Q183 487 151.5 474.5 Q120 462 99 448 Q83 460 71.5 478 Q60 496 60 520 Z"/></g><g data-hour="3" aria-label="3" transform="translate(160.412 106.677) scale(0.022 -0.022)">
<path transform="translate(0 0)" d="M233 623 Q347 623 407.5 575.5 Q468 528 468 448 Q468 416 456.5 390.5 Q445 365 425.5 346 Q406 327 382 316 Q410 306 432.5 287.5 Q455 269 469 240 Q483 211 483 168 Q483 111 451 69.5 Q419 28 363.5 6 Q308 -16 235 -16 Q166 -16 119.5 -3 Q73 10 49 33.5 Q25 57 25 87 Q25 114 38 134 Q51 154 70 164 Q90 151 123.5 135 Q157 119 211 119 Q261 119 286 137.5 Q311 156 311 184 Q311 213 291.5 228 Q272 243 224 243 L130 243 Q123 254 118 270 Q113 286 113 308 Q113 331 118 348 Q123 365 130 375 L224 375 Q261 375 278.5 389 Q296 403 296 430 Q296 456 273 472 Q250 488 204 488 Q164 488 132.5 478.5 Q101 469 81 455 Q65 467 53.5 484.5 Q42 502 42 526 Q42 560 65.5 581 Q89 602 132 612.5 Q175 623 233 623 Z"/></g><g data-hour="4" aria-label="4" transform="translate(150.360 139.677) scale(0.022 -0.022)"><path transform="translate(0 0)" d="M53 294 L282 601 Q301 607 326 611 Q351 615 370 615 Q401 615 428 607 Q455 599 472.5 579 Q490 559 490 522 L490 256 L569 256 Q575 246 581 227.5 Q587 209 587 189 Q587 152 570 135.5 Q553 119 527 119 L490 119 L490 1 Q480 -1 457.5 -4.5 Q435 -8 415 -8 Q372 -8 348 3.5 Q324 15 324 63 L324 119 L87 119 Q64 131 47.5 154.5 Q31 178 31 212 Q31 231 35.5 254.5 Q40 278 53 294 Z M333 256 L333 444 L330 444 L206 256 L333 256 Z"/></g><g data-hour="5" aria-label="5" transform="translate(127.005 163.670) scale(0.022 -0.022)">
<path transform="translate(0 0)" d="M244 608 L219 508 L209 377 Q228 382 247.5 386 Q267 390 297 390 Q367 390 411.5 363.5 Q456 337 478 292 Q500 247 500 192 Q500 137 474 89.5 Q448 42 393 13 Q338 -16 250 -16 Q189 -16 143 -3.5 Q97 9 71 33.5 Q45 58 45 94 Q45 122 61.5 141.5 Q78 161 97 171 Q125 150 157 134.5 Q189 119 238 119 Q285 119 306.5 140 Q328 161 328 191 Q328 220 309 239 Q290 258 247 258 Q220 258 202 252 Q184 246 161 235 Q112 237 83.5 262 Q55 287 55 337 Q55 344 55 350.5 Q55 357 56 370 L68 515 Q71 558 95 583 Q119 608 162 608 L244 608 Z M174 471 L174 608 L450 608 Q457 597 462.5 580 Q468 563 468 542 Q468 505 452 488 Q436 471 408 471 L174 471 Z"/></g><g data-hour="6" aria-label="6" transform="translate(93.829 172.677) scale(0.022 -0.022)"><path transform="translate(0 0)" d="M483 534 Q483 513 473.5 493.5 Q464 474 451 464 Q424 476 394.5 482.5 Q365 489 340 489 Q281 489 248 457.5 Q215 426 204 367 Q224 381 257 392.5 Q290 404 325 404 Q417 404 471.5 350.5 Q526 297 526 199 Q526 142 499 93 Q472 44 419.5 14 Q367 -16 288 -16 Q210 -16 153 19.5 Q96 55 65.5 123 Q35 191 35 288 Q35 371 55.5 434 Q76 497 114 539 Q152 581 203.5 602 Q255 623 318 623 Q371 623 408 613 Q445 603 464 583.5 Q483 564 483 534 Z M289 119 Q322 119 338.5 141 Q355 163 355 198 Q355 233 337.5 253.5 Q320 274 287 274 Q268 274 246.5 266 Q225 258 212 244 L212 219 Q212 166 234.5 142.5 Q257 119 289 119 Z"/></g><g data-hour="7" aria-label="7" transform="translate(61.588 163.758) scale(0.022 -0.022)">
<path transform="translate(0 0)" d="M80 608 L428 608 Q445 597 458.5 577.5 Q472 558 472 529 Q472 513 469 496.5 Q466 480 459 464 L251 -7 Q237 -8 224.5 -8 Q212 -8 201 -8 Q156 -8 128 9.5 Q100 27 100 68 Q100 89 110.5 113.5 Q121 138 137 172 L283 471 L38 471 Q32 482 26 500 Q20 518 20 538 Q20 576 37 592 Q54 608 80 608 Z"/></g><g data-hour="8" aria-label="8" transform="translate(36.616 139.677) scale(0.022 -0.022)"><path transform="translate(0 0)" d="M196 342 L262 364 Q304 374 328 392 Q352 410 352 441 Q352 468 333.5 483 Q315 498 281 498 Q250 498 232 482 Q214 466 214 440 Q214 419 225 404.5 Q236 390 256 381.5 Q276 373 301 369 L402 330 Q434 319 464.5 300 Q495 281 515 249 Q535 217 535 166 Q535 109 503.5 67.5 Q472 26 415 4 Q358 -18 281 -18 Q207 -18 150.5 4.5 Q94 27 62.5 68.5 Q31 110 31 168 Q31 220 55.5 256 Q80 292 118 313.5 Q156 335 196 342 Z M409 307 L316 270 Q255 262 228 236 Q201 210 201 178 Q201 146 223 128 Q245 110 281 110 Q319 110 342 127 Q365 144 365 178 Q365 214 328.5 237.5 Q292 261 226 265 L184 299 Q121 315 84 353 Q47 391 47 449 Q47 504 76.5 543 Q106 582 159 603.5 Q212 625 281 625 Q392 625 455.5 578 Q519 531 519 450 Q519 392 487.5 358 Q456 324 409 307 Z"/></g><g data-hour="9" aria-label="9" transform="translate(27.895 106.677) scale(0.022 -0.022)">
<path transform="translate(0 0)" d="M69 73 Q69 94 78.5 113.5 Q88 133 101 143 Q128 131 157.5 124.5 Q187 118 212 118 Q256 118 287.5 133.5 Q319 149 336.5 177.5 Q354 206 353 243 Q340 233 321.5 225 Q303 217 282 213 Q261 209 237 209 Q177 209 131 231.5 Q85 254 58.5 298.5 Q32 343 32 408 Q32 466 59 514.5 Q86 563 139 593 Q192 623 270 623 Q349 623 405.5 587.5 Q462 552 492.5 484 Q523 416 523 319 Q523 208 487 133.5 Q451 59 387.5 21.5 Q324 -16 240 -16 Q161 -16 115 6.5 Q69 29 69 73 Z M276 337 Q295 337 314.5 345 Q334 353 347 367 L347 380 Q347 433 327.5 460.5 Q308 488 269 488 Q236 488 218.5 467.5 Q201 447 201 412 Q201 377 222.5 357 Q244 337 276 337 Z"/></g><g data-hour="10" aria-label="10" transform="translate(32.128 73.677) scale(0.022 -0.022)"><path transform="translate(0 0)" d="M325 131 L155 131 L155 446 L55 415 Q40 425 25 443 Q10 461 10 493 Q10 553 83 577 L195 615 L232 615 Q275 615 300 590 Q325 565 325 522 L325 131 Z M155 264 L325 264 L325 1 Q314 -2 293.5 -5 Q273 -8 249 -8 Q200 -8 177.5 9 Q155 26 155 72 L155 264 Z"/><path transform="translate(393 0)" d="M400 304 Q400 363 388.5 404 Q377 445 355 466.5 Q333 488 302 488 Q271 488 249.5 466.5 Q228 445 217 404 Q206 363 206 304 Q206 210 231 164.5 Q256 119 302 119 Q349 119 374.5 164.5 Q400 210 400 304 Z M303 -16 Q224 -16 163.5 20 Q103 56 69 127 Q35 198 35 304 Q35 407 69 478 Q103 549 163.5 586 Q224 623 303 623 Q381 623 441.5 586 Q502 549 536.5 478 Q571 407 571 304 Q571 198 536.5 127 Q502 56 441.5 20 Q381 -16 303 -16 Z"/></g>
<g data-hour="11" aria-label="11" transform="translate(58.992 49.519) scale(0.022 -0.022)"><path transform="translate(0 0)" d="M325 131 L155 131 L155 446 L55 415 Q40 425 25 443 Q10 461 10 493 Q10 553 83 577 L195 615 L232 615 Q275 615 300 590 Q325 565 325 522 L325 131 Z M155 264 L325 264 L325 1 Q314 -2 293.5 -5 Q273 -8 249 -8 Q200 -8 177.5 9 Q155 26 155 72 L155 264 Z"/><path transform="translate(393 0)" d="M325 131 L155 131 L155 446 L55 415 Q40 425 25 443 Q10 461 10 493 Q10 553 83 577 L195 615 L232 615 Q275 615 300 590 Q325 565 325 522 L325 131 Z M155 264 L325 264 L325 1 Q314 -2 293.5 -5 Q273 -8 249 -8 Q200 -8 177.5 9 Q155 26 155 72 L155 264 Z"/></g><g data-hour="12" aria-label="12" transform="translate(90.210 40.765) scale(0.022 -0.022)"><path transform="translate(0 0)" d="M325 131 L155 131 L155 446 L55 415 Q40 425 25 443 Q10 461 10 493 Q10 553 83 577 L195 615 L232 615 Q275 615 300 590 Q325 565 325 522 L325 131 Z M155 264 L325 264 L325 1 Q314 -2 293.5 -5 Q273 -8 249 -8 Q200 -8 177.5 9 Q155 26 155 72 L155 264 Z"/>
<path transform="translate(393 0)" d="M60 520 Q60 555 82.5 577.5 Q105 600 145.5 611.5 Q186 623 241 623 Q320 623 373 598.5 Q426 574 453 532 Q480 490 480 437 Q480 384 450.5 334.5 Q421 285 361 237 L230 132 L470 132 Q476 122 481.5 104.5 Q487 87 487 67 Q487 31 471 15.5 Q455 0 429 0 L82 0 Q60 15 47.5 39 Q35 63 35 94 Q35 128 49.5 151.5 Q64 175 80 189 L218 307 Q270 351 289 378 Q308 405 308 427 Q308 455 285.5 471 Q263 487 223 487 Q183 487 151.5 474.5 Q120 462 99 448 Q83 460 71.5 478 Q60 496 60 520 Z"/></g></g><g id="mrc-hour-hand" transform="rotate(${hour} 100 100)"><path d="M94 101L94 66Q94 57 100 57Q106 57 106 66L106 101Q100 106 94 101Z" fill="#12305C"/><path d="M97 65V90" stroke="#8197AE" stroke-width="1.15" stroke-linecap="round" opacity=".45"/></g><g id="mrc-minute-hand" transform="rotate(${minute} 100 100)"><path d="M98 101L98.6 51L100 45L101.4 51L102 101Z" fill="#12305C"/></g><circle cx="100" cy="100" r="5.8" fill="#12305C"/><circle cx="98.7" cy="98.6" r="1.25" fill="#DDEAF2" opacity=".85"/></svg>`;
