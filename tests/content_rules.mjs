/* THE CONTENT RULES OF THE MORNING ROUTINE CATCH WHAT THEY ARE FOR. Each break below spoils a copy of the real
   sheet in one way; the rules of tools/morning_rules.mjs must then name it under the rule given. The sheets as
   they are must pass. (A rule that finds nothing in broken data is no rule.)

     node tests/content_rules.mjs        exit code 1 when a break is missed or the real data does not pass */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, checkRaw, STANDINS } from '../tools/morning_rules.mjs';
import TYPE from '../js/types/morning.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = id => JSON.parse(fs.readFileSync(path.join(root, 'content/sheets', id + '.json'), 'utf8'));
const list = STANDINS.map((name, k) => ({ name, girl: k % 3 === 0 }));
const found = (raw, day) => checkRaw(raw).concat(check(TYPE.prepare(raw, { day, roster: list })));
const by = (s, re) => s.items.find(i => re.test(i.ask));
const sched = (s, day) => s.items.filter(i => i.day === day);
const WHICH = { kind: 'panel', ask: 'Which day will be 73°?', answer: 'Tue', hint: 'Pick the day in the weather report.', way: 'Read the number on each day. Find 73.', preview: 'Find a day by its temperature.', choices: undefined, point: undefined };

const BREAKS = [
  ['TIE', 'coldest to warmest asks for a tied place (Monday and Friday are both 71)', s => { s.items.find(i => i.kind === 'order').slot = 0; }, 'A', 'Mon'],
  ['TIE', 'coldest to warmest asks for the last place', s => { const o = s.items.find(i => i.kind === 'order'); o.slot = 4; o.answer = 76; }, 'A', 'Mon'],
  ['ORDER', 'the row starts at its second fair place', s => { const o = s.items.find(i => i.kind === 'order'); o.slot = 2; o.answer = 73; }, 'A', 'Mon'],
  ['THERMOMETER', 'the star sits on the line', s => { s.morning.thermo.star = 70; }, 'A', 'Mon'],
  ['THERMOMETER', 'the count can be read off a written number (50)', s => { s.morning.thermo.value = 50; by(s, /top of the line/).answer = '50°'; }, 'A', 'Mon'],
  ['THERMOMETER', '"Where does 73 go?" comes back', s => { by(s, /up to the star/).ask = 'Tomorrow it will be 73°. Where does 73 go on the thermometer?'; }, 'A', 'Mon'],
  ['VOICE', 'a classmate\'s question has no device voice', s => { delete s.items[3].voice; }, 'A', 'Mon'],
  ['VOICE', 'a question that is not a mark has the device voice', s => { by(s, /^What is the weather today/).voice = 'device'; }, 'A', 'Mon'],
  ['CHOICES', 'number choices out of counting order', s => { by(s, /up to the star/).choices.reverse(); }, 'A', 'Mon'],
  ['TIE', '"Which day will be 76°?" in a week with two days at 76', s => { Object.assign(by(s, /^How warm will it be on Friday/), WHICH, { ask: 'Which day will be 76°?', answer: 'Wed' }); }, 'B', 'Tue'],
  ['TODAY', '"Which day will be 73°?" on the Tuesday itself', s => { Object.assign(by(s, /^How warm will it be on Friday/), WHICH); }, 'B', 'Tue'],
  ['TODAY', '"How warm will it be on Monday?" asked on a Tuesday', s => { Object.assign(by(s, /^How warm will it be on Friday/), { ask: 'How warm will it be on Monday?', answer: '71°' }); }, 'B', 'Tue'],
  ['TIE', 'the pretend week has two windy days', s => { s.morning.pretend[1].weather = 'windy'; }, 'B', 'Tue'],
  ['TIE', 'two thermometers show 70', s => { s.morning.thermo3[0].value = 70; }, 'B', 'Tue'],
  ['PAGE', 'a sixth scored problem on a page', s => { const k = s.items.findIndex(i => i.kind === 'order'), hw = by(s, /^How warm/); s.items.splice(k, 0, { ...hw, ask: 'How warm will it be on Thursday?' }, { ...hw, ask: 'How warm will it be on Friday?', answer: '71°' }, { ...hw, ask: 'How warm will it be on Tuesday?', answer: '73°' }); }, 'A', 'Mon'],
  ['DO IT TOGETHER', 'a page whose first question is not guided', s => { delete by(s, /^Today is December/).guided; }, 'A', 'Mon'],
  ['DO IT TOGETHER', 'his own row is not guided', s => { delete s.items[0].guided; }, 'A', 'Mon'],
  ['DO IT TOGETHER', 'a second guided question on a page', s => { by(s, /^What is tomorrow/).guided = true; }, 'A', 'Mon'],
  ['NO SIGN-IN', 'a sign-in card comes back', s => { s.items.unshift({ kind: 'cards', scored: false, ask: 'Sign in. Pick your name.', choices: [{ text: 'A B' }, { text: '{fullname}' }, { text: 'C D' }], answer: '{fullname}', part: 0 }); }, 'A', 'Mon'],
  ['ATTENDANCE', 'the content knows an absence', s => { s.morning.attendance.absent = ['Kai']; }, 'A', 'Mon'],
  ['ATTENDANCE', 'a mark has a right answer', s => { s.items[3].answer = 'absent'; }, 'A', 'Mon'],
  ['ATTENDANCE', 'a mark is scored', s => { delete s.items[4].scored; }, 'A', 'Mon'],
  ['ATTENDANCE', 'only six classmates are marked', s => { s.items.splice(7, 1); }, 'B', 'Tue'],
  ['ROSTER', 'a classmate is named in a question', s => { s.items[2].ask = 'Is Ben here today?'; }, 'A', 'Mon'],
  ['ROSTER', 'a name stands beside {who} in a question', s => { s.items[2].ask = 'Is {who} here today, Quin?'; }, 'A', 'Mon'],
  ['ROSTER', 'the names are not taken from the iPad', s => { delete s.morning.attendance.roster; }, 'B', 'Tue'],
  ['ROSTER', 'the content holds a class list', s => { s.morning.attendance.mates = ['Quin', 'Rae']; }, 'B', 'Tue'],
  ['ROSTER', 'the spoken line of the roll names a person', s => { s.items[1].rollSay = 'Is {who} here today?'; }, 'A', 'Mon'],
  ['COUNT', 'the count has a fixed answer', s => { by(s, /^How many people/).answer = '6'; }, 'A', 'Mon'],
  ['COUNT', 'no count problem on the page', s => { s.items.splice(s.items.findIndex(i => i.count), 1); }, 'B', 'Tue'],
  ['PAGE', 'the attendance page has only two cards', s => { s.items.splice(1, 7); }, 'A', 'Mon'],
  ['NOW FLAG', 'the Now flag is on the line from the start', s => { delete sched(s, 'Mon').find(i => /^What comes next/.test(i.ask)).flag; }, 'A', 'Mon'],
  ['CLOCK', 'the clock shows a start time', s => { s.morning.schedules.Mon.now = '9:33'; }, 'A', 'Mon'],
  ['CLOCK', 'a late clock on a day that is not marked pretend', s => { delete s.morning.schedules.Thu.pretend; }, 'B', 'Thu'],
  ['NEXT', 'the next activity is not the first card after the clock\'s time', s => { sched(s, 'Tue').find(i => /^What comes next/.test(i.ask)).answer = 'Art'; }, 'B', 'Tue'],
  ['REPEATED NAME', 'FAST is asked about', s => { sched(s, 'Fri')[3].ask = 'Today is Friday. What do we do after FAST?'; }, 'A', 'Fri'],
  ['WEDNESDAY', 'a schedule page on a Wednesday', s => { s.morning.schedules.Wed = JSON.parse(JSON.stringify(s.morning.schedules.Mon)); s.morning.schedules.Wed.day = "Wednesday's schedule"; s.morning.scheduleNone = []; sched(s, 'Mon').forEach(i => s.items.push({ ...i, day: 'Wed', id: 'w' + i.id })); }, 'A', 'Wed'],
  ['SCHEDULE', 'a schedule question that says no day', s => { delete sched(s, 'Mon')[1].day; }, 'A', 'Mon'],
  ['SCHEDULE', 'a schedule under the wrong day', s => { s.morning.schedules.Mon.day = "Friday's schedule"; }, 'A', 'Mon'],
  ['PUBLIC', 'a schedule card with a room', s => { s.morning.schedules.Tue.cards[2].room = '12'; }, 'B', 'Tue'],
  ['PUBLIC', 'an activity that is not on the list', s => { s.morning.schedules.Tue.cards[2].name = 'Mr. Example'; }, 'B', 'Tue'],
  ['REPORTER', 'the reporter is right', s => { by(s, /weather on Friday/).says = 'Friday will be sunny!'; }, 'B', 'Tue']
];

