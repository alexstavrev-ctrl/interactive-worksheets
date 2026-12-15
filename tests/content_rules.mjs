/* THE CONTENT RULES OF THE MORNING ROUTINE CATCH WHAT THEY ARE FOR. Each break below spoils a copy of the real
   sheet in one way; the rules of tools/morning_rules.mjs must then name it under the rule given. The sheets as
   they are must pass. (A rule that finds nothing in broken data is no rule.)

     node tests/content_rules.mjs        exit code 1 when a break is missed or the real data does not pass */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, checkRaw, STANDINS } from '../tools/morning_rules.mjs';
import { todayData } from '../js/types/morning-today.js';
import { orderPlan } from '../js/types/morning.js';
import { fixture } from './morning-fixture.mjs';
import TYPE from '../js/types/morning.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = id => { const s = todayData(JSON.parse(fs.readFileSync(path.join(root, 'content/sheets', id + '.json'), 'utf8')), fixture(), orderPlan);
  // Mutate resolved questions so preparation cannot repair the intentionally broken answers.
  s.items.forEach(i => { i.resolvedDynamic = i.dynamic; delete i.dynamic; }); return s; };
const list = STANDINS.map((name, k) => ({ name, girl: k % 3 === 0 }));
const found = (raw, day) => { const run = TYPE.prepare(raw, { ...fixture(), day, roster: list }); run.items.forEach(i => { i.dynamic = i.resolvedDynamic; delete i.resolvedDynamic; }); return checkRaw(raw).concat(check(run)); };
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
  ['TODAY', '"Which day will be 73°?" on the Tuesday itself', s => { Object.assign(by(s, /^How warm will it be on Friday/), WHICH, { ask: 'How warm will it be on Monday?', answer: '71°' }); }, 'B', 'Tue'],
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
console.log(fail ? `\nFAIL (${fail})` : `\nALL CONTENT RULES HOLD: ${BREAKS.length} breaks, each found; the sheets as they are pass on every one of their days`);
process.exit(fail ? 1 : 0);
