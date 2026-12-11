/* THE CONTENT RULES OF THE CALCULATOR SHEETS CATCH WHAT THEY ARE FOR (calc-story: + as before, × and ÷; designs
   02-times-with-calculator and 03-divide-with-calculator, ENGINE SPEC 7A). Each break below spoils a copy of a real
   sheet in one way; the rules of tools/calc_rules.mjs must then name it, with the words given. The sheets as they are
   must pass, and so must a sheet with a key pressed twice in a row (that is a content choice, not a rule).

     node tests/calc_rules.mjs        exit code 1 when a break is missed or a sheet that must pass does not */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { itemRules, sheetRules } from '../tools/calc_rules.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = id => JSON.parse(fs.readFileSync(path.join(root, 'content/sheets', id + '.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'assets.lock.json'), 'utf8')).files || {};
/* everything the rules say about a sheet (as tools/check_content.mjs runs them) */
function found(s) {
  const out = [];
  for (const i of s.items) {
    const say = m => out.push('problem ' + i.id + ': ' + m);
    itemRules(i, say, name => {
      const f = 'assets/pictures/' + name + '.png';
      if (!fs.existsSync(path.join(root, f))) say('picture "' + name + '" is not in assets/pictures');
      else if (!lock[f]) say('picture "' + name + '" is not in assets.lock.json');
    });
  }
  sheetRules(s, m => out.push(m));
  return out;
}
const it = (s, id) => s.items.find(i => i.id === id);
const plusItem = () => JSON.parse(JSON.stringify(load('M0146-B').items[1]));

