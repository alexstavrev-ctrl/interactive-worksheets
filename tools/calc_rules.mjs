/* THE CONTENT RULES OF calc-story (the calculator story problems): every answer is PROVEN from the data.
   tools/check_content.mjs runs them on every calc-story sheet; tests/calc_rules.mjs proves that each rule finds its
   break. The keys are read with the type's own tokens() and sign().

   One sign on a sheet, read from the keys:
     +  (M0146, two priced things)  the rule of before, unchanged
     ×  (design 02-times-with-calculator, 12/11/2026)   a × b: one thing, its count a, its price b
     ÷  (design 03-divide-with-calculator, 12/11/2026)  a ÷ b: the amount a (price), then who shares, b (count)
   Every wrong choice of a × or ÷ problem is a NAMED MISTAKE (item.mistakes: { "84": "backwards" }), and the rule
   works the mistake's value out of the keys: a wrong choice that is no mistake he could make is no choice.
   A key pressed twice in a row (11, 88) is NOT a rule (lead 12/11/2026 17:15 UTC): it is a content choice of a form.

     itemRules(item, say, picture)   one problem; say(message), picture(name) checks a picture is in the app
     sheetRules(sheet, say)          the sheet: all its problems (the guided one too), and its scored ones together */

import { tokens, sign } from '../js/types/calc-story.js';

