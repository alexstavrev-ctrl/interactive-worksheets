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
/* The thermometer, 0 to 100 by 10s. Nothing in it is told by colour (Alex's student did not pass a colour
   screening): the line is the only filled thing in the tube, and a dark bar caps its top, so "the top of the line"
   is a shape. No coloured bands: a band that ends at the temperature would give the answer away. */
function thermometer(m) {
  const t = m.thermo, box = el('div', 'mr-panel mr-th');
  const y = v => 100 - v;                              // % from the top of the scale (0 to 100 degrees)
  box.appendChild(el('span', 'mr-unit', '°F'));
  box.appendChild(el('i', 'mr-tube'));
  const axis = box.appendChild(el('div', 'mr-axis'));
  const mer = axis.appendChild(el('i', 'mr-mer')); mer.style.top = y(t.value) + '%';
  for (let v = 0; v <= 100; v += 5) {
    const k = axis.appendChild(el('span', 'mr-tick' + (v % 10 ? ' mr-minor' : ''), '<i></i>' + (v % 10 ? '' : '<b>' + v + '</b>')));
    k.style.top = y(v) + '%'; k.dataset.k = 'tick:' + v;
  }
  box.appendChild(el('i', 'mr-bulb'));
  box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'A thermometer from 0 to 100 degrees');
  return box;
}
/* The clock of the schedule: an analog face (his goal names "an analog clock showing the current time"), drawn
   here. The hands are told apart by shape: the hour hand short and thick, the minute hand long and thin. */
function analog(time) {
  const [h, mi] = String(time).split(':').map(Number);
  const at = (deg, r) => [50 + r * Math.sin(deg * Math.PI / 180), 50 - r * Math.cos(deg * Math.PI / 180)].map(v => v.toFixed(1));
  let g = '<circle class="mr-cface" cx="50" cy="50" r="46.5"/>';
  for (let n = 1; n <= 12; n++) {
    const [x1, y1] = at(n * 30, 46.5), [x2, y2] = at(n * 30, 42), [x, y] = at(n * 30, 34);
    g += '<line class="mr-cmark" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/><text x="' + x + '" y="' + y + '" dy=".36em">' + n + '</text>';
  }
  const [hx, hy] = at((h % 12) * 30 + (mi || 0) * .5, 20), [mx, my] = at((mi || 0) * 6, 31);
  g += '<line class="mr-chour" x1="50" y1="50" x2="' + hx + '" y2="' + hy + '"/><line class="mr-cmin" x1="50" y1="50" x2="' + mx + '" y2="' + my + '"/><circle class="mr-cpin" cx="50" cy="50" r="4"/>';
  return '<svg class="mr-clock" viewBox="0 0 100 100" aria-hidden="true">' + g + '</svg>';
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
          if (!c.thermo) b.appendChild(el('span', 'mr-ctext', esc(cardText(c.text))));   // a thermometer card shows no number: he reads the thermometer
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
    ctx.hear(open.ask, [item.ask]);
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
