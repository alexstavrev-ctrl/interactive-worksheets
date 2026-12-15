import { mockWeather } from './morning-fixture.mjs';
/* THE VOICE RULE, checked in a real browser (Playwright + Chromium).

     node tests/voice.mjs                 everything
     node tests/voice.mjs --only hear     only the checks whose name has "hear" in it
     node tests/voice.mjs --base http://127.0.0.1:8765

   The rule (the teacher's, 2026-12-02, for every interactive worksheet; engine/runner.js, THE VOICE):
   by itself the voice reads the problem once, and says a count where the way is shown. Everything else is only
   written; while a look step or an answer waits, the writing a sheet hands over (its question, a story, a printed
   reminder) and the line at the bottom can be picked to hear them (engine/hear.js). Lines that pass go by.

   What must be true:
   1. LEVELS. With the Menu's "Voice by itself" on its default the voice says exactly: the directions, each
      problem's line once, and the counts of the way (after a miss, on Help, in "Do it together", in practice).
      On "Problem once, nothing else": no count. On "Nothing by itself": nothing at all.
   2. NO COUNT, NOTHING SAID. On the sheets whose way has no count (the two time sheets, the calculator, the
      reading sheet) nothing is said after a miss, and no problem is read a second time. The reading sheet never
      reads a line of its story by itself, because every line is an answer (the teacher's rule of 2026-12-02: an
      answer is never read aloud by itself), also when its data asks for it.
   3. PICK TO HEAR. Holding the pointer still on a piece of writing reads it once; not again while the pointer
      rests there; not when the pointer only passes over it or moves along it; not when the writing came up under
      the resting pointer. A click reads it at once. Hearing never scores, never picks an answer, and every use is
      counted in the record ("read aloud used"). With the voice off nothing can be picked to hear.
      The grid's sample is read by a click or a tap ONLY, never from a resting pointer, because its count holds
      the answer (see 5); it is the one piece of writing with no way to hear it by a hold. (The story lines of
      the reading sheet are not read by a hold on their words either, because there a hold picks the line as
      his answer; a hold on a line's speaker button reads it: see 8.)
   4. A reading stops when the writing is picked again, and when an answer is picked (at real speed).
   5. THE RECORD. A wrong first pick is in the record also when "End sheet" comes in the middle of its
      correction. "Count aloud" makes an answer "with help", and the record says "count aloud on" when a count
      was really given to him, whatever the switch says afterwards (and never when no count was given).
      A look step ends when the aide switches it off.
      Writing whose reading gives him the way (the grid's sample count), clicked or tapped to hear it while a
      scored blank is open, makes that blank "with help" too once a number of the count was said, and the record
      names it ("sample count heard"). A pointer that rests on the sample reads nothing and costs nothing, and
      so does a reading that is stopped before its first number.
      A student's history never holds another student's sessions or a test link's; a scores link brings a
      session that has gone further up to date. The Scores page keeps one student together the same way (a
      name however it was typed), so its goal count is the history's; a test link's session is no point of its
      chart, and the CSV row of one says so in its score cell.
   6. THE END PAGE says nothing by itself; its line can be picked to hear it.
   7. WRITTEN LINES. A line that is only written stays long enough to read it (about 100 words a minute). The
      line that teaches does not pass: after a miss the last line of the way stays while he picks, and after a
      second miss the line that tells the answer stays with "Pick it to go on."; both can be picked to hear
      them, the second as the two recorded lines it is made of.
      Two kinds of line wait only as long as saying them would take, because nobody has to read them in that
      time: a problem's own line whose words stand on the page, when it is not said (the directions, which
      pass, keep their reading time), and "Count with me.", which stays up over its count.
   8. NOTHING TWICE IN A ROW. The first problem of a sheet has the directions read, not also its own line, where
      the two say the same (Pay at Mata Mart: there the line names the price, so it is written at the bottom
      after the directions, and not said). A speaker button of the reading sheet reads its line once for one
      visit of the pointer.

   It starts its own web server on a free port unless --base is given. Exit code 1 when a check fails. */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const only = String(arg('only', ''));
let base = arg('base', ''), srv = null;
if (!base) { srv = await serve(root); base = 'http://127.0.0.1:' + srv.address().port; }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-voice-'));
const DWELL = 350;                       // the hold time of these runs (ms)
const HOLD = 950;                        // how long the robot holds: well past the hold time
const CUE = "problem: Let's do it together first.";   // said right after the directions when the first problem is "Do it together" (Alex, 12/04/2026)
const AWAY = 400;                        // how long the pointer stays away to have LEFT a target: well past a slip (engine/access.js GRACE, 220 ms)
const sheetData = id => JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', id + '.json'), 'utf8'));

/* ---------- small helpers ---------- */
const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };

/* one robot run of a whole sheet (tests/robot.mjs); resolves with its result and the lines the voice said */
function robot(sheet, how, plan, says) {
  return new Promise(resolve => {
    const file = path.join(tmp, [sheet, how, plan, says || 'default'].join('-') + '.json');
    const a = ['tests/robot.mjs', '--sheet', sheet, '--how', how, '--plan', plan, '--base', base, '--quiet', '--spoken', file, '--max', '300'];
    if (says) a.push('--says', says);
    const c = spawn(process.execPath, a, { cwd: root });
    let out = '';
    c.stdout.on('data', d => { out += d; });
    c.on('close', () => {
      let r = null, spoken = [];
      try { r = JSON.parse(out.trim().split('\n').pop()); } catch (e) { /* crashed */ }
      try { spoken = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* none */ }
      resolve({ r, spoken });
    });
  });
}
const sound = run => { ok(run.r, 'the robot crashed'); ok(run.r.finished, 'the sheet did not finish'); eq(run.r.errors, [], 'page errors'); };

const browser = await chromium.launch();
/* open the app on a fresh device (nothing stored), with these saved Menu settings, and press Start.
   init: a function that runs in the page before the app does (WATCH) */
async function open(query, saved, init) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  if (/sheet=R0001/.test(query)) await mockWeather(page, new URLSearchParams(query).get('date') || '2026-12-07');
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (saved) await page.addInitScript(v => { try { if (!localStorage.getItem('iw1.settings')) localStorage.setItem('iw1.settings', JSON.stringify(v)); } catch (e) { /* no storage */ } }, saved);
  if (init) await page.addInitScript(init);
  await page.goto(base + '/index.html?' + query);
  if (!/screen=none/.test(query)) {
    await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
    await page.click('#startbtn');
    await rest(page);
  }
  return { page, errors, close: () => context.close() };
}
/* (runs in the page, from its first moment) keeps every line that comes up at the bottom with its time (__lines),
   and the times at which answers opened (__opened): what a sheet did before the robot could look */
