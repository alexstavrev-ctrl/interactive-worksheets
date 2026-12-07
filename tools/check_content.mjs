/* Checks the worksheet data before a publish: every packet and sheet is whole, every answer is really the right
   answer, every picture a sheet names is in the app and in the art lock file.

     node tools/check_content.mjs          prints what is wrong and exits with 1, or prints PASS */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAMES, loadTypes } from '../js/types/index.js';
import { minutes } from '../js/engine/words.js';
import { givesAway } from '../js/types/morning.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const bad = [];
const TYPES = await loadTypes();
for (const n of NAMES) if (!TYPES[n]) bad.push('sheet type "' + n + '" did not load');

let lock = {};
try { lock = read('assets.lock.json').files || {}; } catch (e) { bad.push('assets.lock.json is missing'); }
const pictures = new Set();
function picture(name, where) {
  if (!name) return;
  pictures.add(name);
  const f = 'assets/pictures/' + name + '.png';
  if (!fs.existsSync(path.join(root, f))) bad.push(where + ': picture "' + name + '" is not in assets/pictures');
  else if (!lock[f]) bad.push(where + ': picture "' + name + '" is not in assets.lock.json (run assets.py lock)');
}
const uniq = a => new Set(a).size === a.length;

/* what must be true of one problem, by sheet type */
const RULES = {
  'bills-total'(i, say) {
    if (!Array.isArray(i.bills) || !i.bills.length) return say('no bills');
    if (!i.bills.every(b => b === i.bills[0])) say('bills of more than one kind');
    if (i.bills.reduce((a, b) => a + b, 0) !== i.answer) say('the answer is not the total of the bills');
    if (!i.choices.includes(i.answer)) say('the answer is not among the choices');
    if (!uniq(i.choices) || i.choices.length < 3) say('needs three different choices');
  },
  'bills-pay'(i, say, where) {
    if (!Array.isArray(i.bills) || !i.bills.length) return say('no bills');
    if (!(i.answer >= 1 && i.answer <= i.bills.length)) return say('the answer must be the number of a bill');
    if (i.bills.slice(0, i.answer).reduce((a, b) => a + b, 0) !== i.price) say('counting to bill ' + i.answer + ' does not reach the price');
    if (!i.thing) say('no name of the thing');
    picture(i.picture, where);
  },
  'grid-fill'(i, say) {
    const blanks = i.cells.map((c, k) => c == null ? k : -1).filter(k => k >= 0);
    if (blanks.length !== i.answers.length) return say('the number of answers is not the number of blanks');
    i.cells.forEach((c, k) => { if (c != null && c !== i.step * (k + 1)) say('cell ' + (k + 1) + ' should be ' + i.step * (k + 1)); });
    blanks.forEach((k, n) => { if (i.answers[n] !== i.step * (k + 1)) say('answer ' + (n + 1) + ' should be ' + i.step * (k + 1)); });
    if (i.cells.length % i.cols) say('the cells do not fill whole rows');
  },
  'schedule-next'(i, say, where) {
    const now = minutes(i.now), later = i.choices.filter(c => minutes(c.time) > now).sort((a, b) => minutes(a.time) - minutes(b.time));
    if (!later.length) return say('nothing comes after the time now');
    if (later[0].name !== i.answer) say('the next activity is ' + later[0].name + ', not ' + i.answer);
    if (later[1] && minutes(later[1].time) === minutes(later[0].time)) say('two activities are next at the same time');
    if (!uniq(i.choices.map(c => c.name)) || i.choices.length < 3) say('needs different activities');
    if (i.choices.some(c => minutes(c.time) === now)) say('an activity is at the time now');
    if (i.timeline && !i.timeline.includes(i.now)) say('the time now is not on the timeline');
    if (i.timeline) for (const c of i.choices) if (!i.timeline.includes(c.time)) say(c.name + ' (' + c.time + ') is not on the timeline');
    i.choices.forEach(c => picture(c.picture, where));
  },
  /* the activity going on: the last one that started before the time now. The time now always falls between two
     start times (an activity started before it and the next one after it): a clock that shows a card's own time
     would be a match, not a schedule read. The screen is What's Next?'s: four cards, every time on the half hour,
     and a timeline of seven half hours in order that holds the time now and every card's time (the hops of the way
     run along it, one for each half hour) */
  'schedule-now'(i, say, where) {
    const half = t => /^(1[0-2]|[1-9]):(00|30)$/.test(String(t));      // "9:00", "12:30": as the clocks show it
    if (!Array.isArray(i.choices)) return say('no cards');
    if (i.choices.length !== 4) say('needs exactly four cards (the screen of What\'s Next?), not ' + i.choices.length);
    if (!half(i.now)) say('the time now "' + i.now + '" is not a time on the half hour');
    for (const c of i.choices) if (!half(c.time)) say(c.name + ' starts at "' + c.time + '", not a time on the half hour');
    const tl = i.timeline;
    if (!Array.isArray(tl) || tl.length !== 7) say('needs a timeline of seven half hours');
    else {
      if (!tl.every(half)) say('every time on the timeline must be on the half hour');
      else if (tl.some((t, k) => k && minutes(t) - minutes(tl[k - 1]) !== 30)) say('the timeline must go up by half an hour from each time to the next');
      if (!tl.includes(i.now)) say('the time now is not on the timeline');
      for (const c of i.choices) if (!tl.includes(c.time)) say(c.name + ' (' + c.time + ') is not on the timeline');
    }
    const now = minutes(i.now), by = (a, b) => minutes(a.time) - minutes(b.time);
    const before = i.choices.filter(c => minutes(c.time) < now).sort(by), after = i.choices.filter(c => minutes(c.time) > now).sort(by);
    if (!before.length) return say('nothing has started at the time now');
    if (before[before.length - 1].name !== i.answer) say('the activity going on is ' + before[before.length - 1].name + ', not ' + i.answer);
    if (!after.length) say('nothing starts after the time now: it must fall between two start times');
    if (new Set(i.choices.map(c => minutes(c.time))).size !== i.choices.length) say('two activities start at the same time');
    if (!uniq(i.choices.map(c => c.name))) say('needs different activities');
    if (i.choices.some(c => minutes(c.time) === now)) say('an activity is at the time now');
    i.choices.forEach(c => picture(c.picture, where));
  },
  'time-add'(i, say) {
    const end = minutes(i.start) + i.add;
    if (minutes(i.answer) !== end && minutes(i.answer) % 720 !== end % 720) say('the answer is not the start time plus ' + i.add + ' minutes');
    if (!i.choices.includes(i.answer)) say('the answer is not among the choices');
    if (!uniq(i.choices) || i.choices.length < 3) say('needs different choices');
    if (i.timeline && !(i.timeline.includes(i.start) && i.timeline.includes(i.answer))) say('the start or the end time is not on the timeline');
  },
  'calc-story'(i, say, where) {
    const k = i.keys || [];
    if (k.length !== 4 || k[1] !== '+' || k[3] !== '=') return say('keys must be: number, +, number, =');
    if (+k[0] + +k[2] !== i.answer) say('the answer is not ' + k[0] + ' + ' + k[2]);
    if (!i.choices.includes(i.answer)) say('the answer is not among the choices');
    if (!uniq(i.choices) || i.choices.length < 3) say('needs three different choices');
    if (!i.things || i.things.length !== 2 || i.things[0].price !== +k[0] || i.things[1].price !== +k[2]) say('the two things and their prices do not match the keys');
    (i.things || []).forEach(t => { picture(t.picture, where); if (!i.story.includes('$' + t.price)) say('the story does not show $' + t.price); });
  },
  /* the morning routine (Alex 12/07/2026): every question has its answer among its picks, and a line for the way */
  morning(i, say) {
    if (!i.ask) say('no question (ask)');
    if (!i.way) say('no way (the line written when the way is shown)');
    if (i.kind === 'cards') {
      if (!Array.isArray(i.choices) || i.choices.length < 2) say('cards need two choices or more');
      else {
        if (i.choices.filter(c => c.text === i.answer).length !== 1) say('the answer is not exactly one of the cards');
        for (const c of i.choices) if (c.picture) picture(c.picture, 'card ' + c.text);
      }
    } else if (i.kind === 'match') {
      if (!i.day || !Array.isArray(i.choices) || !i.choices.includes(i.answer)) say('a match needs its day and the answer among its tiles');
    } else if (i.kind === 'panel') {
      if (i.answer == null || i.answer === '') say('a panel question needs its answer');
    } else if (i.kind === 'order') {
      if (!(i.slot >= 0) || typeof i.answer !== 'number') say('an order question needs its slot and the high it takes');
    } else say('unknown kind "' + i.kind + '"');
  },
  'find-sentence'(i, say) {
    if (!Array.isArray(i.sentences) || i.sentences.length < 3) return say('needs a story of at least three sentences');
    if (!(i.answer >= 1 && i.answer <= i.sentences.length)) say('the answer must be the number of a sentence');
    if (!/\?$/.test(i.question || '')) say('the question must end with a question mark');
    if (!['where', 'when'].includes(i.wh)) say('"wh" must be where or when');
    else if (!new RegExp('^' + i.wh + '\\b', 'i').test(i.question)) say('the question does not start with ' + i.wh);
    if (!uniq(i.sentences)) say('the same sentence twice');
    if (i.finish) {                                        // the answer sentence he finishes after the line (Alex's card 12/04/2026)
      const f = i.finish;
      if (((f.starter || '').match(/___/g) || []).length !== 1) say('the starter must have one blank (___)');
      if (!Array.isArray(f.choices) || f.choices.length !== 4 || !uniq(f.choices)) say('the answer sentence needs four different choices');
      else if (!f.choices.includes(f.answer)) say('the answer of the sentence is not among its choices');
    }
  }
};