let fail = 0;
for (const [id, days] of [['R0001-A', ['Mon', 'Fri', 'Wed']], ['R0001-B', ['Tue', 'Thu']]]) for (const d of days) {
  const got = found(load(id), d);
  console.log((got.length ? 'FAIL ' : 'ok   ') + id + ' on ' + d + ' as it is: ' + (got.length ? got.join(' | ') : 'passes'));
  if (got.length) fail++;
}
for (const [rule, what, brk, form, day] of BREAKS) {
  const s = load('R0001-' + form);
  try { brk(s); } catch (e) { console.log('FAIL the break could not be made (' + what + '): ' + e.message); fail++; continue; }
  const got = found(s, day).filter(x => x.startsWith(rule + ':'));
  console.log((got.length ? 'ok   found  ' : 'FAIL MISSED ') + rule.padEnd(15) + what + (got.length ? '\n              -> ' + got[0].slice(rule.length + 2) : ''));
  if (!got.length) fail++;
}
/* ======== BEGIN say-sentence (What Do You Say at Mata Mart?): content rules 1 to 20 of tools/check_content.mjs ========
   Each break spoils a copy of E0105-A in one way; tools/check_content.mjs, run on a scratch copy of the site that holds
   the broken sheet, must name it under that rule ("rule N: ..."). The sheet as it is must pass.
   Rule 13's "the middle number" has no break: a form problem has as many item fields as count fields, so the count
   fields are never more than half of the scored choice sets and that one rule can never get more than half. */
{
  const { execFileSync } = await import('node:child_process');
  const os = await import('node:os');
  const SS = 'E0105-A';
  const ssItem = (s, id) => s.items.find(i => i.id === id);
  const ssField = (s, id) => ssItem(s, '3').slip.fields.find(f => f.id === id);
  const SS_BREAKS = [
    [1, 'problem 2 practises "greeting"', s => { ssItem(s, '2').practises = 'greeting'; }],
    [2, 'a scene line of 9 words', s => { ssItem(s, '1').scene = 'The customer looks all over the store for water.'; }],
    [3, 'problem 1 has no picture', s => { delete ssItem(s, '1').picture; }],
    [3, 'the slip has one field only (the count field taken off)', s => { ssItem(s, '3').slip.fields.pop(); }],
    [3, 'the slip\'s fields in the order count, item', s => { ssItem(s, '3').slip.fields.reverse(); }],
    [4, 'problem 2\'s customer line "Are the chips $2?"', s => { ssItem(s, '2').says = 'Are the chips $2?'; }],
    [5, 'two cards with the same text', s => { const c = ssItem(s, '1').choices; c[1] = { ...c[0] }; }],
    [5, 'the item field with "chips" twice', s => { const f = ssField(s, 'item'); f.choices[2] = { text: 'chips', thing: 'chips' }; }],
    [5, 'problem 3 has a choices list and an answer of its own', s => { const i = ssItem(s, '3'); i.choices = ssItem(s, '1').choices; i.answer = 'Yes, we have water here.'; }],
    [6, 'the "$5" card says "$3" (its price stays 5)', s => { ssItem(s, '2').choices.find(c => c.price === 5).text = 'The chips are $3 a bag.'; }],
    [6, 'the slip choice "sodas" for the thing soda', s => { const f = ssField(s, 'item'); f.choices.find(c => c.thing === 'soda').text = 'sodas'; f.answer = 'sodas'; }],
    [6, 'the slip choice "two" for the count 2', s => { const f = ssField(s, 'count'); f.choices.find(c => c.count === 2).text = 'two'; f.answer = 'two'; }],
    [7, 'the answer is a wrong card\'s text', s => { ssItem(s, '1').answer = 'Yes, we have chips here.'; }],
    [7, 'the item field\'s answer is "chips"', s => { ssField(s, 'item').answer = 'chips'; }],
    [7, 'a count field with no 2 in it (3, 4, 1)', s => { const f = ssField(s, 'count'); f.choices = [{ text: '3', count: 3 }, { text: '4', count: 4 }, { text: '1', count: 1 }]; f.answer = '4'; }],
    [8, 'a card with two wrong facts ("The soda is $5 a bag." on problem 2)', s => { const c = ssItem(s, '2').choices; c[c.findIndex(x => x.price === 5)] = { text: 'The soda is $5 a bag.', for: 'price', thing: 'soda', price: 5 }; }],
    [9, 'problem 1 with two wrong-item cards and no card for another moment', s => { const c = ssItem(s, '1').choices; c[2] = { text: 'Yes, we have soda here.', for: 'have', thing: 'soda' }; }],
    [9, 'the wrong number 5 in place of 3 (3 away)', s => { const f = ssField(s, 'count'); f.choices[0] = { text: '5', count: 5 }; }],
    [9, 'the wrong number 0 in place of 1 (less than 1)', s => { const f = ssField(s, 'count'); f.choices[2] = { text: '0', count: 0 }; }],
    [10, 'a card of 43 characters beside cards of 24', s => { ssItem(s, '1').choices[1].text = 'Yes, we have chips here, by the front door.'; }],
    [10, 'the slip item "watermelon" (10 characters) beside "soda" (4)', s => { const f = ssField(s, 'item'); f.choices[0] = { text: 'watermelon', thing: 'watermelon' }; }],
    [11, 'a picture that is not in the app', s => { ssItem(s, '1').picture = 'water-unicorn'; }],
    [11, 'problem 2 with who: "classmate-girl"', s => { ssItem(s, '2').who = 'classmate-girl'; }],
    [12, 'the sheet without problem 3 (no scored form)', s => { s.items = s.items.filter(i => i.id !== '3'); }],
    [13, 'the right cards of 1, 2 and 4 made the one longest (3 of 5)', s => {
      for (const [id, from, to] of [['1', 'Yes, we have water here.', 'Yes, we have water in here.'], ['2', 'The chips are $2 a bag.', 'The chips are $2 a bag now.'], ['4', 'You\'re welcome. Goodbye!', 'You\'re welcome. Goodbye now!']]) {
        const i = ssItem(s, id); i.choices.find(c => c.text === from).text = to; i.answer = to;
      } }],
    [14, 'the goodbye card "You\'re welcome. Goodbye!" tagged for arrive', s => { ssItem(s, 't').choices.find(c => c.for === 'leave').for = 'arrive'; }],
    [14, 'problem 1\'s card B is "2 chips, here you go." (starts with a digit: marks order)', s => { ssItem(s, '1').choices[1].text = '2 chips, here you go.'; }],
    [15, 'the customer line "Thank you!" under the moment arrive', s => { ssItem(s, 't').says = 'Thank you!'; }],
    [15, 'problem 3\'s customer line "I want sodas, please." (no number)', s => { ssItem(s, '3').says = 'I want sodas, please.'; }],
    [16, 'problem 1 with the picture "chips"', s => { ssItem(s, '1').picture = 'chips'; }],
    [17, 'fixedOrder: true', s => { s.fixedOrder = true; }],
    [18, 'problem 4\'s third card is Do it together\'s third card (the same three)', s => { ssItem(s, '4').choices[2] = { ...ssItem(s, 't').choices[2] }; }],
    [18, 'a copy of problem 3 added as a problem 5', s => { s.items.push({ ...JSON.parse(JSON.stringify(ssItem(s, '3'))), id: '5', label: '5' }); }],
    [19, 'problem 4\'s third card is "The chips are $2 a bag." (both wrong cards were right answers before)', s => { ssItem(s, '4').choices[2] = { text: 'The chips are $2 a bag.', for: 'price', thing: 'chips', price: 2 }; }],
    [20, 'the wrong item "chips" on the slip replaced by "juice" (the thing of no problem)', s => { const f = ssField(s, 'item'); f.choices[f.choices.findIndex(c => c.thing === 'chips')] = { text: 'juice', thing: 'juice' }; }]
  ];
  /* a scratch copy of the site: the tools and content copied, the rest linked (js, assets, index.html); the sheet's file is the broken one */
  const ssRun = sheet => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-ss-rules-'));
    try {
      for (const d of ['js', 'assets']) fs.symlinkSync(path.join(root, d), path.join(dir, d));
      fs.copyFileSync(path.join(root, 'assets.lock.json'), path.join(dir, 'assets.lock.json'));
      fs.symlinkSync(path.join(root, 'index.html'), path.join(dir, 'index.html'));   // check_content reads the home page's pictures from it too
      fs.cpSync(path.join(root, 'tools'), path.join(dir, 'tools'), { recursive: true });
      fs.cpSync(path.join(root, 'content'), path.join(dir, 'content'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'content', 'sheets', SS + '.json'), JSON.stringify(sheet, null, 1));
      let out = '';
      try { out = execFileSync(process.execPath, [path.join(dir, 'tools', 'check_content.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
      catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); }
      return out.split('\n').filter(l => l.startsWith(SS + '.json')).map(l => l.slice(SS.length + 7));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };
  const got0 = ssRun(load(SS));
  console.log((got0.length ? 'FAIL ' : 'ok   ') + SS + ' as it is: ' + (got0.length ? got0.join(' | ') : 'passes'));
  if (got0.length) fail++;
  for (const [n, what, brk] of SS_BREAKS) {
    const s = load(SS);
    try { brk(s); } catch (e) { console.log('FAIL the break could not be made (' + what + '): ' + e.message); fail++; continue; }
    const got = ssRun(s).filter(x => x.includes('rule ' + n + ': '));
    console.log((got.length ? 'ok   found  ' : 'FAIL MISSED ') + ('rule ' + n).padEnd(15) + what + (got.length ? '\n              -> ' + got[0] : ''));
    if (!got.length) fail++;
  }
  BREAKS.push(...SS_BREAKS);
}
/* ======== END say-sentence ======== */

console.log(fail ? `\nFAIL (${fail})` : `\nALL CONTENT RULES HOLD: ${BREAKS.length} breaks, each found; the sheets as they are pass on every one of their days`);
process.exit(fail ? 1 : 0);
