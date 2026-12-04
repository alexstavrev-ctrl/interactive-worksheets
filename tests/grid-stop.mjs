/* FILL IN THE GRID: A STOP BETWEEN THE 5s AND THE 10s (a sheet with "stopBetweenParts"), checked in a real browser
   (Playwright + Chromium).

     node tests/grid-stop.mjs                 everything
     node tests/grid-stop.mjs --only stop     only the checks whose name has "stop" in it

   Alex's card of 12/04/2026: "Yes, add the stop". The sheet has 56 blanks: 25 in Count by 5s (grids 1 to 4) and 31
   in Count by 10s (grids 5 to 8). After the last grid of the 5s a calm card shows the score of the 5s against their
   own goal, with two buttons, "Stop here" and "Go on: Count by 10s". What must be true:

   1. THE CARD shows after grid 4 and before grid 5: "Count by 5s: done", the first-try count of the 5s, the goal of
      the 5s (80% of 25 is 20), and the two buttons. Nothing is said by the voice. The score at the top counts the
      5s against their own goal.
   2. STOP HERE ends the sheet: the end page shows the 5s against their goal, the record is a finished session of
      25 scores with a score for the part, and it says that he stopped after the 5s.
   3. GO ON: grid 5 comes next, the score at the top starts again for the 10s with their own goal (25 of 31), and the
      finished record has a score for each part.
   4. BY A RESTING POINTER: each button can be picked by holding the pointer on it (no click).
   5. UNDER THE GOAL the card gives the goal without "You met the goal."
   6. A START IN THE MIDDLE (a test switch) never shows the card. "End sheet" while the card is up keeps the 5s.
   7. THE CSV note has the score of each part.
   8. THE ROBOT still plays the whole sheet every way (it picks "Go on"), and the card fits the screen.

   It starts its own web server on a free port unless --base is given. Exit code 1 when a check fails. */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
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
const ID = 'M0112-F';
const DWELL = 350;
const sheet = JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', ID + '.json'), 'utf8'));
const blanks = p => sheet.items.filter(i => i.part === p).reduce((a, i) => a + i.answers.length, 0);
const A = blanks(0), B = blanks(1), GOAL_A = Math.ceil(A * .8), GOAL_B = Math.ceil(B * .8);
const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };

const CARD = '#stage .partstop', STOP = CARD + ' .ps-stop', GO = CARD + ' .ps-go';
const spoken = page => page.evaluate(() => (window.__spoken || []).slice());
const lastSession = page => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all[all.length - 1] || null; });
const strip = page => page.evaluate(() => [document.getElementById('scorenum').textContent, document.getElementById('scoregoal').textContent]);

const browser = await chromium.launch();
async function open(query, size) {
  const context = await browser.newContext({ viewport: size || { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(base + '/index.html?sheet=' + ID + '&seed=7&test=1&' + query);
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('iw1.sessions')) localStorage.removeItem(k); });
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await page.mouse.move(4, 300, { steps: 2 });
  return { page, errors, close: () => context.close() };
}
const CLICK = 'hover=0&dwell=' + DWELL, HOVER = 'hover=1&dwell=' + DWELL;

/* answer blanks by click until the card is up (or the end page): wrong = how many blanks get a wrong first pick */
async function playUntil(page, sel, wrong = 0) {
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    if (await page.locator(sel).count()) return;
    const bad = page.locator('#play [data-t="x"][data-armed]'), good = page.locator('#play [data-t="ok"][data-armed]');
    const tried = await page.evaluate(() => +(document.getElementById('stage').dataset.tries || 0));
    let target = null;
    if (wrong > 0 && tried === 0 && await bad.count()) { target = bad.first(); wrong--; }
    else if (await good.count()) target = good.first();
    if (!target) { await page.waitForTimeout(25); continue; }
    if (await target.evaluate(e => e.closest('.partstop') !== null).catch(() => false)) return;
    await target.click({ force: true, timeout: 1500 }).catch(() => {});
    await page.waitForTimeout(480);
  }
  throw new Error('timed out before ' + sel);
}
const cardUp = page => page.waitForSelector(GO + '[data-armed]', { timeout: 120000 });
const grid = page => page.evaluate(() => { const n = document.querySelector('#stage .gf-label, #stage [class*="label"]'); return n ? n.textContent : ''; });

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

check('data: the sheet asks for the stop, and each part has its short name', async () => {
  eq(sheet.stopBetweenParts, true, 'stopBetweenParts');
  eq(sheet.parts.map(p => p.short), ['Count by 5s', 'Count by 10s'], 'the short names of the parts');
  eq([A, B], [25, 31], 'the blanks of each part');
});