/* what must be true of a sheet's scored problems together, by sheet type */
const SET_RULES = {
  /* no simple wrong rule gets more than half of the scored problems right: a student who uses one instead of reading
     the schedule must not reach the goal on it (the named mistakes of docs/DESIGN.md, decision 15) */
  'schedule-now'(items, say) {
    const t = c => minutes(c.time), hour = x => Math.floor(x / 60);
    const inOrder = i => i.choices.slice().sort((a, b) => t(a) - t(b));
    const near = (i, later) => i.choices.slice().sort((a, b) =>
      Math.abs(t(a) - minutes(i.now)) - Math.abs(t(b) - minutes(i.now)) || (later ? t(b) - t(a) : t(a) - t(b)))[0];
    const wrong = {
      'what comes next': i => inOrder(i).find(c => t(c) > minutes(i.now)),
      'the time closest to now (the earlier of two as close)': i => near(i, false),
      'the time closest to now (the later of two as close)': i => near(i, true),
      'the earliest': i => inOrder(i)[0],
      'the latest': i => inOrder(i).pop(),
      'the same hour as now': i => i.choices.find(c => hour(t(c)) === hour(minutes(i.now))),
      'the 2nd in time order': i => inOrder(i)[1],
      'the 3rd in time order': i => inOrder(i)[2]
    };
    for (const [rule, pick] of Object.entries(wrong)) {
      const right = items.filter(i => (pick(i) || {}).name === i.answer).map(i => i.id);
      if (right.length * 2 > items.length) say('the wrong rule "' + rule + '" gets ' + right.length + ' of the ' + items.length + ' scored problems right (' + right.join(', ') + ')');
    }
  }
};