const WATCH = () => {
  window.__lines = []; window.__opened = [];
  let last = '', open = false;
  new MutationObserver(() => {
    const c = document.getElementById('coachtext'), now = Math.round(performance.now()), text = c ? c.textContent : '';
    if (text !== last) { last = text; if (text) window.__lines.push([now, text]); }
    const is = !!document.querySelector('#play [data-t="ok"][data-armed]');
    if (is !== open) { open = is; if (is) window.__opened.push(now); }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-armed'] });
};
const watched = page => page.evaluate(() => ({ lines: window.__lines.slice(), opened: window.__opened.slice() }));
const spoken = page => page.evaluate(() => (window.__spoken || []).slice());
const heard = page => page.evaluate(() => (window.__heard || []).slice());
const heardLines = page => page.evaluate(() => (window.__heardLines || []).slice());
const bottom = page => page.evaluate(() => (document.getElementById('coachtext') || {}).textContent || '');
const lastSession = page => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all[all.length - 1] || null; });
async function box(page, sel) { const b = await page.locator(sel).first().boundingBox(); ok(b, 'not on the page: ' + sel); return b; }
async function centre(page, sel) { const b = await box(page, sel); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
/* move the pointer onto something the way a hand does (a few steps), and keep it there */
async function holdOn(page, sel, ms = HOLD) {
  const c = await centre(page, sel);
  await page.mouse.move(c.x - 30, c.y - 12); await page.mouse.move(c.x - 7, c.y - 3, { steps: 3 }); await page.mouse.move(c.x, c.y, { steps: 2 });
  await page.waitForTimeout(ms);
}
/* take the pointer to a place at the edge of the page where nothing can be picked or heard, and nothing is near */
async function rest(page) {
  const at = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('[data-armed], .tgt, .touchme, .ask, .hear, #coach')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    const free = (x, y) => !boxes.some(r => x > r.left - 40 && x < r.right + 40 && y > r.top - 40 && y < r.bottom + 40);
    for (const x of [innerWidth - 8, 8]) for (let y = Math.round(innerHeight / 2); y > 90; y -= 16) if (free(x, y)) return [x, y];
    for (const x of [innerWidth - 8, 8]) for (let y = Math.round(innerHeight / 2); y < innerHeight - 90; y += 16) if (free(x, y)) return [x, y];
    return [innerWidth - 4, 90];
  });
  await page.mouse.move(at[0], at[1], { steps: 2 });
  await page.waitForTimeout(60);
}
/* a look step: every thing that has to be touched, touched by a hold */
async function touchAll(page) {
  for (let n = 0; n < 12; n++) {
    if (!(await page.locator('#play .touchme[data-armed]').count())) break;
    await holdOn(page, '#play .touchme[data-armed]', 520);
  }
  await rest(page);
}
const answersOpen = page => page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 15000 });
const PAUSE = 520;                       // the page ignores clicks for a moment after a pick: wait this long before the next click
/* click a wrong answer, and wait until the answers are open again (the way has been shown, or the answer) */
async function missByClick(page) {
  await page.waitForSelector('#play [data-t="x"][data-armed]', { timeout: 15000 });
  await page.waitForTimeout(PAUSE);
  const n = await page.locator('#play [data-t="x"].no, #play [data-t="x"].soft').count();
  await page.locator('#play [data-t="x"][data-armed]').first().click({ force: true });
  await page.waitForFunction(k => document.querySelectorAll('#play [data-t="x"].no, #play [data-t="x"].soft').length > k, n, { timeout: 3000 });   // the wrong pick was taken
  await answersOpen(page);
  await page.waitForTimeout(120);
}
/* play what is left of a sheet by clicks, every answer right, to its end page */
async function finishByClicks(page) {
  for (let n = 0; n < 400; n++) {
    if (await page.locator('#result:not([hidden])').count()) return;
    const t = page.locator('#play .touchme[data-armed], #play [data-t="ok"][data-armed]').first();
    if (await t.count()) { await t.click({ force: true, timeout: 1500 }).catch(() => {}); await page.waitForTimeout(480); } else await page.waitForTimeout(30);
  }
  throw new Error('the sheet did not reach its end page');
}

/* ---------- the checks ---------- */
const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

/* 1. LEVELS, on Total the Bills (a sheet whose way is a count) */
{
  const s = sheetData('M0121-G'), guided = s.items.filter(i => i.guided), scored = s.items.filter(i => !i.guided);
  const counts = it => it.bills.map((b, k) => 'count: ' + it.bills[0] * (k + 1));
  const dir = ['problem: ' + s.directions, CUE], ask = 'problem: How much?';     // the directions, then the "Do it together" cue
  const right = [...dir, ...guided.flatMap(counts), ...scored.map(() => ask)];
  /* after a miss (or Help) the count is said; the missed problems come back in practice (four at most), where the
     way is shown first: the count again, but the problem is not read a second time */
  const missed = [...dir, ...guided.flatMap(counts), ...scored.flatMap(it => [ask, ...counts(it)]), ...scored.slice(0, 4).flatMap(counts)];
  /* the same with a wrong first pick everywhere, also in "Do it together" and in practice: there the way is shown
     first and again after the miss, so each of those counts is said twice */
  const twice = it => [...counts(it), ...counts(it)];
  const missedAll = [...dir, ...guided.flatMap(twice), ...scored.flatMap(it => [ask, ...counts(it)]), ...scored.slice(0, 4).flatMap(twice)];
  const problemOnly = [...dir, ...scored.map(() => ask)];
  check('levels: default, every answer right: the problem once, and the count of "Do it together"', async () => { const run = await robot('M0121-G', 'click', 'right'); sound(run); eq(run.spoken, right, 'what the voice said'); });
  check('levels: default, every first pick wrong: the count after each miss, and in practice', async () => { const run = await robot('M0121-G', 'click', 'wrong1'); sound(run); eq(run.spoken, missedAll, 'what the voice said'); });
  check('levels: default, Help first: the count on Help, and in practice', async () => { const run = await robot('M0121-G', 'hover', 'help'); sound(run); eq(run.spoken, missed, 'what the voice said'); });
  check('levels: "Problem once, nothing else": no count, also after a miss', async () => { const run = await robot('M0121-G', 'click', 'wrong1', 'problem'); sound(run); eq(run.spoken, problemOnly, 'what the voice said'); });
  check('levels: "Nothing by itself": nothing', async () => { const run = await robot('M0121-G', 'click', 'wrong2', 'none'); sound(run); eq(run.spoken, [], 'what the voice said'); });
}

/* 2. the sheets whose way has no count */
for (const id of ['M0147-A', 'M0133-D', 'M0134-D', 'M0146-B', 'E0063-D']) {
  check('no count, nothing said: ' + id + ', every answer had to be shown', async () => {
    const run = await robot(id, 'click', 'wrong2'); sound(run);
    const s = sheetData(id), other = run.spoken.filter(l => !l.startsWith('problem: '));
    eq(other, [], 'lines the voice said that are not the problem');
    /* each problem's own line once: never more lines than the directions, the "Do it together" cue and one for each problem */
    ok(run.spoken.length <= 1 + (s.items[0].guided ? 1 : 0) + s.items.length, 'the voice read ' + run.spoken.length + ' lines for ' + s.items.length + ' problems');
    if (s.type === 'find-sentence') eq(run.spoken.length, new Set(run.spoken).size, 'a question was read twice');
  });
}

/* What's Going On Now?, exactly: the directions at the first problem (they ask what its question asks), then "What
   is going on now?" once for each scored problem. Nothing else, also when every first pick is wrong (the way is
   written only) and in practice (a problem is not read again there) */
{
  const s = sheetData('M0147-A'), want = ['problem: ' + s.directions, CUE, ...s.items.filter(i => !i.guided).map(() => 'problem: What is going on now?')];
  check('exactly what is said: What\'s Going On Now?, every answer right: the directions, then "What is going on now?" once for each scored problem', async () => { const run = await robot('M0147-A', 'click', 'right'); sound(run); eq(run.spoken, want, 'what the voice said'); });
  check('exactly what is said: What\'s Going On Now?, every first pick wrong: the same, nothing for the way and nothing in practice', async () => { const run = await robot('M0147-A', 'click', 'wrong1'); sound(run); eq(run.spoken, want, 'what the voice said'); });
}