const uniq = a => new Set(a).size === a.length;
const whole = (x, lo, hi) => /^[1-9]\d*$/.test(String(x)) && +x >= lo && +x <= hi;
const text = x => typeof x === 'string' && x.trim() !== '';
/* the keys as numbers and signs, the sign of each written one way: ['1','2','x','3','='] -> ['12','×','3','='] */
export const toks = item => tokens((item.keys || []).map(k => sign(String(k))));
/* the sign of a problem: the first key that is not a digit and not "=" */
export const signOf = item => toks(item).find(t => !/^\d+$/.test(t) && t !== '=') || '';
/* the story is ONE sentence that asks: it ends with "?" and has no other end of a sentence in it */
const oneSentence = s => text(s) && /\?$/.test(s.trim()) && !/[.!?]\s+\S/.test(s.trim());
/* "$8" in the story, not "$80" or "$8.50"; "7 friends", not "17 friends" */
const amountAt = (s, a) => String(s).search(new RegExp('\\$' + a + '(?![\\d.])'));
const phraseAt = (s, p) => String(s).search(new RegExp('(?<![\\d.$])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
const reversed = n => (n >= 10 && n <= 99 && n % 10 && Math.floor(n / 10) !== n % 10) ? +String(n).split('').reverse().join('') : null;
/* a two-digit number with one of its digits left out: 12 -> [2, 1]; a one-digit number has none */
const dropDigit = n => String(n).length === 2 ? [+String(n)[1], +String(n)[0]] : [];

/* the value each named mistake gives, from the two numbers: [] when the name cannot be made with these numbers */
const MISTAKES = {
  '×': {
    plus: (a, b) => [a + b],
    together: (a, b) => [Number('' + a + b)],
    backwards: (a, b) => [reversed(a * b)].filter(x => x != null),
    one: (a, b) => [b],
    digit: (a, b) => [...dropDigit(a).map(x => x * b), ...dropDigit(b).map(x => a * x)]
  },
  '÷': {
    times: (a, b) => [a * b],
    minus: (a, b) => [a - b],
    plus: (a, b) => [a + b],
    one: (a, b) => [b],
    whole: (a, b) => [a],
    backwards: (a, b) => [reversed(a / b)].filter(x => x != null),
    digit: (a, b) => dropDigit(a).filter(x => x >= 1 && x % b === 0).map(x => x / b)
  }
};

function mistakes(i, op, a, b, say) {
  const m = i.mistakes, wrong = (i.choices || []).filter(c => String(c) !== String(i.answer));
  if (!m || typeof m !== 'object') return say('mistakes: no "mistakes" (the name of the mistake of each wrong choice)');
  for (const c of wrong) {
    const name = m[String(c)];
    if (!name) { say('mistakes: the wrong choice ' + c + ' has no name in "mistakes"'); continue; }
    if (op === '÷' && name === 'together') { say('mistakes: "together" is not a mistake of a ÷ problem (' + c + ')'); continue; }
    const rule = MISTAKES[op][name];
    if (!rule) { say('mistakes: "' + name + '" is not a mistake of a ' + op + ' problem (' + c + ')'); continue; }
    const v = rule(a, b);
    if (!v.includes(+c)) say('mistakes: ' + c + ' is called "' + name + '", but "' + name + '" gives ' + (v.length ? v.join(' or ') : 'nothing here'));
  }
  for (const k of Object.keys(m)) if (!wrong.map(String).includes(k)) say('mistakes: "' + k + '" is not a wrong choice of this problem');
}

function choices(i, say) {
  if (!Array.isArray(i.choices) || i.choices.length !== 3 || !uniq(i.choices.map(String))) say('choices: needs three different choices');
  if (!(i.choices || []).map(String).includes(String(i.answer))) say('choices: the answer is not among the choices');
}

export function itemRules(i, say, picture) {
  const op = signOf(i);
  /* + : the rule of before, word for word */
  if (op === '+') {
    const k = i.keys || [];
    if (k.length !== 4 || k[1] !== '+' || k[3] !== '=') return say('keys must be: number, +, number, =');
    if (+k[0] + +k[2] !== i.answer) say('the answer is not ' + k[0] + ' + ' + k[2]);
    if (!i.choices.includes(i.answer)) say('the answer is not among the choices');
    if (!uniq(i.choices) || i.choices.length < 3) say('needs three different choices');
    if (!i.things || i.things.length !== 2 || i.things[0].price !== +k[0] || i.things[1].price !== +k[2]) say('the two things and their prices do not match the keys');
    (i.things || []).forEach(t => { picture(t.picture); if (!i.story.includes('$' + t.price)) say('the story does not show $' + t.price); });
    return;
  }
  if (op !== '×' && op !== '÷') return say('keys: calc-story has no rule for the sign "' + op + '"');
  const t = toks(i), things = i.things || [];
  /* 1. the keys: a, sign, b, = */
  if (t.length !== 4 || t[1] !== op || t[3] !== '=' || !/^\d+$/.test(t[0]) || !/^\d+$/.test(t[2])) return say('keys: must be number, ' + op + ', number, =');
  const a = +t[0], b = +t[2];
  if (!whole(t[0], 2, 99) || !whole(t[2], 2, 99)) say('keys: both numbers must be whole numbers from 2 to 99 with no 0 in front (' + t[0] + ', ' + t[2] + ')');
  if ((i.keys || []).length > 5) say('keys: more than five keys (at most one number of two digits; five caps is the box that was measured)');
  if (op === '×') {
    /* 3. the answer */
    if (i.answer !== a * b) say('answer: the answer is not ' + a + ' × ' + b);
    if (!(i.answer <= 100)) say('answer: the answer is over 100');
    /* 4. one thing: how many, the price of one */
    if (things.length !== 1) say('things: a × problem has exactly one thing');
    else {
      const th = things[0];
      if (th.count !== a) say('things: the count of the thing is not the first number (' + a + ')');
      if (th.price !== b) say('things: the price of the thing is not the second number (' + b + ')');
      if (!text(th.plural)) say('things: the thing has no "plural" (the word beside its count)');
      if (!text(th.picture)) say('things: the thing has no picture'); else picture(th.picture);
      /* 5. the story */
      if (text(th.plural) && phraseAt(i.story, a + ' ' + th.plural) < 0) say('story: the story does not say "' + a + ' ' + th.plural + '"');
      if (amountAt(i.story, b + ' each') < 0) say('story: the story does not say "$' + b + ' each"');
    }
  } else {
    /* 3. the answer: a whole number */
    if (a % b) say('answer: ' + a + ' ÷ ' + b + ' is not a whole number');
    if (i.answer !== a / b) say('answer: the answer is not ' + a + ' ÷ ' + b);
    /* 4. two things: the amount, then who shares */
    if (things.length !== 2) say('things: a ÷ problem has exactly two things: the amount, then who shares');
    else {
      const [am, who] = things;
      if (am.price !== a) say('things: the amount (the first thing\'s price) is not the first number (' + a + ')');
      if (!text(am.name)) say('things: the amount has no "name" (the words under it)');
      if (am.count != null) say('things: the amount has a count');
      if (am.picture != null) picture(am.picture);
      if (who.count !== b) say('things: the count of who shares (the second thing) is not the second number (' + b + ')');
      if (!text(who.plural)) say('things: who shares has no "plural" (the word beside the count)');
      if (who.price != null) say('things: who shares has a price');
      if (who.picture != null) picture(who.picture);          // optional (design 03, AMENDMENT 1): none is no fault
      /* 5. the story: the amount, then who shares, in the order of the keys */
      const at = amountAt(i.story, a), by = text(who.plural) ? phraseAt(i.story, b + ' ' + who.plural) : -1;
      if (at < 0) say('story: the story does not show $' + a);
      if (text(who.plural) && by < 0) say('story: the story does not say "' + b + ' ' + who.plural + '"');
      if (at >= 0 && by >= 0 && at > by) say('story: the story names "' + b + ' ' + who.plural + '" before $' + a + ' (the keys go amount first)');
    }
    if ((i.choices || []).some(c => !whole(c, 1, 99))) say('choices: every choice must be a whole number from 1 to 99');
  }
  if (!oneSentence(i.story)) say('story: the story must be one sentence that ends with "?"');
  /* 6. the choices; 7. every wrong choice a named mistake */
  choices(i, say);
  mistakes(i, op, a, b, say);
}

/* the sheet. ALL items: one sign; with fixedOrder the right card never in the same place three times running (the
   engine's own guard is off then: runner.js order). The SCORED items of a × or ÷ sheet: nothing repeats, and no
   simple rule of size, place or length picks the right card on more than half */
export function sheetRules(s, say) {
  const all = s.items || [], signs = [...new Set(all.map(signOf))];
  if (signs.length > 1) say('sheet: more than one sign on the sheet (' + signs.join(' ') + '): ' + all.map(i => i.id + ' ' + signOf(i)).join(', '));
  if (s.fixedOrder) {
    const place = all.map(i => (i.choices || []).map(String).indexOf(String(i.answer)) + 1);
    for (let k = 2; k < place.length; k++) if (place[k] && place[k] === place[k - 1] && place[k] === place[k - 2]) {
      say('sheet: the right card is the ' + ['', '1st', '2nd', '3rd'][place[k]] + ' three times running (problems ' + all.slice(k - 2, k + 1).map(i => i.id).join(', ') + ')');
      break;
    }
  }
  const op = signs[0];
  if (signs.length !== 1 || (op !== '×' && op !== '÷')) return;
  const scored = all.filter(i => !i.guided), n = scored.length;
  const nums = i => { const t = toks(i); return [+t[0], +t[2]]; };
  const twice = (what, key) => {
    const seen = new Map();
    for (const i of scored) { const k = key(i); if (seen.has(k)) say('sheet: problems ' + seen.get(k) + ' and ' + i.id + ' have the same ' + what); else seen.set(k, i.id); }
  };
  if (op === '×') {
    twice('thing', i => ((i.things || [])[0] || {}).name);
    twice('factor pair', i => nums(i).sort((x, y) => x - y).join('×'));
  } else twice('pair of numbers', i => nums(i).join('÷'));
  twice('answer', i => String(i.answer));
  const sorted = i => (i.choices || []).slice().map(Number).sort((x, y) => x - y);
  const len = x => String(x).length;
  const RULES = {
    'the biggest': i => sorted(i)[2],
    'the smallest': i => sorted(i)[0],
    'the middle amount': i => sorted(i)[1],
    'the only one with its number of digits': i => (i.choices || []).find(c => (i.choices || []).filter(d => len(d) === len(c)).length === 1)
  };
  if (s.fixedOrder) ['1st', '2nd', '3rd'].forEach((p, k) => { RULES['the ' + p + ' card'] = i => (i.choices || [])[k]; });
  for (const [rule, pick] of Object.entries(RULES)) {
    const right = scored.filter(i => pick(i) != null && String(pick(i)) === String(i.answer)).map(i => i.id);
    if (right.length * 2 > n) say('sheet: the wrong rule "' + rule + '" picks the right card on ' + right.length + ' of the ' + n + ' scored problems (' + right.join(', ') + ')');
  }
}