const sheets = {};
for (const f of fs.readdirSync(path.join(root, 'content', 'sheets')).filter(f => f.endsWith('.json')).sort()) {
  let s; try { s = read('content/sheets/' + f); } catch (e) { bad.push(f + ': not valid JSON (' + e.message + ')'); continue; }
  sheets[s.id] = s;
  const here = m => bad.push(f + ': ' + m);
  if (s.id + '.json' !== f) here('"id" must be the file name');
  for (const k of ['type', 'title', 'directions']) if (!s[k]) here('"' + k + '" is missing');
  if (!TYPES[s.type]) { here('no sheet type "' + s.type + '"'); continue; }
  if (!(s.goalPct > 0 && s.goalPct <= 100)) here('"goalPct" must be 1 to 100');
  /* a stop between the parts (runner.js partStop): every part has a short name and problems, in order */
  if (s.stopBetweenParts) {
    if (!Array.isArray(s.parts) || s.parts.length < 2) here('"stopBetweenParts" needs two parts or more');
    else {
      s.parts.forEach((p, k) => { if (!p.short) here('part ' + (k + 1) + ' has no "short" name (the stop card says it)'); if (!s.items.some(i => (i.part || 0) === k)) here('part ' + (k + 1) + ' has no problems'); });
      const order = s.items.map(i => i.part || 0);
      if (order.some((p, k) => k && p < order[k - 1])) here('with "stopBetweenParts" the problems must come part by part, in order');
    }
  }
  if (!Array.isArray(s.items) || !s.items.length) { here('no problems'); continue; }
  if (!uniq(s.items.map(i => i.id))) here('two problems share an id');
  if (!s.items.some(i => !i.guided)) here('every problem is "Do it together": nothing is scored');
  if (s.items.findIndex(i => i.guided) > 0) here('"Do it together" must be the first problem');
  for (const item of s.items) {
    const where = f + ' problem ' + item.id;
    const say = m => bad.push(where + ': ' + m);
    try {
      RULES[s.type] ? RULES[s.type](item, say, where) : say('no content rules for type ' + s.type + ' (add them to tools/check_content.mjs)');
      const lines = TYPES[s.type].lines(item);
      if (!Array.isArray(lines) || !lines.length || lines.some(l => typeof l !== 'string' || !l.trim())) say('lines(item) must give the lines the voice says');
      const n = TYPES[s.type].count ? TYPES[s.type].count(item) : 1;
      if (!(n >= 1)) say('count(item) must be at least 1');
    } catch (e) { say('could not be checked: ' + e.message); }
  }
  /* the stamps of the open part only (runner.js stampsOf): a switch for a sheet with a stop between its parts */
  if (s.stampsByPart != null && typeof s.stampsByPart !== 'boolean') here('"stampsByPart" must be true or false');
  if (s.stampsByPart && !s.stopBetweenParts) here('"stampsByPart" needs "stopBetweenParts" (the stamps of a part, part by part)');
  /* morning: every panel answer is a thing on its screen, the pictures are there, the schedule is in time order */
  if (s.type === 'morning') {
    const m = s.morning || {};
    if (!m.month || !m.forecast || !m.thermo || !m.schedule) here('"morning" needs month, forecast, thermo and schedule');
    else {
      for (const f of m.forecast) picture(f.picture, 'forecast ' + f.day);
      for (const c of m.schedule.cards) picture(c.picture, 'schedule ' + c.name);
      const mins = t => { const [h, mm] = t.split(':').map(Number); return h * 60 + mm; };
      if (m.schedule.cards.some((c, k) => k && mins(c.time) <= mins(m.schedule.cards[k - 1].time))) here('the schedule is not in time order');
      for (const i of s.items) {
        const screen = (s.parts[i.part || 0] || {}).screen;
        if (!['calendar', 'forecast', 'thermometer', 'schedule'].includes(screen)) { here('problem ' + i.id + ': its part has no screen'); continue; }
        if (i.kind !== 'panel') continue;
        const a = String(i.answer);
        const ok = screen === 'calendar' ? (+a >= 1 && +a <= m.month.days) : screen === 'forecast' ? m.forecast.some(f => f.day === a)
          : screen === 'schedule' ? m.schedule.cards.some(c => c.name === a) : false;
        if (!ok) here('problem ' + i.id + ': the answer "' + a + '" is not a thing on the ' + screen + ' screen');
      }
      /* a page has 3 to 5 questions (Alex 12/07: never one question), and the Next card under a question never
         gives that question's answer away: a "preview" (the words Next shows instead of the question) must not
         hold it either */
      s.parts.forEach((p, k) => {
        const mine = s.items.filter(i => (i.part || 0) === k), groups = [];
        for (const i of mine) { const g = i.group || i.id; if (!groups.length || groups[groups.length - 1].g !== g) groups.push({ g, items: [i] }); else groups[groups.length - 1].items.push(i); }
        if (groups.length < 3 || groups.length > 5) here('page ' + (k + 1) + ' has ' + groups.length + ' questions (3 to 5)');
        groups.forEach((g, n) => {
          const next = groups[n + 1]; if (!next) return;
          const f = next.items[0];
          if (f.preview != null && (typeof f.preview !== 'string' || !f.preview.trim())) here('problem ' + f.id + ': "preview" must be words');
          if (f.preview && givesAway(f.preview, g.items)) here('problem ' + f.id + ': its "preview" holds the answer (or a card) of the question before it');
          if (!f.preview && givesAway(f.groupAsk || f.ask, g.items)) here('problem ' + f.id + ': its question holds the answer (or a card) of the question before it, so the Next card cannot show it: give it a "preview"');
        });
      });
      /* order (Alex's card 12/07): slot k takes the k-th coldest high; days with the same high go in either order */
      const highs = m.forecast.map(f => f.temp).sort((a, b) => a - b);
      const ord = s.items.filter(i => i.kind === 'order');
      if (ord.length && ord.length !== m.forecast.length) here('the order row needs one problem per forecast day');
      for (const i of ord) if (highs[i.slot] !== i.answer) here('problem ' + i.id + ': slot ' + i.slot + ' takes ' + highs[i.slot] + ', not ' + i.answer);
      for (const i of s.items.filter(i => i.kind === 'match')) { const f = m.forecast.find(f => f.day === i.day); if (!f || f.temp !== i.answer) here('problem ' + i.id + ': the match answer is not the forecast\'s temperature'); }
    }
  }
  try { if (SET_RULES[s.type]) SET_RULES[s.type](s.items.filter(i => !i.guided), here); }
  catch (e) { here('the scored problems could not be checked together: ' + e.message); }
}