/* [sheet, what, the break, words the rules must say] */
const BREAKS = [
  /* × (M0190-A) */
  ['M0190-A', 'the answer is not the product', s => { it(s, '1').answer = 49; }, 'answer: the answer is not 6 × 8'],
  ['M0190-A', 'a product over 100 (12 × 9)', s => { Object.assign(it(s, '4'), { keys: ['1', '2', '×', '9', '='], answer: 108, choices: [21, 108, 801], mistakes: { 21: 'plus', 801: 'backwards' }, story: 'How much for 12 juice boxes at $9 each?' }); it(s, '4').things[0].price = 9; }, 'answer: the answer is over 100'],
  ['M0190-A', 'the count is not the first number', s => { it(s, '1').things[0].count = 7; }, 'things: the count of the thing is not the first number'],
  ['M0190-A', 'the price is not the second number', s => { it(s, '1').things[0].price = 9; }, 'things: the price of the thing is not the second number'],
  ['M0190-A', 'two things on a × problem', s => { it(s, '1').things.push({ name: 'soda', plural: 'sodas', count: 6, price: 8, picture: 'soda' }); }, 'things: a × problem has exactly one thing'],
  ['M0190-A', 'the story does not say "6 sandwiches"', s => { it(s, '1').story = 'How much for six sandwiches at $8 each?'; }, 'story: the story does not say "6 sandwiches"'],
  ['M0190-A', 'the story does not say "$8 each"', s => { it(s, '1').story = 'How much for 6 sandwiches at $8?'; }, 'story: the story does not say "$8 each"'],
  ['M0190-A', 'the thing has no plural', s => { delete it(s, '1').things[0].plural; }, 'things: the thing has no "plural"'],
  ['M0190-A', 'the thing has no picture', s => { delete it(s, '1').things[0].picture; }, 'things: the thing has no picture'],
  ['M0190-A', 'the thing\'s picture is not in the app', s => { it(s, '1').things[0].picture = 'sandwiches'; }, 'picture "sandwiches" is not in assets/pictures'],
  ['M0190-A', 'a story of two sentences', s => { it(s, '1').story = 'Sandwiches are good. How much for 6 sandwiches at $8 each?'; }, 'story: the story must be one sentence'],
  ['M0190-A', 'a wrong choice with no name', s => { delete it(s, '1').mistakes['84']; }, 'mistakes: the wrong choice 84 has no name'],
  ['M0190-A', 'a name whose value is not the choice (68 called plus)', s => { it(s, '1').mistakes['68'] = 'plus'; }, 'mistakes: 68 is called "plus"'],
  ['M0190-A', 'an extra name', s => { it(s, '1').mistakes['99'] = 'plus'; }, 'mistakes: "99" is not a wrong choice'],
  ['M0190-A', 'six keys (two numbers of two digits)', s => { Object.assign(it(s, '3'), { keys: ['1', '5', '×', '1', '2', '='] }); }, 'keys: more than five keys'],
  ['M0190-A', 'a problem with no "mistakes"', s => { delete it(s, '1').mistakes; }, 'mistakes: no "mistakes"'],
  ['M0190-A', 'a name that is no mistake ("guess")', s => { it(s, '1').mistakes['84'] = 'guess'; }, 'mistakes: "guess" is not a mistake of a × problem'],
  ['M0190-A', 'two choices the same', s => { Object.assign(it(s, '1'), { choices: [84, 84, 48], mistakes: { 84: 'backwards' } }); }, 'choices: needs three different choices'],
  ['M0190-A', 'the answer is not among the choices', s => { Object.assign(it(s, '1'), { choices: [84, 68, 47], mistakes: { 84: 'backwards', 68: 'together', 47: 'plus' } }); }, 'choices: the answer is not among the choices'],
  ['M0190-A', 'keys that are not number, sign, number, =', s => { it(s, '1').keys = ['6', '×', '=']; }, 'keys: must be number, ×, number, ='],
  ['M0190-A', 'a sign with no rule (−)', s => { it(s, '1').keys = ['8', '−', '6', '=']; }, 'keys: calc-story has no rule for the sign "−"'],
  ['M0190-A', 'a + problem on the × sheet', s => { s.items[2] = Object.assign(plusItem(), { id: '2', label: '2' }); }, 'sheet: more than one sign on the sheet'],
  ['M0190-A', 'the guided problem has another sign than the scored ones', s => { it(s, 't').keys = ['4', '+', '3', '=']; }, 'sheet: more than one sign on the sheet'],
  ['M0190-A', '"the biggest" is right on 3 of 4', s => { Object.assign(it(s, '4'), { choices: [14, 4, 24], mistakes: { 14: 'plus', 4: 'digit' } }); }, 'the wrong rule "the biggest" picks the right card on 3 of the 4'],
  ['M0190-A', '"the 3rd card" is right on 3 of 4', s => { Object.assign(it(s, '2'), { choices: [16, 9, 63] }); }, 'the wrong rule "the 3rd card" picks the right card on 3 of the 4'],
  ['M0190-A', 'the right card in the same place three times running', s => { it(s, '1').choices = [84, 48, 68]; it(s, '2').choices = [16, 63, 9]; }, 'sheet: the right card is the 2nd three times running'],
  ['M0190-A', 'two problems with the same product', s => { Object.assign(it(s, '4'), { keys: ['1', '2', '×', '4', '='], answer: 48, choices: [16, 84, 48], mistakes: { 16: 'plus', 84: 'backwards' }, story: 'How much for 12 juice boxes at $4 each?' }); it(s, '4').things[0].price = 4; }, 'have the same answer'],
  ['M0146-B', 'a + problem whose + is swapped for ×', s => { s.items[1].keys[1] = '×'; }, 'problem 1: answer: the answer is not 6 × 3'],
  /* ÷ (M0191-A) */
  ['M0191-A', 'the answer is not the quotient', s => { it(s, '1').answer = 5; }, 'answer: the answer is not 42 ÷ 7'],
  ['M0191-A', 'a quotient that is not whole (42 ÷ 8)', s => { const i = it(s, '1'); i.keys = ['4', '2', '÷', '8', '=']; i.things[1].count = 8; i.story = 'How much does each friend get when $42 is shared by 8 friends?'; }, 'answer: 42 ÷ 8 is not a whole number'],
  ['M0191-A', 'a dividend over 99 (126 ÷ 7, six keys)', s => { const i = it(s, '1'); i.keys = ['1', '2', '6', '÷', '7', '=']; i.things[0].price = 126; }, 'keys: both numbers must be whole numbers from 2 to 99'],
  ['M0191-A', 'a dividend of 100', s => { const i = it(s, '1'); i.keys = ['1', '0', '0', '÷', '5', '=']; i.things[0].price = 100; i.things[1].count = 5; i.answer = 20; }, 'keys: more than five keys'],
  ['M0191-A', 'the keys in the wrong order (7 ÷ 42, the same things)', s => { it(s, '1').keys = ['7', '÷', '4', '2', '=']; }, 'things: the amount (the first thing\'s price) is not the first number (7)'],
  ['M0191-A', 'the amount is not the dividend', s => { it(s, '1').things[0].price = 40; }, 'things: the amount (the first thing\'s price) is not the first number'],
  ['M0191-A', 'the count is not the divisor', s => { it(s, '1').things[1].count = 6; }, 'things: the count of who shares (the second thing) is not the second number'],
  ['M0191-A', 'one thing only', s => { it(s, '1').things.pop(); }, 'things: a ÷ problem has exactly two things'],
  ['M0191-A', 'the amount has no name', s => { delete it(s, '1').things[0].name; }, 'things: the amount has no "name"'],
  ['M0191-A', 'who shares has no plural', s => { delete it(s, '1').things[1].plural; }, 'things: who shares has no "plural"'],
  ['M0191-A', 'a price on the friends card', s => { it(s, '1').things[1].price = 6; }, 'things: who shares has a price'],
  ['M0191-A', 'a picture on the friends card that is not in the app', s => { it(s, '1').things[1].picture = 'two-friends'; }, 'picture "two-friends" is not in assets/pictures'],
  ['M0191-A', 'a count on the amount card', s => { it(s, '1').things[0].count = 42; }, 'things: the amount has a count'],
  ['M0191-A', 'the story names the friends before the amount', s => { it(s, '1').story = 'How much does each friend get when 7 friends share $42?'; }, 'story: the story names "7 friends" before $42'],
  ['M0191-A', 'the story does not show $42', s => { it(s, '1').story = 'How much does each friend get when the money is shared by 7 friends?'; }, 'story: the story does not show $42'],
  ['M0191-A', 'the story does not say "7 friends"', s => { it(s, '1').story = 'How much does each friend get when $42 is shared by seven friends?'; }, 'story: the story does not say "7 friends"'],
  ['M0191-A', 'a story of two sentences', s => { it(s, '1').story = '$42 is shared by 7 friends. How much does each friend get?'; }, 'story: the story must be one sentence'],
  ['M0191-A', 'a wrong choice with no name', s => { delete it(s, '1').mistakes['35']; }, 'mistakes: the wrong choice 35 has no name'],
  ['M0191-A', 'a name whose value is not the choice (35 called plus)', s => { it(s, '1').mistakes['35'] = 'plus'; }, 'mistakes: 35 is called "plus"'],
  ['M0191-A', '"together" on a ÷ problem', s => { it(s, '1').mistakes['35'] = 'together'; }, 'mistakes: "together" is not a mistake of a ÷ problem'],
  ['M0191-A', 'an extra name', s => { it(s, '1').mistakes['99'] = 'minus'; }, 'mistakes: "99" is not a wrong choice'],
  ['M0191-A', 'a choice of three digits (294)', s => { Object.assign(it(s, '1'), { choices: [294, 6, 7], mistakes: { 294: 'times', 7: 'one' } }); }, 'choices: every choice must be a whole number from 1 to 99'],
  ['M0191-A', 'a × problem on the ÷ sheet', s => { s.items[2] = Object.assign(JSON.parse(JSON.stringify(load('M0190-A').items[2])), { id: '2' }); }, 'sheet: more than one sign on the sheet'],
  ['M0191-A', 'the guided problem has another sign than the scored ones', s => { it(s, 't').keys = ['1', '2', '×', '3', '=']; }, 'sheet: more than one sign on the sheet'],
  ['M0191-A', 'the right card in the same place three times running (3, 3, 3, 1, 2)', s => { it(s, '1').choices = [35, 7, 6]; }, 'sheet: the right card is the 3rd three times running'],
  ['M0191-A', '"the smallest" is right on 3 of 4', s => { Object.assign(it(s, '2'), { choices: [64, 80, 9], mistakes: { 64: 'minus', 80: 'plus' } }); }, 'the wrong rule "the smallest" picks the right card on 3 of the 4'],
  ['M0191-A', '"the 2nd card" is right on 3 of 4', s => { it(s, '2').choices = [8, 9, 80]; }, 'the wrong rule "the 2nd card" picks the right card on 3 of the 4'],
  ['M0191-A', 'the right card is the only one-digit card on 3 of 4', s => {
    Object.assign(it(s, '1'), { choices: [35, 6, 42], mistakes: { 35: 'minus', 42: 'whole' } });
    Object.assign(it(s, '2'), { choices: [64, 80, 9], mistakes: { 64: 'minus', 80: 'plus' } });
    Object.assign(it(s, '3'), { choices: [32, 2, 3], mistakes: { 2: 'digit', 3: 'digit' } });
  }, 'the wrong rule "the only one with its number of digits" picks the right card on 3 of the 4'],
  ['M0191-A', 'two problems with the same answer (54 ÷ 9 = 6 beside 42 ÷ 7 = 6)', s => { const i = it(s, '2'); Object.assign(i, { keys: ['5', '4', '÷', '9', '='], answer: 6, choices: [45, 9, 6], mistakes: { 45: 'minus', 9: 'one' }, story: 'How much does each friend get when $54 is shared by 9 friends?' }); i.things[0].price = 54; i.things[1].count = 9; }, 'have the same answer']
];

