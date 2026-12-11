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
/* ---- calc-story (+, × and ÷; designs 02 and 03 of 12/11/2026) ---- */
import { itemRules as calcItem, sheetRules as calcSheet } from './calc_rules.mjs';
/* ---- end calc-story ---- */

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
  /* ---- calc-story: the rules are in tools/calc_rules.mjs (+ as before, × and ÷); tests/calc_rules.mjs breaks them ---- */
  'calc-story'(i, say, where) { calcItem(i, say, name => picture(name, where)); },
  /* ---- end calc-story ---- */
  /* the morning routine: every question has its answer among its picks, and a line for the way. A mark has no
     right answer and no way (his own row is the one that is modelled); a count takes answer and picks from his marks */
  morning(i, say) {
    if (!i.ask) say('no question (ask)');
    if (!['routine', 'questions', 'skip-count', 'schedule'].includes(i.practises)) say('"practises" says what the problem practises: routine, questions, skip-count or schedule');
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
      if (w.trim().split(/\s+/).length > 2 || w.replace(/\s/g, '').length > 12) here(where + '"' + w + '" is longer than two words or 12 letters');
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
    if (qs.slice(1).some(i => i.guided)) here(where + 'only the first question is "Do it together"');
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
/* ======== BEGIN say-sentence (What Do You Say at Mata Mart?): content rules 1 to 20 ========
   From the design of 12/11/2026 (FIX ROUND 2, with the check's SHOULD FIX 1: a wrong number is 1 or 2 away, and "the
   middle number" is one of rule 13's simple rules). Each message starts with its rule's number. Which choice fits and
   the name of a wrong one come from js/types/say-sentence-facts.js, the module the sheet type uses.
     RULES['say-sentence']       one problem: rules 1 to 11, 14, 15, 16
     SET_RULES['say-sentence']   the scored problems together: rules 12, 13
     SAY_SHEET(s, here)          the whole sheet, Do it together included: rules 17 to 20 (called in the sheet loop) */
import { MOMENTS as SS_MOMENTS, fits as ssFits, mistake as ssMistake, fieldFits as ssFieldFits, fieldMistake as ssFieldMistake,
  words as ssWords, cardMoments as ssCardMoments, lineMoments as ssLineMoments } from '../js/types/say-sentence-facts.js';
const SS_KIND = { arrive: 'greeting', leave: 'greeting', have: 'question', price: 'question', order: 'form' };
const SS_FACTS_OF = { arrive: [], leave: [], have: ['thing'], price: ['thing', 'price'], order: ['thing', 'count'] };
const SS_ALL_FACTS = ['thing', 'price', 'count'];
const ssPieces = t => String(t == null ? '' : t).trim().split(/\s+/).filter(Boolean);      // rule 2: a word = a piece between spaces
const ssSame = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);
/* the choice sets of a problem, in the order he meets them: a card problem has one, the form problem one per field */
function ssSets(i) {
  if (i.slip && Array.isArray(i.slip.fields)) return i.slip.fields.map(f => ({ i, field: f, choices: f.choices || [], answer: f.answer, name: i.id + ' ' + (f.what || f.id) }));
  return [{ i, field: null, choices: i.choices || [], answer: i.answer, name: String(i.id) }];
}
RULES['say-sentence'] = (i, say, where) => {
  const r = (n, m) => say('rule ' + n + ': ' + m);
  const m = i.moment, isForm = m === 'order';
  /* 1 */
  if (!SS_MOMENTS.includes(m)) r(1, '"moment" must be one of ' + SS_MOMENTS.join(', ') + ' (not "' + m + '")');
  else if (i.practises !== SS_KIND[m]) r(1, 'a problem of the moment ' + m + ' practises "' + SS_KIND[m] + '", not "' + i.practises + '"');
  /* 2 */
  if (!i.scene || !i.says) r(2, 'needs its "scene" line and the customer\'s words ("says")');
  for (const k of ['scene', 'says']) if (i[k] && ssPieces(i[k]).length > 8) r(2, 'the ' + k + ' line has ' + ssPieces(i[k]).length + ' words (8 at the most): "' + i[k] + '"');
  if (!isForm) for (const c of i.choices || []) if (ssPieces(c.text).length > 7) r(2, 'the card "' + c.text + '" has ' + ssPieces(c.text).length + ' words (7 at the most)');
  if (i.slip && Array.isArray(i.slip.fields)) for (const f of i.slip.fields) for (const c of f.choices || []) if (ssPieces(c.text).length !== 1) r(2, 'the slip choice "' + c.text + '" is not one word');
  /* 3 */
  if (SS_FACTS_OF[m]) {
    const want = SS_FACTS_OF[m], has = SS_ALL_FACTS.filter(f => i[f] != null);
    if (!ssSame(has, want)) r(3, 'the facts of a ' + m + ' problem are ' + (want.join(' + ') || 'none') + ' (it has ' + (has.join(' + ') || 'none') + ')');
    if (i.price != null && !(Number.isInteger(i.price) && i.price > 0)) r(3, 'the price is whole dollars');
    if (i.count != null && !(Number.isInteger(i.count) && i.count > 0)) r(3, 'the count is a whole number, 1 or more');
    if ((m === 'have' || m === 'price') && !i.picture) r(3, 'a ' + m + ' problem needs a "picture" of the thing');
  }
  if (isForm !== !!i.slip) r(3, isForm ? 'the order problem needs its "slip"' : 'only the order problem has a "slip"');
  if (i.slip) {
    const fs2 = i.slip.fields;
    if (!i.slip.title) r(3, 'the slip has no "title"');
    if (!Array.isArray(fs2) || fs2.length !== 2) r(3, 'the slip has exactly two fields (it has ' + (Array.isArray(fs2) ? fs2.length : 'none') + ')');
    else {
      if (fs2[0].id !== 'item' || fs2[0].fact !== 'thing' || fs2[1].id !== 'count' || fs2[1].fact !== 'count') r(3, 'the slip\'s fields are, in this order, "item" (fact thing) and "count" (fact count)');
      for (const f of fs2) { if (!/:$/.test(f.label || '')) r(3, 'the field ' + f.id + ' needs a printed "label" that ends with ":"'); if (!f.what) r(3, 'the field ' + f.id + ' needs its "what" (the record\'s name)'); }
      if (fs2[0].what && fs2[0].what === fs2[1].what) r(3, 'the two fields have the same "what"');
    }
  }
  /* 4 */
  if ((m === 'have' || m === 'price' || isForm) && i.thing && !String(i.says || '').toLowerCase().includes(String(i.thing).toLowerCase())) r(4, 'the customer\'s words do not hold the thing "' + i.thing + '"');
  if (isForm && i.count != null && !ssWords(i.says).includes(String(i.count))) r(4, 'the customer\'s words do not hold the count ' + i.count + ' as a word');
  if (String(i.says || '').includes('$')) r(4, 'the customer\'s words hold a "$" (the price is on the tag only)');
  /* 5 */
  const sets = ssSets(i);
  for (const st of sets) {
    const texts = st.choices.map(c => c.text);
    if (st.choices.length !== 3 || new Set(texts).size !== 3) r(5, 'the choice set ' + st.name + ' needs exactly three choices with three different texts');
  }
  if (isForm) {
    if (i.choices || i.answer != null) r(5, 'the form problem has no "choices" and no "answer" of its own (each slip field has them)');
    if (i.slip && Array.isArray(i.slip.fields)) for (const f of i.slip.fields) for (const c of f.choices || []) {
      const extra = Object.keys(c).filter(k => k !== 'text' && k !== f.fact);
      if (!c.text || c[f.fact] == null || extra.length) r(5, 'the slip choice "' + c.text + '" carries its text and exactly its field\'s fact (' + f.fact + ')' + (extra.length ? '; it also has ' + extra.join(', ') : ''));
    }
  } else for (const c of i.choices || []) {
    if (!c.text || !['arrive', 'leave', 'have', 'price'].includes(c.for)) { r(5, 'the card "' + c.text + '" needs its text and a "for" of arrive, leave, have or price'); continue; }
    const has = SS_ALL_FACTS.filter(f => c[f] != null);
    if (!ssSame(has, SS_FACTS_OF[c.for])) r(5, 'the card "' + c.text + '" (for ' + c.for + ') carries the facts ' + (SS_FACTS_OF[c.for].join(' + ') || 'none') + ' (it has ' + (has.join(' + ') || 'none') + ')');
  }
  /* 6 */
  if (!isForm) for (const c of i.choices || []) {
    const t = String(c.text || '');
    if ((c.for === 'have' || c.for === 'price') && c.thing && !t.toLowerCase().includes(String(c.thing).toLowerCase())) r(6, 'the card "' + t + '" does not hold its thing "' + c.thing + '"');
    if (c.for === 'price') { const d = t.split('$'), digits = d.length === 2 ? (d[1].match(/^[0-9]+/) || [''])[0] : ''; if (!digits || +digits !== c.price) r(6, 'the price card "' + t + '" holds one "$" and its price ' + c.price + ' right after it'); }
    if ((c.for === 'arrive' || c.for === 'leave') && /[$0-9]/.test(t)) r(6, 'the card "' + t + '" for ' + c.for + ' holds a "$" or a digit');
    if (!/[.!?]$/.test(t)) r(6, 'the card "' + t + '" does not end with . ! or ?');
  }
  if (i.slip && Array.isArray(i.slip.fields)) for (const f of i.slip.fields) for (const c of f.choices || []) {
    const t = String(c.text);
    if (f.fact === 'thing' && !(/^[a-z]+$/.test(t) && t === String(c.thing))) r(6, 'the slip choice "' + t + '" is exactly its thing\'s word in small letters ("' + c.thing + '")');
    if (f.fact === 'count' && !(/^[0-9]+$/.test(t) && +t === c.count)) r(6, 'the slip choice "' + t + '" is exactly its count in digits (' + c.count + ')');
  }
  /* 7, 8 */
  for (const st of sets) {
    const ok = c => st.field ? ssFieldFits(i, st.field, c) : ssFits(i, c);
    const right = st.choices.filter(ok);
    if (right.length !== 1) r(7, 'the choice set ' + st.name + ' has ' + right.length + ' right choices (exactly one)');
    else if (right[0].text !== st.answer) r(7, 'the answer of ' + st.name + ' is "' + st.answer + '", but the right choice is "' + right[0].text + '"');
    for (const c of st.choices) if (!ok(c) && !(st.field ? ssFieldMistake(i, st.field, c) : ssMistake(i, c))) r(8, 'the wrong choice "' + c.text + '" of ' + st.name + ' has no one name (two wrong facts, or no difference)');
  }
  /* 9 */
  if (m === 'have' || m === 'price') {
    const names = (i.choices || []).filter(c => !ssFits(i, c)).map(c => ssMistake(i, c));
    if (!names.some(n => n && n !== 'another moment')) r(9, 'a ' + m + ' problem needs a card with one wrong fact');
    if (!names.includes('another moment')) r(9, 'a ' + m + ' problem needs a card for another moment');
  }
  if (isForm && i.slip && Array.isArray(i.slip.fields)) {
    const f = i.slip.fields.find(x => x.fact === 'count');
    const wrong = f ? (f.choices || []).filter(c => !ssFieldFits(i, f, c)).map(c => c.count) : [];
    for (const n of wrong) if (!(Number.isInteger(n) && n >= 1 && Math.abs(n - i.count) >= 1 && Math.abs(n - i.count) <= 2)) r(9, 'the wrong number ' + n + ' is not 1 or 2 away from the order\'s ' + i.count + ' (and at least 1)');
    if (new Set(wrong).size !== wrong.length) r(9, 'the two wrong numbers are the same');
  }
  /* 10 */
  for (const st of sets) {
    const ls = st.choices.map(c => String(c.text || '').length);
    if (ls.length && Math.max(...ls) > 1.4 * Math.min(...ls) + 2) r(10, 'the choices of ' + st.name + ' are too far apart in length (' + ls.join(' / ') + ')');
  }
  /* 11 */
  if (i.picture) { if (!fs.existsSync(path.join(root, 'assets', 'pictures', i.picture + '.png'))) r(11, 'the picture "' + i.picture + '" is not a picture of the app'); else picture(i.picture, where); }
  if (i.who != null) r(11, 'a problem has no "who": the type draws no picture of the customer');
  /* 14 */
  if (!isForm) for (const c of i.choices || []) { const got = ssCardMoments(c.text); if (!ssSame(got, [c.for])) r(14, 'the card "' + c.text + '" is for ' + c.for + ', but its words mark ' + (got.join(' + ') || 'no moment')); }
  /* 15 */
  const lm = ssLineMoments(i.says);
  if (!ssSame(lm, [m])) r(15, 'the customer\'s words "' + i.says + '" mark ' + (lm.join(' + ') || 'no moment') + ', not ' + m);
  if (m === 'arrive' && String(i.says || '').includes('?')) r(15, 'a greeting line holds no "?"');
  if ((m === 'have' || m === 'price') && !/\?$/.test(i.says || '')) r(15, 'a ' + m + ' line ends with "?"');
  /* 16 */
  if (i.thing && i.picture && !String(i.picture).toLowerCase().includes(String(i.thing).toLowerCase())) r(16, 'the picture "' + i.picture + '" does not belong to the thing "' + i.thing + '"');
};
SET_RULES['say-sentence'] = (scored, here) => {
  const r = (n, m) => here('rule ' + n + ': ' + m);
  /* 12 */
  for (const k of ['greeting', 'question', 'form']) if (!scored.some(i => i.practises === k)) r(12, 'no scored problem of the kind ' + k);
  /* 13: no simple wrong rule gets more than half of the scored choice sets */
  const sets = scored.flatMap(ssSets);
  const only = (list, val) => { const at = list.map((x, k) => x === val ? k : -1).filter(k => k >= 0); return at.length === 1 ? at[0] : -1; };
  const simple = {
    'the one longest': st => { const l = st.choices.map(c => String(c.text).length); return only(l, Math.max(...l)); },
    'the one shortest': st => { const l = st.choices.map(c => String(c.text).length); return only(l, Math.min(...l)); },
    'the one with most of the customer\'s words': st => {
      const w = new Set(ssWords(st.i.says));
      const n = st.choices.map(c => new Set(ssWords(c.text).filter(x => w.has(x))).size);
      return only(n, Math.max(...n));
    },
    'the middle number': st => {
      if (!st.field || st.field.fact !== 'count' || st.choices.length !== 3 || !st.choices.every(c => /^[0-9]+$/.test(String(c.text)))) return -1;
      const n = st.choices.map(c => +c.text), sorted = n.slice().sort((a, b) => a - b);
      return sorted[0] < sorted[1] && sorted[1] < sorted[2] ? n.indexOf(sorted[1]) : -1;
    }
  };
  for (const [rule, pick] of Object.entries(simple)) {
    const got = sets.filter(st => { const k = st.choices.length ? pick(st) : -1; return k >= 0 && st.choices[k].text === st.answer; }).map(st => st.name);
    if (got.length * 2 > sets.length) r(13, 'the simple wrong rule "' + rule + '" gets ' + got.length + ' of the ' + sets.length + ' scored choice sets (' + got.join(', ') + ')');
  }
};
function SAY_SHEET(s, here) {
  const r = (n, m) => here('rule ' + n + ': ' + m);
  /* 17 */
  const kinds = Array.isArray(s.kinds) ? s.kinds : [];
  if (!ssSame(kinds.map(k => k.id).sort(), ['form', 'greeting', 'question']) || kinds.some(k => !k.name)) r(17, '"kinds" are exactly greeting, question and form, each with a name');
  if (s.fixedOrder) r(17, 'the sheet has no "fixedOrder" (the engine gives the choices a new order each session)');
  /* 18, 19: every choice set of the sheet in order, Do it together included */
  const sets = s.items.flatMap(i => ssSets(i).map(st => Object.assign(st, { scored: !i.guided })));
  const key = st => st.choices.map(c => c.text).slice().sort().join('\n');
  sets.forEach((st, k) => {
    if (!st.scored) return;
    const before = sets.slice(0, k);
    const same = before.find(b => key(b) === key(st));
    if (same) r(18, 'the choice set ' + st.name + ' shows the same three choices as ' + same.name);
    const wrong = st.choices.filter(c => c.text !== st.answer), answers = new Set(before.map(b => b.answer));
    if (wrong.length && wrong.every(c => answers.has(c.text))) r(19, 'in ' + st.name + ' every wrong choice was a right answer before: crossing them off gives the answer');
  });
  /* 20: a wrong item on the slip is the thing of another problem of the sheet */
  for (const i of s.items) {
    const f = i.slip && Array.isArray(i.slip.fields) ? i.slip.fields.find(x => x.fact === 'thing') : null;
    if (!f) continue;
    const others = new Set(s.items.filter(x => x !== i && x.thing).map(x => x.thing));
    for (const c of f.choices || []) if (c.thing !== i.thing && !others.has(c.thing)) r(20, 'the wrong item "' + c.text + '" on the slip of ' + i.id + ' is the thing of no other problem of the sheet');
  }
}
/* ======== END say-sentence ======== */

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
  if (s.type !== 'morning' && s.type !== 'word-bank' && s.items.findIndex(i => i.guided) > 0) here('"Do it together" must be the first problem');   // morning: the first of EVERY page (tools/morning_rules.mjs); word-bank: the first question of every part (WORD_BANK below)
  for (const item of s.items) {
    const where = f + ' problem ' + item.id;
    const say = m => bad.push(where + ': ' + m);
    try {
      RULES[s.type] ? RULES[s.type](item, say, where) : say('no content rules for type ' + s.type + ' (add them to tools/check_content.mjs)');
      const lines = TYPES[s.type].lines(item, s);
      if (!Array.isArray(lines) || !lines.length || lines.some(l => typeof l !== 'string' || !l.trim())) say('lines(item) must give the lines the voice says');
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
        const run = TYPES.morning.prepare(s, { day, roster: list });
        for (const x of morningDay(run)) here('on ' + day + ': ' + x);
        const has = run.parts.some(p => p.screen === 'schedule');
        if ((m.scheduleNone || []).includes(day) ? has : !has && s.parts.some(p => p.screen === 'schedule')) here('on ' + day + ': ' + (has ? 'a schedule page on a day that has none' : 'no schedule page'));
        const bare = TYPES.morning.prepare(s, { day, roster: [] });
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
  /* ---- calc-story: the sheet's rules see ALL its problems (one sign, the guided one too; no place three times running) ---- */
  if (s.type === 'calc-story') { try { calcSheet(s, here); } catch (e) { here('the calculator sheet could not be checked: ' + e.message); } }
  /* ---- end calc-story ---- */
  /* ======== say-sentence: the whole sheet, rules 17 to 20 (the block above) ======== */
  if (s.type === 'say-sentence') { try { SAY_SHEET(s, here); } catch (e) { here('the sheet could not be checked as a whole: ' + e.message); } }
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