for (const f of fs.readdirSync(path.join(root, 'content', 'packets')).filter(f => f.endsWith('.json')).sort()) {
  let p; try { p = read('content/packets/' + f); } catch (e) { bad.push(f + ': not valid JSON'); continue; }
  if (p.id + '.json' !== f) bad.push(f + ': "id" must be the file name');
  if (!p.title) bad.push(f + ': "title" is missing');
  if (!Array.isArray(p.sheets) || !p.sheets.length) bad.push(f + ': no sheets');
  for (const id of p.sheets || []) if (!sheets[id]) bad.push(f + ': sheet ' + id + ' is not in content/sheets');
}

/* the picture on each sheet's tile (Alex 12/04/2026): an approved library file in assets/pictures or assets/home */
const homePics = new Set();
for (const [id, s] of Object.entries(sheets)) {
  if (!s.icon) { bad.push(id + ': "icon" (the picture on its tile) is missing'); continue; }
  const f = 'assets/' + s.icon + '.png';
  if (!/^(pictures|home)\/[a-z0-9-]+$/.test(s.icon)) bad.push(id + ': "icon" must be pictures/<name> or home/<name>');
  else if (!fs.existsSync(path.join(root, f))) bad.push(id + ': icon ' + f + ' is not there');
  else if (!lock[f]) bad.push(id + ': icon ' + f + ' is not in assets.lock.json (run assets.py lock)');
  if (s.icon.startsWith('pictures/')) pictures.add(s.icon.slice(9)); else homePics.add(s.icon.slice(5));
}
for (const f of fs.readdirSync(path.join(root, 'assets', 'home')).filter(f => f.endsWith('.png'))) {
  if (!homePics.has(f.replace('.png', ''))) bad.push('assets/home/' + f + ' is not on any tile');
}

/* a picture in the app that no sheet uses is a leftover (the art rule: no stray copies) */
for (const f of fs.readdirSync(path.join(root, 'assets', 'pictures')).filter(f => f.endsWith('.png'))) {
  if (!pictures.has(f.replace('.png', ''))) bad.push('assets/pictures/' + f + ' is not used by any sheet');
}

if (bad.length) { console.error(bad.join('\n')); console.error('FAIL: ' + bad.length + ' problem' + (bad.length === 1 ? '' : 's') + ' in the content'); process.exit(1); }
console.log('PASS: ' + Object.keys(sheets).length + ' sheets, ' + Object.values(sheets).reduce((n, s) => n + s.items.length, 0) + ' problems, ' + pictures.size + ' pictures');