/* the reading sheet: every line of the story is an answer, and an answer is never read by itself (the teacher's
   rule of 2026-12-02 for every game and worksheet). So the story is not read by itself, also not on a sheet whose
   data asks for it with "storyAloud": "first" (an option of the first build): the data is changed on its way here */
check('no answer read by itself: the reading sheet does not read a line of its story by itself, also when its data says "storyAloud": "first"', async () => {
  const s = sheetData('E0063-D'), it = s.items[1];
  const context = await browser.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.route('**/content/sheets/E0063-D.json*', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(Object.assign({}, s, { storyAloud: 'first' })) }));
  try {
    await page.goto(base + '/index.html?sheet=E0063-D&seed=7&test=1&hover=0&item=1');
    await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
    await page.click('#startbtn'); await rest(page);
    await answersOpen(page);
    const said = await spoken(page);
    ok(said.includes('problem: ' + it.question), 'the question was not read: ' + JSON.stringify(said));
    eq(said.filter(l => it.sentences.some(x => l.endsWith(': ' + x))), [], 'lines of the story the voice said by itself');
    eq(errors, [], 'page errors');
  } finally { await context.close(); }
});

/* the two schedule sheets: every card is an answer, and reading the clocks is what they score, so no card, no name
   on a card and no clock can be picked to hear it. By click: the pointer rests on the clock of the time now and on
   every card's clock, and nothing is said; then a click on the right card is his answer. By hover: the look step
   (a hold on the clock of the time now) says nothing, a hold on that clock again afterwards says nothing and picks
   nothing, and a hold on the right card is his answer. Either way the voice says nothing by itself while he looks
   and picks, and the record has his answer: right on the first try, by click or by hover, and the card he picked */
for (const how of ['click', 'hover']) {
  check('no answer read by itself: the schedule sheets\' cards and clocks cannot be picked to hear them; ' + how + ': nothing is said while he looks and picks, and his pick is his answer in the record', async () => {
    for (const id of ['M0147-A', 'M0133-D']) {
      const s = sheetData(id), k = s.items.length - 1, it = s.items[k], ans = it.choices.find(c => c.name === it.answer);   // the last problem: after his pick the sheet ends
      const t = await open('sheet=' + id + '&seed=7&test=1&item=' + k + '&' + (how === 'click' ? 'hover=0' : 'hover=1&dwell=' + DWELL));
      const { page } = t;
      try {
        let before = 0;
        if (how === 'hover') {
          await page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });
          eq(await page.locator('#stage .sn-head .touchme').count(), 1, id + ': the look step is the clock of the time now');
          before = (await spoken(page)).length;
          await touchAll(page);
          eq((await spoken(page)).slice(before), [], id + ': what the voice said for the look step');
        }
        await answersOpen(page);
        eq(await page.locator('#stage .choice.hear, #stage .choice .hear, #stage .ck-clock.hear, #stage .ck-clock .hear').count(), 0, id + ': a card or a clock that can be picked to hear it');
        eq(await page.locator('#stage .choice').count(), 4, id + ': cards');
        before = (await spoken(page)).length;
        if (how === 'click') {
          for (let n = 0; n <= 4; n++) { const sel = n ? '#stage .choice:nth-child(' + n + ') .ck-clock' : '#stage .sn-head .ck-clock'; const c = await centre(page, sel); await page.mouse.move(c.x, c.y, { steps: 2 }); await page.waitForTimeout(HOLD); }
          await page.waitForTimeout(PAUSE);
          await page.locator('#play .choice[data-t="ok"][data-armed]').first().click({ force: true });
        } else {
          await holdOn(page, '#stage .sn-head .ck-clock');
          const s0 = await lastSession(page);
          eq(s0 ? (s0.asks || []).length : 0, 0, id + ': answers in the record after a hold on the clock of the time now');
          await holdOn(page, '#play .choice[data-t="ok"][data-armed]');
        }
        await page.waitForFunction(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'), s = all[all.length - 1]; return !!s && (s.asks || []).length > 0; }, null, { timeout: 15000 });
        const a = (await lastSession(page)).asks[0];
        eq([a.out, a.how, a.picks], ['first', how, [ans.name + ' ' + ans.time]], id + ': the record of his answer (how it came out, how he picked, the card he picked)');
        eq((await spoken(page)).slice(before), [], id + ': what the voice said while he looked at the clocks and the cards and picked one');
        eq(t.errors, [], id + ': page errors');
      } finally { await t.close(); }
    }
  });
}

/* 3. PICK TO HEAR (hover, Total the Bills from its first problem with three cards: Part B) */
check('hear: a still hold reads once; resting, passing and following the words read nothing; a click reads; never scored', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=1&dwell=' + DWELL + '&item=3');
  const { page } = t, head = '#stage h2.ask';
  try {
    await page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });      // the look step: the writing can be picked already
    await page.waitForSelector(head + '.hear');
    const before = (await spoken(page)).length;
    await holdOn(page, head);
    eq(await heard(page), ['How much?'], 'a still hold on the question');
    eq((await spoken(page)).slice(before), ['picked: How much?'], 'what the voice said for it');
    await page.waitForTimeout(HOLD);
    eq((await heard(page)).length, 1, 'read again while the pointer rested on it');
    const c = await centre(page, head), b = await box(page, head);
    await page.mouse.move(c.x + 11, c.y + 3, { steps: 2 }); await page.waitForTimeout(HOLD);
    eq((await heard(page)).length, 1, 'read again after the resting pointer shifted a little');
    await rest(page); await page.waitForTimeout(AWAY);
    await holdOn(page, head);
    eq((await heard(page)).length, 2, 'the pointer left and came back: read again');
    await rest(page);
    for (let k = 0; k <= 6; k++) { await page.mouse.move(b.x - 70 + (b.width + 140) * k / 6, c.y); await page.waitForTimeout(40); }   // passing over it
    await page.waitForTimeout(500);
    eq((await heard(page)).length, 2, 'read when the pointer only passed over it');
    await rest(page);
    for (let k = 0; k < 10; k++) { await page.mouse.move(k % 2 ? b.x + b.width - 20 : b.x + 20, c.y, { steps: 2 }); await page.waitForTimeout(140); }   // moving along the words, never off them
    eq((await heard(page)).length, 2, 'read while the pointer moved along the words');
    await rest(page); await page.waitForTimeout(500);
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(200);
    eq((await heard(page)).length, 3, 'a click on the question');
    ok(await page.locator('#play .touchme[data-armed]').count() > 0, 'hearing the question ended the look step');
    eq(await lastSession(page), null, 'hearing the question wrote a score');

    /* the line at the bottom ("Touch each bill and count.") */
    await rest(page);
    await holdOn(page, '#coachtext');
    eq((await heard(page)).slice(-1), ['Touch each bill and count.'], 'a hold on the line at the bottom');

    /* the answer itself: touch the bills, pick the right total. A star, and 4 uses of "read aloud" in the record */
    await touchAll(page);
    await answersOpen(page);
    await page.evaluate(() => { window.__oldAsk = document.querySelector('#stage h2.ask'); });
    await holdOn(page, '#play [data-t="ok"][data-armed]', 700);
    await page.mouse.move(c.x, c.y, { steps: 3 });                                    // and now rest where the next problem's question will come up
    await page.waitForFunction(() => { const h = document.querySelector('#stage h2.ask'); return h && h !== window.__oldAsk && h.classList.contains('hear'); }, null, { timeout: 15000 });
    const s = await lastSession(page);
    eq([s.first, s.answered, s.tts, s.holds, s.clicks], [1, 1, 4, 1, 0], 'the record: first try, answered, read aloud used, holds, clicks');
    await page.waitForTimeout(HOLD);
    eq((await heard(page)).length, 4, 'a question that came up under the resting pointer was read');
    await page.mouse.move(c.x + 11, c.y + 3, { steps: 2 }); await page.waitForTimeout(HOLD);
    eq((await heard(page)).length, 4, 'and read after the pointer shifted a little');
    await rest(page); await page.waitForTimeout(AWAY);
    await holdOn(page, head);
    eq((await heard(page)).length, 5, 'the pointer left and came back: read');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('hear: plain writing is no wider than its words (the empty space beside a line reads nothing)', async () => {
  for (const [id, item] of [['M0121-G', 1], ['M0132-D', 1], ['M0147-A', 1], ['M0133-D', 1], ['M0134-D', 1], ['M0146-B', 1], ['E0063-D', 1]]) {
    const t = await open('sheet=' + id + '&seed=7&test=1&hover=0&item=' + item);
    try {
      await answersOpen(t.page);
      const wide = await t.page.evaluate(() => [...document.querySelectorAll('.hear')].filter(e => !e.matches('.bp-tag, .gf-grid')).map(e => {
        const r = document.createRange(); r.selectNodeContents(e);
        return { what: e.className, box: Math.round(e.getBoundingClientRect().width), words: Math.round(r.getBoundingClientRect().width) };
      }).filter(x => x.box - x.words > 70));
      eq(wide, [], id + ': writing whose box is much wider than its words');
      ok(await t.page.locator('.hear').count() >= 2, id + ': the question and the line at the bottom can be picked');
    } finally { await t.close(); }
  }
});