/* sheets that must pass as they are, and with a key pressed twice in a row */
const PASS = [
  ['M0146-B', 'as it is', s => s], ['M0146-F', 'as it is', s => s], ['M0190-A', 'as it is', s => s], ['M0191-A', 'as it is', s => s],
  ['M0190-A', 'with 8 × 11 (a key twice in a row: a content choice, not a rule)', s => { const i = it(s, '4'); Object.assign(i, { keys: ['8', '×', '1', '1', '='], answer: 88, choices: [19, 88, 811], mistakes: { 19: 'plus', 811: 'together' }, story: 'How much for 8 juice boxes at $11 each?' }); Object.assign(i.things[0], { count: 8, price: 11 }); }],
  ['M0191-A', 'with 88 ÷ 8 (a key twice in a row: a content choice, not a rule)', s => { const i = it(s, '4'); Object.assign(i, { keys: ['8', '8', '÷', '8', '='], answer: 11, choices: [80, 11, 96], mistakes: { 80: 'minus', 96: 'plus' }, story: 'How much does each friend get when $88 is shared by 8 friends?' }); i.things[0].price = 88; i.things[1].count = 8; }],
  ['M0191-A', 'with a picture on the friends card that is in the app', s => { s.items.forEach(i => { i.things[1].picture = 'sandwich'; }); }]
];

let fail = 0;
for (const [id, what, change] of PASS) {
  const s = load(id); change(s);
  const got = found(s);
  console.log((got.length ? 'FAIL ' : 'ok   ') + id + ' ' + what + ': ' + (got.length ? got.join(' | ') : 'passes'));
  if (got.length) fail++;
}
for (const [id, what, brk, words] of BREAKS) {
  const s = load(id);
  try { brk(s); } catch (e) { console.log('FAIL the break could not be made (' + what + '): ' + e.message); fail++; continue; }
  const got = found(s).filter(x => x.includes(words));
  console.log((got.length ? 'ok   found  ' : 'FAIL MISSED ') + id + '  ' + what + (got.length ? '\n              -> ' + got[0] : '\n              (wanted: ' + words + '; the rules said: ' + found(s).join(' | ') + ')'));
  if (!got.length) fail++;
}
console.log(fail ? `\nFAIL (${fail})` : `\nALL CALCULATOR CONTENT RULES HOLD: ${BREAKS.length} breaks, each found; ${PASS.length} sheets that must pass, pass`);
process.exit(fail ? 1 : 0);