check('card: after grid 4 the card shows the 5s score and goal and two buttons; nothing is said; grid 5 has not opened', async () => {
  const t = await open(CLICK);
  const { page } = t;
  try {
    await playUntil(page, CARD);
    await cardUp(page);
    const said = (await spoken(page)).length;
    eq(await page.locator(CARD + ' .ps-title').textContent(), 'Count by 5s: done', 'the title');
    eq(await page.locator(CARD + ' .ps-score').textContent(), A + ' of ' + A + ' on the first try', 'the score');
    eq(await page.locator(CARD + ' .ps-goal').textContent(), 'Goal ' + GOAL_A + '. You met the goal.', 'the goal line');
    eq(await page.locator(STOP).textContent(), 'Stop here', 'the stop button');
    eq(await page.locator(GO).textContent(), 'Go on: Count by 10s', 'the go-on button');
    eq(await strip(page), [String(A), 'Goal ' + GOAL_A], 'the score at the top counts the 5s against their goal');
    await page.waitForTimeout(1500);
    eq((await spoken(page)).slice(said), [], 'what the voice said while the card was up');
    eq(await page.locator('#play [data-t][data-armed]:not(.ps-go)').count(), 0, 'anything else that can be picked while the card is up');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('stop: "Stop here" ends the sheet; the end page and the record have the 5s alone, with the part named', async () => {
  const t = await open(CLICK);
  const { page } = t;
  try {
    await playUntil(page, CARD);
    await cardUp(page);
    await page.waitForTimeout(500);
    await page.locator(STOP).click({ force: true });
    await page.waitForSelector('#result:not([hidden])', { timeout: 15000 });
    const big = await page.locator('#resultmain .rbig').textContent();
    ok(big.startsWith(A + ' of ' + A), 'the end page big number: ' + big);
    ok((await page.locator('#resultmain .rgoal').textContent()).includes(GOAL_A + ' of ' + A), 'the end page goal');
    const s = await lastSession(page);
    eq([s.scored, s.answered, s.first, s.done], [A, A, A, true], 'the record: scored, answered, first, done');
    eq(s.parts, [{ name: 'Count by 5s', scored: A, first: A, goal: GOAL_A }], 'the record: the score of the part');
    ok(s.supports.includes('stopped after Count by 5s'), 'the record says he stopped: ' + JSON.stringify(s.supports));
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('go: "Go on" opens grid 5; the score at the top starts again for the 10s; the record has a score for each part', async () => {
  const t = await open(CLICK);
  const { page } = t;
  try {
    await playUntil(page, CARD);
    await cardUp(page);
    await page.waitForTimeout(500);
    await page.locator(GO).click({ force: true });
    await page.waitForFunction(() => !document.querySelector('#stage .partstop') && document.querySelector('#play [data-t][data-armed]'), null, { timeout: 15000 });
    eq(await strip(page), ['0', 'Goal ' + GOAL_B], 'the score at the top for the 10s');
    const s0 = await lastSession(page);
    eq(s0.asks.length, A, 'answers so far');
    await playUntil(page, '#result:not([hidden])');
    const s = await lastSession(page);
    eq([s.scored, s.first, s.done], [A + B, A + B, true], 'the record: the whole sheet');
    eq(s.parts, [{ name: 'Count by 5s', scored: A, first: A, goal: GOAL_A }, { name: 'Count by 10s', scored: B, first: B, goal: GOAL_B }], 'the record: a score for each part');
    ok(!s.supports.some(x => /stopped/.test(x)), 'the record says stopped');
    const parts = await page.locator('#resultmain .rparts').textContent();
    eq(parts, 'Count by 5s: ' + A + ' of ' + A + ' · Count by 10s: ' + B + ' of ' + B, 'the end page line of the parts');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('hover: a resting pointer picks "Go on" (no click), and then the 10s start', async () => {
  const t = await open(HOVER);
  const { page } = t;
  try {
    await playUntil(page, CARD);
    await cardUp(page);
    await page.waitForTimeout(400);
    const b = await page.locator(GO).boundingBox();
    await page.mouse.move(b.x + b.width / 2 - 20, b.y + b.height / 2 - 6); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
    await page.waitForFunction(() => !document.querySelector('#stage .partstop'), null, { timeout: 8000 });
    await page.mouse.move(4, 300, { steps: 2 });
    eq(await strip(page), ['0', 'Goal ' + GOAL_B], 'the score at the top for the 10s');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('hover: a resting pointer picks "Stop here" (no click)', async () => {
  const t = await open(HOVER);
  const { page } = t;
  try {
    await playUntil(page, CARD);
    await cardUp(page);
    await page.waitForTimeout(400);
    const b = await page.locator(STOP).boundingBox();
    await page.mouse.move(b.x + b.width / 2 - 20, b.y + b.height / 2 - 6); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
    await page.waitForSelector('#result:not([hidden])', { timeout: 10000 });
    eq((await lastSession(page)).scored, A, 'scored');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('under: under the goal the card gives the goal without "You met the goal."', async () => {
  const t = await open(CLICK);
  const { page } = t;
  try {
    await playUntil(page, CARD, 8);
    await cardUp(page);
    const first = (await lastSession(page)).first;
    ok(first < GOAL_A, 'the helper missed too few blanks: ' + first);
    eq(await page.locator(CARD + ' .ps-score').textContent(), first + ' of ' + A + ' on the first try', 'the score (the record\'s first tries)');
    eq(await page.locator(CARD + ' .ps-goal').textContent(), 'Goal ' + GOAL_A + '.', 'the goal line');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('middle: a start at grid 2 (a test switch) never shows the card', async () => {
  const t = await open(CLICK + '&item=1');
  const { page } = t;
  try {
    await playUntil(page, '#result:not([hidden])');
    eq(await page.locator(CARD).count(), 0, 'the card');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('end: "End sheet" while the card is up keeps the 5s in the record, not finished', async () => {
  const t = await open(CLICK);
  const { page } = t;
  try {
    await playUntil(page, CARD);
    await cardUp(page);
    await page.evaluate(async () => { const m = await import('./js/engine/runner.js'); m.stopRun(); });
    await page.waitForTimeout(300);
    const s = await lastSession(page);
    eq([s.answered, s.first, s.done], [A, A, false], 'the record');
    eq(await page.locator(CARD).count(), 0, 'the card after End sheet');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('csv: the note of a finished session has the score of each part', async () => {
  const t = await open(CLICK);
  const { page } = t;
  try {
    await playUntil(page, CARD);
    await cardUp(page);
    await page.waitForTimeout(500);
    await page.locator(STOP).click({ force: true });
    await page.waitForSelector('#result:not([hidden])', { timeout: 15000 });
    const csv = await page.evaluate(async () => { const m = await import('./js/engine/store.js'); return m.toCSV(); });
    ok(csv.includes('Count by 5s ' + A + '/' + A + ' first try (goal ' + GOAL_A + ')'), 'the CSV note: ' + csv.split('\n')[1]);
    ok(csv.includes('stopped after Count by 5s'), 'the CSV says he stopped');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

for (const [w, h] of [[1366, 1024], [1024, 768], [1180, 820], [1920, 1080], [1024, 1366]]) {
  check('fits: the card and its two buttons fit at ' + w + 'x' + h, async () => {
    const t = await open(CLICK, { width: w, height: h });
    const { page } = t;
    try {
      await playUntil(page, CARD);
      await cardUp(page);
      await page.waitForTimeout(400);
      const bad = await page.evaluate(() => {
        const out = [], W = innerWidth, H = innerHeight;
        for (const s of ['#stage .partstop', '#stage .ps-stop', '#stage .ps-go']) {
          const e = document.querySelector(s), r = e && e.getBoundingClientRect();
          if (!r) { out.push(s + ' missing'); continue; }
          if (r.left < 0 || r.top < 0 || r.right > W + .5 || r.bottom > H + .5) out.push(s + ' is off the screen');
          if (s !== '#stage .partstop' && (r.width < 44 || r.height < 44)) out.push(s + ' smaller than 44 px');
          if (e.scrollWidth > e.clientWidth + 1) out.push(s + ': the words do not fit');
        }
        return out;
      });
      eq(bad, [], 'what does not fit');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

function robot(how, plan) {
  return new Promise(resolve => {
    const c = spawn(process.execPath, ['tests/robot.mjs', '--sheet', ID, '--how', how, '--plan', plan, '--base', base, '--quiet', '--max', '300'], { cwd: root });
    let out = '';
    c.stdout.on('data', d => { out += d; });
    c.on('close', () => { let r = null; try { r = JSON.parse(out.trim().split('\n').pop()); } catch (e) { /* crashed */ } resolve(r); });
  });
}
for (const [how, plan] of [['click', 'right'], ['hover', 'right'], ['click', 'wrong1'], ['click', 'mash']]) {
  check('robot: ' + how + ' ' + plan + ' plays the whole sheet through the card (Go on)', async () => {
    const r = await robot(how, plan);
    ok(r, 'the robot crashed');
    ok(r.finished, 'the sheet did not finish: ' + JSON.stringify(r));
    eq(r.errors, [], 'page errors');
    eq(String(r.score).split('/')[1], String(A + B), 'scored');
    if (plan === 'right') eq(r.score, (A + B) + '/' + (A + B), 'the score');
  });
}

let failed = 0;
const report = (name, err) => { if (err) failed++; console.log((err ? 'FAIL ' : 'ok   ') + name + (err ? '\n       ' + String(err.message || err).split('\n').join('\n       ') : '')); };
const mine = c => c.fn().then(() => report(c.name), e => report(c.name, e));
let next = 0;
await Promise.all(Array.from({ length: Math.min(3, checks.length) }, async () => { while (next < checks.length) await mine(checks[next++]); }));
console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of the stop between the parts');
await browser.close();
if (srv) srv.close();
process.exit(failed ? 1 : 0);