check('hear: with the voice off nothing can be picked to hear', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=1&dwell=' + DWELL + '&item=1', { voice: false });
  try {
    await t.page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });
    eq(await t.page.locator('.hear').count(), 0, 'writing that can be picked');
    await holdOn(t.page, '#stage h2.ask');
    const c = await centre(t.page, '#stage h2.ask'); await t.page.mouse.click(c.x, c.y); await t.page.waitForTimeout(150);
    eq(await heard(t.page), [], 'what was read');
    eq(await spoken(t.page), [], 'what the voice said');
  } finally { await t.close(); }
});

/* 4. at real speed: a reading stops when it is picked again, and when an answer is picked (the grid's sample: a long
   count, read by a click or a tap only) */
check('hear: at real speed, a reading shows its frame, and stops when picked again or when an answer is picked', async () => {
  const t = await open('sheet=M0112-F&seed=7&marks=1&hover=1&dwell=' + DWELL);
  const { page } = t, sample = '#stage .gf-small', numbers = sample + ' .gf-lit, ' + sample + ' .gf-said';
  const saying = () => page.locator(sample + '.saying').count();
  try {
    await page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 60000 });
    const c = await centre(page, sample);
    await page.mouse.click(c.x, c.y);                                                // he picks the sample
    await page.waitForSelector(sample + '.saying', { timeout: 3000 });
    eq(await heard(page), ['Count by 5s. 5 10 15 20 25 30 35 40 45 50'], 'what a click on the sample reads');
    await page.waitForTimeout(1300);
    ok(await saying(), 'the frame went before the reading was over');
    await page.mouse.click(c.x, c.y);                                                // picked again: it stops
    await page.waitForFunction(sel => !document.querySelector(sel), sample + '.saying', { timeout: 1500 });
    await page.waitForTimeout(900);
    eq(await page.locator(numbers).count(), 0, 'numbers of the sample still lit after the reading was stopped');
    eq(await saying(), 0, 'the reading began again by itself');
    eq((await heard(page)).length, 1, 'readings');
    await rest(page); await page.waitForTimeout(200);
    await page.mouse.click(c.x, c.y);
    await page.waitForSelector(sample + '.saying', { timeout: 3000 });
    await page.waitForSelector(sample + ' .gf-lit', { timeout: 5000 });                // the voice has reached the numbers
    await page.locator('#play [data-t="ok"][data-armed]').first().click({ force: true });   // an answer is picked: the reading stops at once
    await page.waitForFunction(sel => !document.querySelector(sel), sample + '.saying', { timeout: 1500 });
    await page.waitForFunction(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all.length && all[all.length - 1].answered === 1; }, null, { timeout: 5000 });
    const s = await lastSession(page);
    /* numbers of the sample's count were said to him while this blank was open: right, but "with help" (see THE RECORD) */
    eq([s.first, s.helped, s.answered, s.tts], [0, 1, 1, 2], 'the record: first try, with help, answered, read aloud used');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* the same at real speed for a HOLD (the check above reads the sample by a click, the only way the sample is read):
   plain writing, the question of Total the Bills */
