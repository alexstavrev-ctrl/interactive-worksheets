import { fixture } from '../tests/morning-fixture.mjs';
/* Checks the worksheet data before a publish: every packet and sheet is whole, every answer is really the right
   answer, every picture a sheet names is in the app and in the art lock file.

     node tools/check_content.mjs          prints what is wrong and exits with 1, or prints PASS */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAMES, loadTypes } from '../js/types/index.js';
import { minutes } from '../js/engine/words.js';
import { givesAway } from '../js/types/morning.js';
import { check as morningDay, checkRaw as morningRaw, STANDINS } from './morning_rules.mjs';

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
    const expression = k.join('').replace(/[×*X]/g, 'x').replace(/÷/g, '/');
    if (i.operation === 'multiply' || i.operation === 'divide') {
      if (!k.every(x => /^[0-9x×*X/÷=]$/.test(x))) return say('each key must be one calculator key');
      const m = /^(\d+)(x|\/)(\d+)=$/.exec(expression);
      if (!m) return say('keys must be one multiplication or division ending in =');
      const a = +m[1], b = +m[3], times = i.operation === 'multiply';
      if (m[2] !== (times ? 'x' : '/')) say('operation and keys disagree');
      if (!(a >= 1 && a <= 100 && b >= 1 && b <= 100)) say('factors/dividends must be 1 to 100');
      if (!Number.isInteger(i.answer) || i.answer !== (times ? a * b : a / b)) say('answer must be the whole-number result');
      if (!i.things || i.things.length !== 1) say('needs one pictured thing');
      else if (times ? i.things[0].quantity !== a || i.things[0].price !== b : i.things[0].price !== a || i.share !== b) say('quantity, price or shares disagree with keys');
      if (!i.story.includes('$' + (times ? b : a))) say('story must show the price/total');
    } else {
      if (k.length !== 4 || k[1] !== '+' || k[3] !== '=') return say('keys must be: number, +, number, =');
      if (+k[0] + +k[2] !== i.answer) say('the answer is not ' + k[0] + ' + ' + k[2]);
      if (!i.things || i.things.length !== 2 || i.things[0].price !== +k[0] || i.things[1].price !== +k[2]) say('the two things and their prices do not match the keys');
      (i.things || []).forEach(t => { if (!i.story.includes('$' + t.price)) say('the story does not show $' + t.price); });
    }
    if (!i.choices.includes(i.answer)) say('the answer is not among the choices');
    if (!uniq(i.choices) || i.choices.length < 3) say('needs three different choices');
    (i.things || []).forEach(t => picture(t.picture, where));
  },
  /* the morning routine: every question has its answer among its picks, and a line for the way. A mark has no
     right answer and no way (his own row is the one that is modelled); a count takes answer and picks from his marks */
  morning(i, say) {
    if (!i.ask) say('no question (ask)');
    if (!['routine', 'questions', 'skip-count', 'schedule'].includes(i.practises)) say('"practises" says what the problem practises: routine, questions, skip-count or schedule');
    if (i.dynamic) {
      const modes = ['weekday','neighbor','offset','weather','high','unique-high','order','clothes'];
      const kinds = { weekday:'cards', neighbor:'panel', offset:'cards', weather:'cards', high:'cards', 'unique-high':'panel', order:'order', clothes:'cards' };
      if (i.kind !== kinds[i.dynamic]) say('date/weather marker has the wrong question kind');
      if (!modes.includes(i.dynamic)) say('unknown date/weather marker');
      if (i.wayVoice !== 'device' || i.way !== '{' + i.dynamic + '-way}') say('dynamic way must use its marker and device voice');
      if (!['weather','order'].includes(i.dynamic) && (i.voice !== 'device' || i.ask !== '{' + i.dynamic + '}')) say('dynamic question must use its marker and device voice');
      if (i.dynamic === 'high' && ![2,4].includes(i.forecastIndex)) say('high must select a future school day');
      if ((i.dynamic === 'clothes' ? ['answer','point','slot'] : ['answer','choices','point','slot']).some(k => k in i)) say('dynamic template must not hold fixed answers or coordinates');
      for (const c of i.choices || []) if (c.picture) picture(c.picture, 'dynamic card ' + c.text);
      return;
    }
    if (i.kind === 'mark') {
      if (i.who !== 'me' && (i.way || i.answer != null)) say('a classmate\'s mark has no right answer and no way');
      if (i.who === 'me' && !i.way) say('his own row needs its way (it is modelled)');
      return;
    }
    if (i.count) { if (i.kind !== 'cards' || i.choices || i.answer != null || i.way) say('a count is a pick of cards with no fixed answer, choices or way: all three are made from his marks'); return; }
    if (!i.way) say('no way (the line written when the way is shown)');
    if (i.kind === 'cards') {
      if (!Array.isArray(i.choices) || i.choices.length < 3) say('cards need three choices or more');
      else {
        if (i.choices.filter(c => c.text === i.answer).length !== 1) say('the answer is not exactly one of the cards');
        for (const c of i.choices) if (c.picture) picture(c.picture, 'card ' + c.text);
      }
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
    if (!['where', 'when', 'who', 'what', 'why', 'how'].includes(i.wh)) say('"wh" must be where, when, who, what, why or how');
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

/* WORD BANK (js/types/word-bank.js; the sheets that tools/n2y_to_wordbank.mjs makes from an N2Y / Unique chapter).
   One problem: a picture, a line with one blank, the part's bank. The whole sheet is checked here, because what is
   right depends on the parts: every answer is a word of its part's bank, each word the answer of at most one problem
   of the part, the first question of every part (after its Look first screen) is Do it together and no other one is,
   and the first letter of an answer tells it apart from the other words of its bank, or the item says cue "look". */
const symKeyOf = w => String(w).toLowerCase().replace(/’/g, "'").replace(/[.,?!]+$/g, '');
RULES['word-bank'] = () => {};
function wordBank(s, here) {
  const parts = Array.isArray(s.parts) ? s.parts : [];
  if (!parts.length) return here('word-bank: no parts');
  if (s.bankMode != null && s.bankMode !== 'phrases') here('word-bank: unknown bankMode');
  if (s.sentenceCards && (s.bankMode !== 'phrases' || s.items.some(i => i.frame !== '___'))) here('sentenceCards requires phrase banks and a whole-sentence blank');
  if (!s.praise) here('word-bank: "praise" (the written line for a first-try right answer) is missing');
  if (!['hear', 'silent', 'off'].includes(s.study || 'off')) here('word-bank: "study" must be hear, silent or off');
  if (s.cue != null && s.cue !== 'look') here('word-bank: "cue" is "look" or left out');
  for (const w of Object.keys(s.words || {})) picture((s.words[w] || {}).picture, 'word ' + w);
  parts.forEach((p, k) => {
    const where = (p.label || 'part ' + (k + 1)) + ': ';
    const bank = Array.isArray(p.bank) ? p.bank : [];
    if (bank.length < 3 || bank.length > 5) here(where + 'a bank of ' + bank.length + ' words (3 to 5 are drawn and measured)');
    if (!uniq(bank)) here(where + 'a word is twice in the bank');
    if (!['word', 'picture+word'].includes(p.bankShows)) here(where + '"bankShows" is word or picture+word');
    for (const w of bank) {
      if (!(s.words || {})[w]) here(where + 'the bank word "' + w + '" has no entry in "words" (its picture)');
      if (s.bankMode === 'phrases' ? w.length > 65 : (w.trim().split(/\s+/).length > 2 || w.replace(/\s/g, '').length > 12)) here(where + '"' + w + '" is longer than two words or 12 letters');
    }
    const mine = s.items.filter(i => (i.part || 0) === k);
    const studies = mine.filter(i => i.kind === 'study'), qs = mine.filter(i => i.kind !== 'study');
    if (studies.length > 1) here(where + 'more than one Look first screen');
    for (const st of studies) {
      if (st.scored !== false) here(where + 'Look first must have "scored": false');
      if (mine.indexOf(st) !== 0) here(where + 'Look first must come first in its part');
      if (!s.studyLine || !s.study || s.study === 'off') here(where + 'a Look first screen needs "studyLine" and "study" hear or silent');
    }
    if (!qs.length) here(where + 'no questions');
    else if (!s.snappy && !qs[0].guided) here(where + 'the first question must be "Do it together"');   // a snappy sheet starts straight away (the teacher, 12/11/2026)
    if (!s.warmup && qs.slice(1).some(i => i.guided)) here(where + 'only the first question is "Do it together"');
    const used = new Set();
    const firsts = {};
    for (const w of bank) firsts[w[0].toLowerCase()] = (firsts[w[0].toLowerCase()] || 0) + 1;
    for (const i of qs) {
      const at = where + 'problem ' + i.id + ': ';
      if (((i.frame || '').match(/___/g) || []).length !== 1) here(at + 'the line must have exactly one blank (___)');
      if (!bank.includes(i.answer)) here(at + 'the answer "' + i.answer + '" is not in the bank');
      if (used.has(i.answer)) here(at + '"' + i.answer + '" is the answer of two problems of the part');
      used.add(i.answer);
      if (i.cue != null && i.cue !== 'look') here(at + '"cue" is "look" or left out');
      if (i.answer && firsts[i.answer[0].toLowerCase()] > 1 && i.cue !== 'look' && s.cue !== 'look') here(at + 'another word of the bank starts with "' + i.answer[0] + '": the first letter does not tell them apart (set "cue": "look")');
      if (i.ask && !/\?$/.test(i.ask)) here(at + 'the question must end with a question mark');
      picture(i.picture, s.id + ' problem ' + i.id);
      const words = (i.frame || '').split(/\s+/).map(symKeyOf);
      for (const [w, pic] of Object.entries(i.syms || {})) {
        if (!words.includes(w)) here(at + 'the small picture of "' + w + '" belongs to no word of the line');
        picture(pic, s.id + ' problem ' + i.id + ' symbol ' + w);
      }
    }
  });
  if (s.items.some(i => i.kind !== 'study' && !(i.part >= 0 && i.part < parts.length))) here('word-bank: a problem names a part that is not there');
}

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
  if (s.warmup && !s.items.every(i => i.guided && i.scored === false)) here('warmup requires every item guided and unscored');
  if (!s.warmup && !s.items.some(i => !i.guided)) here('every problem is "Do it together": nothing is scored');
  if (s.type !== 'morning' && s.type !== 'word-bank' && s.items.findIndex(i => i.guided) > 0) here('"Do it together" must be the first problem');   // morning: the first of EVERY page (tools/morning_rules.mjs); word-bank: the first question of every part (WORD_BANK below)
  for (const item of s.items) {
    const where = f + ' problem ' + item.id;
    const say = m => bad.push(where + ': ' + m);
    try {
      RULES[s.type] ? RULES[s.type](item, say, where) : say('no content rules for type ' + s.type + ' (add them to tools/check_content.mjs)');
      const lines = TYPES[s.type].lines(item, s);
      if (!Array.isArray(lines) || (!lines.length && !(s.type === 'morning' && item.dynamic && item.voice === 'device' && item.wayVoice === 'device')) || lines.some(l => typeof l !== 'string' || !l.trim())) say('lines(item) must give the lines the voice says');
      const n = TYPES[s.type].count ? TYPES[s.type].count(item) : 1;
      if (!(n >= 1)) say('count(item) must be at least 1');
    } catch (e) { say('could not be checked: ' + e.message); }
  }
  /* the stamps of the open part only (runner.js stampsOf): a switch for a sheet with a stop between its parts */
  if (s.stampsByPart != null && typeof s.stampsByPart !== 'boolean') here('"stampsByPart" must be true or false');
  if (s.stampsByPart && !s.stopBetweenParts) here('"stampsByPart" needs "stopBetweenParts" (the stamps of a part, part by part)');
  /* morning: the rules of tools/morning_rules.mjs, on the file and on the sheet as it is run on each of its days
     (with a class list of made-up names, and with none: the attendance page is then left out) */
  if (s.type === 'morning') {
    const m = s.morning || {};
    for (const f of m.forecast || []) picture(f.picture, 'forecast ' + f.day);
    for (const f of m.pretend || []) picture(f.picture, 'pretend week ' + f.day);
    for (const [d, sc] of Object.entries(m.schedules || {})) for (const c of sc.cards || []) picture(c.picture, 'schedule ' + d + ' ' + c.name);
    if (m.attendance) for (const n of ['classmate-boy', 'classmate-girl', 'chair-empty']) picture(n, 'the class sheet');
    if (s.items.some(i => i.says)) picture('tv-reporter', 'the reporter');
    /* what each problem practises is one of the sheet's kinds (the scores are added up by them), one kind is the routine */
    const kinds = (s.kinds || []).map(k => k.id);
    if (!kinds.length || !uniq(kinds) || (s.kinds || []).some(k => !k.name) || (s.kinds || []).filter(k => k.routine).length !== 1) here('"kinds" names what the problems practise: each once, with a name, one of them the routine');
    for (const i of s.items) if (!kinds.includes(i.practises)) here('problem ' + i.id + ': "practises" (' + i.practises + ') is not one of the sheet\'s kinds');
    for (const x of morningRaw(s)) here(x);
    const list = STANDINS.map((name, k) => ({ name, girl: k % 3 === 0 }));
    const days = Object.keys(m.schedules || {}).concat(m.scheduleNone || []);
    for (const day of days.length ? days : ['Mon']) {
      try {
        const run = TYPES.morning.prepare(s, { ...fixture(), day, roster: list });
        for (const item of run.items) RULES.morning({ ...item, dynamic: undefined }, here);
        for (const x of morningDay(run)) here('on ' + day + ': ' + x);
        const has = run.parts.some(p => p.screen === 'schedule');
        if ((m.scheduleNone || []).includes(day) ? has : !has && s.parts.some(p => p.screen === 'schedule')) here('on ' + day + ': ' + (has ? 'a schedule page on a day that has none' : 'no schedule page'));
        const bare = TYPES.morning.prepare(s, { ...fixture(), day, roster: [] });
        if (bare.parts.some(p => p.screen === 'attendance') || bare.items.some(i => i.kind === 'mark' || i.count)) here('on ' + day + ': with no class list on the device the attendance page is left out');
        if (bare.items.some((i, k) => (k === 0 || bare.items[k - 1].part !== i.part) !== !!i.guided)) here('on ' + day + ', with no class list: the first question of every page (and only that one) is guided');
        /* the Next card under a question never gives that question's answer away */
        run.parts.forEach((p, k) => {
          const mine = run.items.filter(i => (i.part || 0) === k), groups = [];
          for (const i of mine) { const g = i.group || i.id; if (!groups.length || groups[groups.length - 1].g !== g) groups.push({ g, items: [i] }); else groups[groups.length - 1].items.push(i); }
          groups.forEach((g, n) => {
            const next = groups[n + 1]; if (!next) return;
            const f = next.items[0];
            if (f.preview != null && (typeof f.preview !== 'string' || !f.preview.trim())) here('problem ' + f.id + ': "preview" must be words');
            if (f.preview && givesAway(f.preview, g.items, STANDINS)) here('on ' + day + ': problem ' + f.id + ': its "preview" holds the answer (or a card) of the question before it');
            if (!f.preview && givesAway(f.groupAsk || f.ask, g.items, STANDINS)) here('on ' + day + ': problem ' + f.id + ': its question holds the answer (or a card) of the question before it, so the Next card cannot show it: give it a "preview"');
          });
        });
      } catch (e) { here('on ' + day + ': could not be checked: ' + e.message); }
    }
  }
  if (s.type === 'word-bank') { try { wordBank(s, here); } catch (e) { here('could not be checked: ' + e.message); } }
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
/* the home page's group buttons (js/engine/screens/home.js GROUPS) and the adults' button (index.html) use
   assets/home pictures too (Alex 12/11/2026) */
for (const m of fs.readFileSync(path.join(root, 'js/engine/screens/home.js'), 'utf8').matchAll(/pic: 'home\/([a-z0-9-]+)'/g)) homePics.add(m[1]);
for (const m of fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/src="assets\/home\/([a-z0-9-]+)\.png"/g)) homePics.add(m[1]);
for (const f of fs.readdirSync(path.join(root, 'assets', 'home')).filter(f => f.endsWith('.png'))) {
  if (!homePics.has(f.replace('.png', ''))) bad.push('assets/home/' + f + ' is not on any tile');
}

/* a picture in the app that no sheet uses is a leftover (the art rule: no stray copies) */
for (const f of fs.readdirSync(path.join(root, 'assets', 'pictures')).filter(f => f.endsWith('.png'))) {
  if (!pictures.has(f.replace('.png', ''))) bad.push('assets/pictures/' + f + ' is not used by any sheet');
}

if (bad.length) { console.error(bad.join('\n')); console.error('FAIL: ' + bad.length + ' problem' + (bad.length === 1 ? '' : 's') + ' in the content'); process.exit(1); }
console.log('PASS: ' + Object.keys(sheets).length + ' sheets, ' + Object.values(sheets).reduce((n, s) => n + s.items.length, 0) + ' problems, ' + pictures.size + ' pictures');

// Export pure item rules for focused content regression checks.
export { RULES };
