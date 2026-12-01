/* Checks the worksheet data before a publish: every packet and sheet is whole, every answer is really the right
   answer, every picture a sheet names is in the app and in the art lock file.

     node tools/check_content.mjs          prints what is wrong and exits with 1, or prints PASS */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAMES, loadTypes } from '../js/types/index.js';
import { minutes } from '../js/engine/words.js';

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
  'find-sentence'(i, say) {
    if (!Array.isArray(i.sentences) || i.sentences.length < 3) return say('needs a story of at least three sentences');
    if (!(i.answer >= 1 && i.answer <= i.sentences.length)) say('the answer must be the number of a sentence');
    if (!/\?$/.test(i.question || '')) say('the question must end with a question mark');
    if (!['where', 'when'].includes(i.wh)) say('"wh" must be where or when');
    else if (!new RegExp('^' + i.wh + '\\b', 'i').test(i.question)) say('the question does not start with ' + i.wh);
    if (!uniq(i.sentences)) say('the same sentence twice');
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
}

for (const f of fs.readdirSync(path.join(root, 'content', 'packets')).filter(f => f.endsWith('.json')).sort()) {
  let p; try { p = read('content/packets/' + f); } catch (e) { bad.push(f + ': not valid JSON'); continue; }
  if (p.id + '.json' !== f) bad.push(f + ': "id" must be the file name');
  if (!p.title) bad.push(f + ': "title" is missing');
  if (!Array.isArray(p.sheets) || !p.sheets.length) bad.push(f + ': no sheets');
  for (const id of p.sheets || []) if (!sheets[id]) bad.push(f + ': sheet ' + id + ' is not in content/sheets');
}

/* a picture in the app that no sheet uses is a leftover (the art rule: no stray copies) */
for (const f of fs.readdirSync(path.join(root, 'assets', 'pictures')).filter(f => f.endsWith('.png'))) {
  if (!pictures.has(f.replace('.png', ''))) bad.push('assets/pictures/' + f + ' is not used by any sheet');
}

if (bad.length) { console.error(bad.join('\n')); console.error('FAIL: ' + bad.length + ' problem' + (bad.length === 1 ? '' : 's') + ' in the content'); process.exit(1); }
console.log('PASS: ' + Object.keys(sheets).length + ' sheets, ' + Object.values(sheets).reduce((n, s) => n + s.items.length, 0) + ' problems, ' + pictures.size + ' pictures');