check('hear: at real speed, a still hold on the question reads it once, with its frame, and not again while the pointer rests', async () => {
  const t = await open('sheet=M0121-G&seed=7&marks=1&hover=1&dwell=' + DWELL + '&item=3');
  const { page } = t, head = '#stage h2.ask';
  try {
    await page.waitForSelector('#play .touchme[data-armed]', { timeout: 60000 });      // the directions have been read: the look step
    await page.waitForSelector(head + '.hear');
    const c = await centre(page, head);
    await page.mouse.move(c.x - 30, c.y - 12); await page.mouse.move(c.x - 7, c.y - 3, { steps: 3 }); await page.mouse.move(c.x, c.y, { steps: 2 });
    await page.waitForSelector(head + '.saying', { timeout: 3000 });                   // the hold was long enough: the reading has its frame
    eq(await heard(page), ['How much?'], 'a still hold on the question');
    /* (what the voice says for it is listed in test mode only: the check before the last one) */
    await page.waitForFunction(sel => !document.querySelector(sel), head + '.saying', { timeout: 8000 });   // the reading is over
    await page.waitForTimeout(HOLD * 2);
    eq((await heard(page)).length, 1, 'read again while the pointer rested on it');
    ok(await page.locator('#play .touchme[data-armed]').count() > 0, 'hearing the question ended the look step');
    eq(await lastSession(page), null, 'hearing the question wrote a score');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* the grid's sample holds the answer in its count, so a resting pointer never reads it (it is the one piece of
   writing with no way to hear it by a hold): with a pointer that is hard to steer, a rest on it would have the
   app say the count unasked, and that blank would lose its star for something he did not ask for. Only a click
   or a tap reads it. */
check('hear: a pointer resting on the grid\'s sample reads nothing, and that blank stays a first try (only a click or a tap reads the sample)', async () => {
  const t = await open('sheet=M0112-F&seed=3&test=1&hover=1&dwell=' + DWELL + '&item=1');
  const { page } = t, sample = '#stage .gf-small';
  try {
    await page.waitForSelector('#play .gf-card[data-t="ok"][data-armed]', { timeout: 20000 });
    ok(await page.locator(sample + '.hear').count(), 'the sample is not marked as writing he can pick to hear (a click or a tap must still read it)');
    await holdOn(page, sample);                                                       // a rest well past the hold time
    const c = await centre(page, sample);
    await page.mouse.move(c.x + 40, c.y + 6, { steps: 4 }); await page.waitForTimeout(HOLD);   // a small shift, as a resting foot makes, and a rest again
    await page.mouse.move(c.x - 60, c.y - 4, { steps: 4 }); await page.waitForTimeout(HOLD);
    eq(await page.locator(sample + '.dwelling').count(), 0, 'holds filling on the sample');
    eq(await page.locator(sample + '.saying').count(), 0, 'readings going on');
    eq(await heard(page), [], 'what the resting pointer had read');
    await holdOn(page, '#play .gf-card[data-t="ok"][data-armed]', 700);               // the right card, by a hold
    await page.waitForFunction(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all.length && all[all.length - 1].answered === 1; }, null, { timeout: 5000 });
    let s = await lastSession(page);
    eq([s.first, s.helped, s.tts, s.supports.includes('sample count heard'), s.asks.map(a => a.out)], [1, 0, 0, false, ['first']],
      'the record after that blank: first try, with help, read aloud used, "sample count heard", the blank');
    /* and a click on it reads it, in the same hold-to-pick mode */
    await page.waitForSelector('#play .gf-card[data-t="ok"][data-armed]', { timeout: 15000 });
    await page.waitForTimeout(PAUSE);
    await page.mouse.click(c.x, c.y);
    await page.waitForFunction(() => (window.__heard || []).length > 0, null, { timeout: 3000 });
    eq(await heard(page), ['Count by 5s. 5 10 15 20 25 30 35 40 45 50'], 'what a click on the sample reads');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 5. THE RECORD */
check('record: a wrong first pick stays in the record when "End sheet" comes during its correction', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=0&item=3');
  const { page } = t;
  try {
    await page.waitForSelector('#play [data-t="x"][data-armed]', { timeout: 15000 });
    await page.waitForTimeout(520);                                                  // (the page ignores clicks for a moment after a pick: Start was one)
    await page.locator('#play [data-t="x"][data-armed]').first().click({ force: true });
    await page.waitForSelector('#play [data-t="x"].no', { timeout: 3000 });           // the wrong pick was taken
    await page.waitForTimeout(520);
    await page.click('#menubtn'); await page.waitForSelector('#menu:not([hidden])'); await page.waitForTimeout(520);
    await page.locator('#menu button', { hasText: 'End sheet' }).click();
    await page.waitForSelector('#home:not([hidden])', { timeout: 5000 });
    const s = await lastSession(page);
    ok(s, 'the session left no record');
    eq([s.done, s.first, s.missed.length, s.asks.length, s.asks[0].out, s.asks[0].picks.length], [false, 0, 1, 1, 'skip', 1], 'the record: finished, first try, missed, responses, outcome, picks');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('record: "Count aloud" says the count on each bill, and the answer then counts as "with help"', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=1&dwell=' + DWELL + '&item=3', { countAloud: true });
  const { page } = t;
  try {
    await page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });
    const before = (await spoken(page)).length;
    await touchAll(page);
    await answersOpen(page);
    eq((await spoken(page)).slice(before), ['asked: 5', 'asked: 10', 'asked: 15', 'asked: 20', 'asked: 25'], 'what the voice said as the bills were touched');
    ok(await page.locator('#helpbtn').isHidden(), 'the Help button shows although the count was given');
    await holdOn(page, '#play [data-t="ok"][data-armed]', 700);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]').length > 0, null, { timeout: 5000 });
    const s = await lastSession(page);
    eq([s.first, s.helped, s.supports.includes('count aloud on')], [0, 1, true], 'the record: first try, with help, "count aloud on"');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('record: "count aloud on" stays in the record when the switch is turned off before the answer', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=1&dwell=' + DWELL + '&item=3', { countAloud: true });
  const { page } = t;
  try {
    await page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });
    await touchAll(page);                                                            // the count is said on every bill
    await answersOpen(page);
    await page.click('#menubtn'); await page.waitForSelector('#menu:not([hidden])'); await page.waitForTimeout(PAUSE);
    await page.locator('#menu button', { hasText: 'Count aloud' }).click(); await page.waitForTimeout(PAUSE);
    eq(await page.locator('#menu button', { hasText: 'Count aloud' }).getAttribute('aria-pressed'), 'false', 'the switch after the click');
    await page.locator('#menu button', { hasText: 'Back to the sheet' }).click();
    await rest(page); await page.waitForTimeout(PAUSE);
    await answersOpen(page);
    await holdOn(page, '#play [data-t="ok"][data-armed]', 700);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]').length > 0, null, { timeout: 5000 });
    const s = await lastSession(page);
    eq([s.first, s.helped, s.supports.includes('count aloud on')], [0, 1, true], 'the record: first try, with help, "count aloud on"');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('record: no "count aloud on" when the switch is on but no count was given (click only: no look step)', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=0&item=3', { countAloud: true });
  const { page } = t;
  try {
    await answersOpen(page);
    const said = await spoken(page);
    eq(said.filter(l => /^(asked|count): /.test(l)), [], 'counts the voice said');
    await page.waitForTimeout(PAUSE);
    await page.locator('#play [data-t="ok"][data-armed]').first().click({ force: true });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]').length > 0, null, { timeout: 5000 });
    const s = await lastSession(page);
    eq([s.first, s.helped, s.supports.includes('count aloud on')], [1, 0, false], 'the record: first try, with help, "count aloud on"');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('record: the sample grid picked to hear its count while a blank is open makes that blank "with help", and the record says so', async () => {
  const t = await open('sheet=M0112-F&seed=3&test=1&hover=0&item=1');
  const { page } = t;
  const saved = n => page.waitForFunction(k => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'), s = all[all.length - 1]; return !!s && s.answered >= k; }, n, { timeout: 5000 });
  try {
    await page.waitForSelector('#play .gf-card[data-t="ok"][data-armed]', { timeout: 20000 });
    await page.waitForTimeout(PAUSE);
    await page.click('#play .gf-samplerow .gf-grid', { force: true });                       // he picks the sample: the voice says its whole count, the missing number in it
    await page.waitForFunction(() => (window.__heard || []).length > 0, null, { timeout: 3000 });
    eq(await heard(page), ['Count by 5s. 5 10 15 20 25 30 35 40 45 50'], 'what was read on the pick');
    await page.waitForTimeout(PAUSE);
    await page.locator('#play .gf-card[data-t="ok"][data-armed]').first().click({ force: true });   // the right card, on the first pick
    await saved(1);
    let s = await lastSession(page);
    eq([s.first, s.helped, s.tts, s.supports.includes('sample count heard')], [0, 1, 1, true], 'the record after that blank: first try, with help, read aloud used, "sample count heard"');
    eq(s.asks.map(a => a.out), ['help'], 'that blank in the record');
    /* the next blank, with nothing heard: a first try like any other */
    await page.waitForSelector('#play .gf-card[data-t="ok"][data-armed]', { timeout: 15000 });
    await page.waitForTimeout(PAUSE);
    await page.locator('#play .gf-card[data-t="ok"][data-armed]').first().click({ force: true });
    await saved(2);
    s = await lastSession(page);
    eq([s.first, s.helped, s.asks.map(a => a.out)], [1, 1, ['help', 'first']], 'the record after the next blank: first try, with help, the two blanks');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* "with help" is for a count that was really given: the reading begins with "Count by 5s.", which gives nothing
   away, and its first number comes more than a second later. A reading he stops before that (a click that was
   not meant, or the aide's) leaves the blank his own first try; the use of the voice is still counted. */
check('record: at real speed, a reading of the sample stopped before its first number leaves the blank a first try; after a number was said the blank is "with help"', async () => {
  const t = await open('sheet=M0112-F&seed=7&marks=1&hover=0&item=1');
  const { page } = t, sample = '#stage .gf-small', numbers = sample + ' .gf-lit, ' + sample + ' .gf-said';
  const saved = n => page.waitForFunction(k => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'), s = all[all.length - 1]; return !!s && s.answered >= k; }, n, { timeout: 8000 });
  try {
    await page.waitForSelector('#play .gf-card[data-t="ok"][data-armed]', { timeout: 60000 });
    await page.waitForTimeout(PAUSE);
    const c = await centre(page, sample);
    await page.mouse.click(c.x, c.y);                                                // he picks the sample: "Count by 5s." begins
    await page.waitForSelector(sample + '.saying', { timeout: 3000 });
    await page.waitForTimeout(PAUSE + 60);                                            // (the page ignores a click for a moment after a pick)
    eq(await page.locator(numbers).count(), 0, 'numbers said before the reading could be stopped (this check needs "Count by 5s." to last longer than that)');
    await page.mouse.click(c.x, c.y);                                                // picked again: it stops, before any number
    await page.waitForFunction(sel => !document.querySelector(sel), sample + '.saying', { timeout: 1500 });
    eq(await page.locator(numbers).count(), 0, 'numbers said');
    await page.waitForTimeout(PAUSE);
    await page.locator('#play .gf-card[data-t="ok"][data-armed]').first().click({ force: true });   // the right card, on the first pick
    await saved(1);
    let s = await lastSession(page);
    eq([s.first, s.helped, s.tts, s.supports.includes('sample count heard'), s.asks.map(a => a.out)], [1, 0, 1, false, ['first']],
      'the record after the blank whose reading was stopped: first try, with help, read aloud used, "sample count heard", the blank');
    /* the next blank: this time the reading goes on until a number is said */
    await page.waitForSelector('#play .gf-card[data-t="ok"][data-armed]', { timeout: 30000 });
    await page.waitForTimeout(PAUSE);
    await page.mouse.click(c.x, c.y);
    await page.waitForSelector(sample + ' .gf-lit', { timeout: 5000 });
    await page.locator('#play .gf-card[data-t="ok"][data-armed]').first().click({ force: true });
    await saved(2);
    s = await lastSession(page);
    eq([s.first, s.helped, s.tts, s.supports.includes('sample count heard'), s.asks.map(a => a.out)], [1, 1, 2, true, ['first', 'help']],
      'the record after the blank where a number was said: first try, with help, read aloud used, "sample count heard", the two blanks');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('record: a look step ends when the aide switches "Touch first" off in the Menu', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=1&dwell=' + DWELL + '&item=3');
  const { page } = t;
  try {
    await page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });
    await page.click('#menubtn'); await page.waitForSelector('#menu:not([hidden])'); await page.waitForTimeout(520);
    await page.locator('#menu button', { hasText: 'Touch first' }).click(); await page.waitForTimeout(520);
    await page.locator('#menu button', { hasText: 'Back to the sheet' }).click();
    await rest(page);
    await answersOpen(page);
    eq(await page.locator('#play .touchme').count(), 0, 'things still waiting to be touched');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('record: history is one student\'s, with no test sessions; a scores link brings a session up to date', async () => {
  const t = await open('test=1&screen=none');
  try {
    const res = await t.page.evaluate(async () => {
      const m = await import('/js/engine/store.js');
      m.clearSessions(); m.saveProfile({ name: 'Sam' });
      const mk = (id, student, supports, extra) => Object.assign({ v: 1, id, sheet: 'X1', title: 'X', type: 't', packet: '', student, start: '2026-12-01T10:00:0' + id.slice(-1) + '.000Z', end: null, secs: 5,
        done: true, mode: 'click', dwellMs: 1500, supports, goalPct: 80, scored: 5, answered: 5, first: 4, helped: 0, fixed: 1, shown: 0, skipped: 0, pct: 80, fast: 0, slowDowns: 0, tts: 0, clicks: 5, holds: 0, missed: [], asks: [] }, extra);
      m.addSession(mk('a1', 'Sam', [])); m.addSession(mk('a2', 'Ana', [])); m.addSession(mk('a3', 'sam ', ['test mode'])); m.addSession(mk('a4', ' SAM', []));
      m.addSession(mk('a5', 'Sam', [], { done: false, answered: 2, first: 2, fixed: 0, pct: 40 }));
      const hist = m.history('X1').map(s => s.id), run = m.streakAtGoal('X1');
      const further = m.mergeSessions([mk('a5', 'Sam', [])]);                                        // the same session, finished since
      const behind = m.mergeSessions([mk('a1', 'Sam', [], { done: false, answered: 1, first: 1, fixed: 0 })]);   // an older copy of one that is finished here
      const fresh = m.mergeSessions([mk('a9', 'Sam', [])]);
      const a5 = m.sessions().find(s => s.id === 'a5'), a1 = m.sessions().find(s => s.id === 'a1');
      return { hist, run, further, behind, fresh, a5: [a5.done, a5.answered], a1: [a1.done, a1.answered] };
    });
    eq(res.hist, ['a1', 'a4'], 'the finished sessions of the student who is working here');
    eq(res.run, 2, 'goal sessions in a row');
    eq([res.further, res.behind, res.fresh], [{ added: 0, updated: 1 }, { added: 0, updated: 0 }, { added: 1, updated: 0 }], 'what three scores links brought');
    eq([res.a5, res.a1], [[true, 5], [true, 5]], 'the two sessions afterwards');
  } finally { await t.close(); }
});

/* plant these sessions of Total the Bills on a fresh device (the name in the Menu: Sam), open the Scores page, and
   give back what the store says and what the page shows. list: [id, student, supports, right on the first try of 5] */
async function scoresPage(list) {
  const t = await open('test=1&screen=none');
  const { page } = t;
  try {
    const store = await page.evaluate(async list => {
      const m = await import('/js/engine/store.js');
      m.clearSessions(); m.saveProfile({ name: 'Sam' });
      list.forEach(([id, student, supports, first], n) => m.addSession({ v: 1, id, sheet: 'M0121-G', title: 'Total the Bills', type: 'bills-total', packet: '', student, start: '2026-12-01T10:00:0' + n + '.000Z', end: null, secs: 5,
        done: true, mode: 'click', dwellMs: 1500, supports, goalPct: 80, scored: 5, answered: 5, first, helped: 0, fixed: 5 - first, shown: 0, skipped: 0, pct: first * 20, fast: 0, slowDowns: 0, tts: 0, clicks: 5, holds: 0, missed: [], asks: [] }));
      return { hist: m.history('M0121-G').map(s => s.id), run: m.streakAtGoal('M0121-G'), cells: m.toCSV().trim().split('\n').slice(1).map(r => r.split(',')[5]) };
    }, list);
    await page.goto(base + '/index.html?test=1&screen=scores');
    await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
    await page.click('#startbtn');
    await page.waitForSelector('#scores:not([hidden]) .scard', { timeout: 5000 });
    const cards = await page.evaluate(() => [...document.querySelectorAll('#scoresmain .scard')].map(c => ({
      who: (c.querySelector('.swho') || {}).textContent || '', goal: c.querySelector('.dots em').textContent,
      points: c.querySelectorAll('svg.chart circle.pt').length, rows: [...c.querySelectorAll('tbody tr')].map(r => /, test$/.test(r.lastChild.textContent) ? 'test' : 'score') })));
    eq(t.errors, [], 'page errors');
    return { store, cards };
  } finally { await t.close(); }
}

check('record: the Scores page keeps one student together however the name was typed, with the same goal count as the history', async () => {
  const { store, cards } = await scoresPage([['c1', 'sam ', [], 4], ['c2', 'Ana', [], 4], ['c3', ' Sam', [], 4]]);
  eq([store.hist, store.run], [['c1', 'c3'], 2], 'the history of the student who is working here, and its goal sessions in a row');
  eq(cards, [{ who: 'Sam', goal: '2 of 3 goal sessions in a row', points: 2, rows: ['score', 'score'] },
    { who: 'Ana', goal: '1 of 3 goal sessions in a row', points: 1, rows: ['score'] }], 'the cards of the Scores page (the name as it was typed last)');
});

check('record: a test link\'s session is no point of the Scores chart, and its row in the CSV says so first', async () => {
  const { store, cards } = await scoresPage([['d1', 'Sam', [], 4], ['d2', 'Sam', ['test mode'], 5]]);
  eq([store.hist, store.run], [['d1'], 1], 'the history, and its goal sessions in a row');
  eq(cards, [{ who: '', goal: '1 of 3 goal sessions in a row', points: 1, rows: ['test', 'score'] }], 'the card of the Scores page (newest row first)');
  eq(store.cells, ['4/5 first try (80%)', 'TEST LINK (not a score): 5/5 first try (100%)'], 'the score cells of the CSV');
});

/* 6. THE END PAGE */
check('end page: nothing is said by itself; its line can be picked to hear it', async () => {
  const t = await open('sheet=M0134-D&seed=7&test=1&hover=0');
  const { page } = t;
  try {
    await finishByClicks(page);
    await page.waitForTimeout(900);
    const said = await spoken(page);
    eq(said.filter(l => !/^(problem|count): /.test(l)), [], 'lines the voice said that are not a problem or a count');
    const line = (await page.locator('#resultmain .rline').textContent()).trim();
    ok(line.length > 3, 'the end page has no line');
    ok(await page.locator('#resultmain .rline.hear').count() === 1, 'the line of the end page cannot be picked to hear it');
    const c = await centre(page, '#resultmain .rline');
    await page.mouse.click(c.x, c.y); await page.waitForTimeout(200);
    eq((await heard(page)).slice(-1), [line], 'a click on the line of the end page');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 7. WRITTEN LINES */
check('written: a line that is only written stays long enough to read it (about 100 words a minute)', async () => {
  const t = await open('sheet=M0121-G&seed=7&marks=1&hover=0&item=3');                // real speed
  const { page } = t;
  try {
    const ms = await page.evaluate(async () => { const m = await import('/js/engine/speech.js'); return ['Yes.', 'Not that one. Look again.', 'x'.repeat(200)].map(x => m.readTime(x)); });
    eq(ms, [1000, 3100, 8000], 'the reading time of "Yes.", of "Not that one. Look again." and of a very long line (ms)');
    await answersOpen(page);
    await page.evaluate(() => {
      window.__lines = []; window.__lit = 0; const c = document.getElementById('coachtext'), stage = document.getElementById('stage');
      new MutationObserver(() => window.__lines.push([Math.round(performance.now()), c.textContent])).observe(c, { childList: true, characterData: true, subtree: true });
      new MutationObserver(() => { if (!window.__lit && stage.querySelector('.lit')) window.__lit = Math.round(performance.now()); }).observe(stage, { subtree: true, attributes: true, attributeFilter: ['class'] });
    });
    await page.waitForTimeout(PAUSE);
    await page.locator('#play [data-t="x"][data-armed]').first().click({ force: true });
    await page.waitForFunction(() => window.__lines.length >= 2 && window.__lit, null, { timeout: 12000 });
    const lines = await page.evaluate(() => window.__lines), lit = await page.evaluate(() => window.__lit);
    eq([lines[0][1], lines[1][1]], ['Not that one. Look again.', 'Count with me.'], 'the lines at the bottom after a miss');
    const stayed = lines[1][0] - lines[0][0];
    ok(stayed >= 3050 && stayed <= 3900, '"Not that one. Look again." stayed ' + stayed + ' ms (it needs 3100)');
    /* "Count with me." stays up over its count, so the count starts after a breath, not after a reader's time (2000 ms) */
    const breath = lit - lines[1][0];
    ok(breath >= 1000 && breath <= 1700, 'the count started ' + breath + ' ms after "Count with me." came up (saying it takes 1032)');
    eq((await spoken(page)).filter(l => /Not that one|Count with me/.test(l)), [], 'lines that are written only, said by the voice');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('written: a problem\'s own line that stands on the page waits only as long as saying it takes when it is not said; the directions keep their reading time', async () => {
  const s = sheetData('M0146-B'), story = s.items[1].story;
  const t = await open('sheet=M0146-B&seed=7&marks=1&hover=0&item=1&says=none', null, WATCH);   // real speed, "Nothing by itself"
  const { page } = t;
  try {
    const ms = await page.evaluate(async ([d, x]) => {
      const m = await import('/js/engine/speech.js');
      return { dirRead: m.readTime(d), storyRead: m.readTime(x), storySay: m.sayTime(x), others: ['Count with me.', 'How much?', 'x'.repeat(200)].map(l => m.sayTime(l)) };
    }, [s.directions, story]);
    eq(ms.others, [1032, 842, 3200], 'the time saying "Count with me.", "How much?" and a very long line takes (ms)');
    ok(ms.storyRead - ms.storySay > 2500, 'this story is too short to tell the two paces apart: reading ' + ms.storyRead + ' ms, saying ' + ms.storySay + ' ms');
    await answersOpen(page);
    const w = await watched(page);
    eq(w.lines.slice(0, 2).map(l => l[1]), [s.directions, story], 'the first two lines at the bottom');
    const dir = w.lines[1][0] - w.lines[0][0], own = w.opened[0] - w.lines[1][0];
    ok(dir >= ms.dirRead - 50 && dir <= ms.dirRead + 800, 'the directions stayed ' + dir + ' ms (they pass: they need ' + ms.dirRead + ')');
    /* the story stands on the page and can be picked: the keys open after the time saying it takes (and a short look), not after a reader's time */
    ok(own >= ms.storySay && own <= ms.storySay + 900, 'the keys opened ' + own + ' ms after the story came up at the bottom (saying it takes ' + ms.storySay + ', reading it ' + ms.storyRead + ')');
    ok(await page.locator('#stage .hear').count() >= 1, 'the story on the page cannot be picked to hear it');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('written: after a miss the line of the way stays; after a second miss the answer\'s line stays with "Pick it to go on."; a pick reads them', async () => {
  const total = sheetData('M0121-G').items[3].answer, told = 'It is $' + total + '.', line = told + ' Pick it to go on.';
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=0&item=3');
  const { page } = t;
  try {
    await missByClick(page);
    eq(await bottom(page), 'Count with me.', 'the line at the bottom after a first miss');
    ok(await page.locator('#coachtext.hear').count() === 1, 'the line of the way cannot be picked to hear it');
    await missByClick(page);
    eq(await bottom(page), line, 'the line at the bottom after a second miss');
    ok(await page.locator('#coachtext.hear').count() === 1, 'the line that tells the answer cannot be picked to hear it');
    eq(await page.locator('#play [data-t="ok"][data-armed].show').count(), 1, 'the answer, shown for him to pick');
    const before = (await spoken(page)).length;
    const c = await centre(page, '#coachtext');
    await page.waitForTimeout(PAUSE); await page.mouse.click(c.x, c.y); await page.waitForTimeout(250);
    eq((await heardLines(page)).slice(-1), [[told, 'Pick it to go on.']], 'what a click on it reads: the two recorded lines');
    eq((await spoken(page)).slice(before), ['picked: ' + told, 'picked: Pick it to go on.'], 'what the voice said for it');
    eq(await bottom(page), line, 'the line at the bottom after it was read');
    eq(await page.locator('#play [data-t="ok"][data-armed].show').count(), 1, 'the answer, still shown for him to pick');
    await rest(page); await page.waitForTimeout(PAUSE);
    await page.locator('#play [data-t="ok"][data-armed]').first().click({ force: true });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]').length > 0, null, { timeout: 5000 });
    const s = await lastSession(page);
    eq([s.first, s.shown, s.tts], [0, 1, 1], 'the record: first try, shown, read aloud used');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('written: the reading sheet keeps what the question word asks for after a miss, and "Here is the answer." after a second', async () => {
  const it = sheetData('E0063-D').items[1], cue = it.wh === 'when' ? 'When tells a time.' : 'Where tells a place.';
  const t = await open('sheet=E0063-D&seed=7&test=1&hover=0&item=1');
  const { page } = t;
  try {
    await answersOpen(page);
    const before = (await spoken(page)).length;
    await missByClick(page);
    eq(await bottom(page), cue, 'the line at the bottom after a first miss');
    eq((await page.locator('#stage .fs-ask').textContent()).trim(), it.question, 'the question in its card');
    ok(await page.locator('#stage .fs-ask.hear').count() === 1, 'the question cannot be picked to hear it');
    let c = await centre(page, '#coachtext');
    await page.waitForTimeout(PAUSE); await page.mouse.click(c.x, c.y); await page.waitForTimeout(250);
    eq((await heardLines(page)).slice(-1), [[cue]], 'what a click on the line at the bottom reads');
    await missByClick(page);
    eq(await bottom(page), 'Here is the answer. Pick it to go on.', 'the line at the bottom after a second miss');
    eq(await page.locator('#play [data-t="ok"][data-armed].show').count(), 1, 'the answer\'s row, shown for him to pick');
    c = await centre(page, '#coachtext');
    await page.waitForTimeout(PAUSE); await page.mouse.click(c.x, c.y); await page.waitForTimeout(250);
    eq((await heardLines(page)).slice(-1), [['Here is the answer.', 'Pick it to go on.']], 'what a click on it reads: the two recorded lines');
    eq((await spoken(page)).slice(before).filter(l => !l.startsWith('picked: ')), [], 'lines the voice said by itself after the question');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 8. NOTHING TWICE IN A ROW */
{
  const s = sheetData('M0132-D');
  const counts = it => it.bills.slice(0, it.answer).map((b, k) => 'count: ' + it.bills.slice(0, k + 1).reduce((a, x) => a + x, 0));
  const own = it => 'problem: Touch each bill until you reach $' + it.price + '.';
  /* the first problem has the directions read (they say what its own line says); every later problem its own line */
  const right = ['problem: ' + s.directions, CUE, ...s.items.flatMap((it, k) => [...(k ? [own(it)] : []), ...(it.guided ? counts(it) : [])])];
  check('no count, nothing said twice: Pay at Mata Mart reads the directions at the first problem, and each later problem\'s line once', async () => {
    const run = await robot('M0132-D', 'click', 'right'); sound(run);
    eq(run.spoken, right, 'what the voice said');
  });
}

check('written: Pay at Mata Mart writes its first problem\'s own line at the bottom after the directions, and does not say it', async () => {
  const s = sheetData('M0132-D'), it = s.items[0], line = 'Touch each bill until you reach $' + it.price + '.';
  ok(it.guided, 'the first problem of the sheet is not "Do it together" any more: this check needs it');
  const t = await open('sheet=M0132-D&seed=7&test=1&hover=0', null, WATCH);
  const { page } = t;
  try {
    await answersOpen(page);
    const together = await page.evaluate(async () => (await import('/js/engine/phrases.js')).PHRASES.together);
    const w = await watched(page);
    eq(w.lines.map(l => l[1]), [s.directions, together, line, 'Count with me.', 'Stop at $' + it.price + '.'], 'the lines at the bottom up to the answers');
    const counts = it.bills.slice(0, it.answer).map((b, k) => 'count: ' + it.bills.slice(0, k + 1).reduce((a, x) => a + x, 0));
    eq(await spoken(page), ['problem: ' + s.directions, CUE, ...counts], 'what the voice said');
    eq((await page.locator('#stage h2.ask').textContent()).trim(), line, 'the line on the page');
    ok(await page.locator('#stage h2.ask.hear').count() === 1, 'the line on the page cannot be picked to hear it');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('hear: a speaker button of the reading sheet reads its line once for one visit of the pointer', async () => {
  const it = sheetData('E0063-D').items[1];
  const t = await open('sheet=E0063-D&seed=7&test=1&hover=1&dwell=' + DWELL + '&item=1');
  const { page } = t, btn = '#stage .fs-row:not(.fs-probe) .fs-hear';
  const asked = async () => (await spoken(page)).filter(l => l.startsWith('asked: '));
  try {
    await answersOpen(page);
    await page.waitForSelector(btn + '[data-armed]', { timeout: 5000 });
    await rest(page); await page.waitForTimeout(AWAY);
    await holdOn(page, btn, HOLD);
    eq(await asked(), ['asked: ' + it.sentences[0]], 'a hold on the first line\'s speaker button');
    const c = await centre(page, btn);
    for (let k = 0; k < 8; k++) { await page.mouse.move(c.x + (k % 2 ? 9 : -9), c.y + (k % 3 ? 4 : -4), { steps: 2 }); await page.waitForTimeout(300); }   // a resting pointer that drifts on the button
    eq((await asked()).length, 1, 'read again while the pointer rested on the button');
    await rest(page); await page.waitForTimeout(AWAY);
    await holdOn(page, btn, HOLD);
    eq((await asked()).length, 2, 'the pointer left and came back: read again');
    await rest(page); await page.waitForTimeout(PAUSE);
    await page.mouse.click(c.x, c.y); await page.waitForTimeout(200);
    eq((await asked()).length, 3, 'a click on the button');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* Dynamic questions take the same once-and-tap path as the roll; answer cards stay silent. */
check('morning: date question uses device voice once and only a tap repeats it', async () => {
  const t = await open('sheet=R0001-A&date=2026-12-31&test=1&hover=0');
  try {
    await answersOpen(t.page);
    const ask = 'Today is December 31. What day of the week is it?';
    const count = () => t.page.evaluate(text => (window.__device || []).filter(x => x === text).length, ask);
    eq(await count(), 1, 'date question read once');
    await t.page.waitForTimeout(HOLD);
    eq(await count(), 1, 'waiting does not repeat it');
    await t.page.locator('.mr-q.on .mr-ask').click(); await t.page.waitForTimeout(200);
    eq(await count(), 2, 'tap reads it again');
    eq(await t.page.locator('.mr-card.hear').count(), 0, 'answer choices have no hear binding');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* ---------- run: the robot runs side by side, the rest one after the other ---------- */
let failed = 0;
const report = (name, err) => { if (err) failed++; console.log((err ? 'FAIL ' : 'ok   ') + name + (err ? '\n       ' + String(err.message || err).split('\n').join('\n       ') : '')); };
const mine = c => c.fn().then(() => report(c.name), e => report(c.name, e));
const robots = checks.filter(c => /^(levels|no count)/.test(c.name)), others = checks.filter(c => !robots.includes(c));
let next = 0;
await Promise.all(Array.from({ length: Math.min(4, robots.length) }, async () => { while (next < robots.length) await mine(robots[next++]); }));
for (const c of others) await mine(c);

console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of the voice rule');
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (srv) srv.close();
process.exit(failed ? 1 : 0);
