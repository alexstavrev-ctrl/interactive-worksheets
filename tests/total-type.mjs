/* TOTAL THE BILLS, PART A: HE TYPES THE TOTAL (sheet type bills-total, a part with "answer": "type"),
   checked in a real browser (Playwright + Chromium).

     node tests/total-type.mjs                 everything
     node tests/total-type.mjs --only robot    only the checks whose name has "robot" in it
     node tests/total-type.mjs --base http://127.0.0.1:8765

   Alex's card of 12/04/2026: "Type on the first part only".
   On Part A (2 to 3 bills) he types the total on a number pad and picks OK; Part B keeps its three cards.
   The answer is a RESPONSE IN STEPS (engine/runner.js, ask): each key is a step, OK is the one answer.
   What must be true:

   1. THE PAGE. Part A has the pad (7 8 9 C / 4 5 6 0 / 1 2 3 OK), the field "Type the total" and no answer cards.
      Part B has three cards and no pad. The directions say "Find the total" (true of both parts).
   2. TYPING. A digit key types its digit (at most three); C clears; OK is faded until a digit is typed.
      A resting pointer never types the same key twice: it has to leave the key first.
   3. RIGHT, WRONG, SHOWN, HELP. Right on the first try: the star and the record line "Typed $30". A wrong total is
      a miss: the field empties, the bills are counted, the second try is "fixed" with both totals in the record.
      A second miss is "shown": the count, the total is put in the field, he picks OK. Help is "with help".
   4. NOTHING IS SAID by the keys (Alex's rule: minimal voice; answers never read aloud).
   5. THE ROBOT plays the whole sheet, by click and by hover, right, wrong once, wrong twice, help and mash.
   6. IT FITS THE SCREEN at the iPad sizes, a TV and upright.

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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-type-'));
const ID = 'M0121-G';
const DWELL = 350;
const UNDER = 1.6;
const REST = Math.round(DWELL * UNDER * 2.4);
const PAUSE = 520;
const sheet = JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', ID + '.json'), 'utf8'));
const typedPart = sheet.parts.findIndex(p => p.answer === 'type');
const index = it => sheet.items.indexOf(it);
const one = sheet.items.find(i => !i.guided && i.part === typedPart);          // the first scored typed problem
const cardItem = sheet.items.find(i => i.part !== typedPart);                   // a problem that keeps its cards
const counts = it => it.bills.map((b, k) => String(b * (k + 1)));

const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };

function robot(how, plan) {
  return new Promise(resolve => {
    const file = path.join(tmp, [how, plan].join('-') + '.json');
    const c = spawn(process.execPath, ['tests/robot.mjs', '--sheet', ID, '--how', how, '--plan', plan, '--base', base, '--quiet', '--spoken', file, '--max', '300'], { cwd: root });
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

const WATCH = () => {
  window.__lines = [];
  let last = '';
  new MutationObserver(() => {
    const c = document.getElementById('coachtext'), text = c ? c.textContent : '';
    if (text !== last) { last = text; if (text) window.__lines.push(text); }
  }).observe(document, { subtree: true, childList: true, characterData: true });
};
const lines = page => page.evaluate(() => (window.__lines || []).slice());
const spoken = page => page.evaluate(() => (window.__spoken || []).slice());
const lastSession = page => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all[all.length - 1] || null; });

const browser = await chromium.launch();
async function open(query, size) {
  const context = await browser.newContext({ viewport: size || { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(WATCH);
  await page.goto(base + '/index.html?sheet=' + ID + '&seed=7&test=1&' + query);
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await rest(page);
  return { page, errors, close: () => context.close() };
}
const HOVER = 'hover=1&dwell=' + DWELL, CLICK = 'hover=0&dwell=' + DWELL;
const KEY = k => '#stage .bt-pad .bt-key[data-key="' + k + '"]', OK = KEY('OK');
const state = page => page.evaluate(() => {
  const s = document.getElementById('stage'), okk = document.querySelector('#stage .bt-key[data-key="OK"]');
  return {
    field: (document.querySelector('#stage .bt-num') || {}).textContent,
    ok: okk ? (okk.hasAttribute('data-armed') ? 'armed' : 'not armed') + (okk.classList.contains('locked') ? ', faded' : '') : 'none',
    digits: [...document.querySelectorAll('#stage .bt-key')].filter(k => /^\d$/.test(k.dataset.key) && k.hasAttribute('data-armed')).length,
    steps: +(s.dataset.steps || 0), tries: +(s.dataset.tries || 0)
  };
});
async function centre(page, sel) { const b = await page.locator(sel).first().boundingBox(); ok(b, 'not on the page: ' + sel); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
async function moveOn(page, sel) {
  const c = await centre(page, sel);
  await page.mouse.move(c.x - 30, c.y - 12); await page.mouse.move(c.x - 7, c.y - 3, { steps: 3 }); await page.mouse.move(c.x, c.y, { steps: 2 });
  return c;
}
async function rest(page) {
  const at = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('[data-armed], .tgt, .touchme, .ask, .hear, #coach')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    const free = (x, y) => !boxes.some(r => x > r.left - 40 && x < r.right + 40 && y > r.top - 40 && y < r.bottom + 40);
    for (const x of [innerWidth - 8, 8]) for (let y = Math.round(innerHeight / 2); y > 90; y -= 16) if (free(x, y)) return [x, y];
    return [innerWidth - 4, 90];
  });
  await page.mouse.move(at[0], at[1], { steps: 2 });
  await page.waitForTimeout(60);
}
const stepsAbove = (page, n) => page.waitForFunction(n => +(document.getElementById('stage').dataset.steps || 0) > n, n, { timeout: 4000 });
const triesAbove = (page, n) => page.waitForFunction(n => +(document.getElementById('stage').dataset.tries || 0) > n, n, { timeout: 4000 });
/* the pad is open: a digit key can be picked (in hover the bills are touched first: the look step) */
async function pad(page) {
  await page.waitForSelector('#play .touchme[data-armed], ' + KEY('1') + '[data-armed]', { timeout: 15000 });
  for (let n = 0; n < 6 && await page.locator('#play .touchme[data-armed]').count(); n++) { await moveOn(page, '#play .touchme[data-armed]'); await page.waitForTimeout(520); }
  await rest(page);
  await page.waitForSelector(KEY('1') + '[data-armed]', { timeout: 15000 });
}
async function clickKey(page, k) { const s = (await state(page)).steps; await page.waitForTimeout(PAUSE); await page.locator(KEY(k)).click({ force: true }); await stepsAbove(page, s); }
async function clickOk(page) { const s = (await state(page)).tries; await page.waitForTimeout(PAUSE); await page.locator(OK).click({ force: true }); await triesAbove(page, s); }
async function type(page, digits) { for (const d of String(digits)) await clickKey(page, d); }
const openAgain = (page, tries) => page.waitForFunction(t => {
  const s = document.getElementById('stage'), k = document.querySelector('#stage .bt-key[data-key="1"]'), o = document.querySelector('#stage .bt-key[data-key="OK"]');
  return +(s.dataset.tries || 0) === t && k && k.hasAttribute('data-armed') && !o.classList.contains('no');
}, tries, { timeout: 8000 });
const nextProblem = (page, label) => page.waitForFunction(l => {
  const n = document.querySelector('#stamps .stamp.now');
  return n && n.textContent.trim() === l;
}, label, { timeout: 10000 }).catch(() => {});

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };
ok(typedPart === 0, 'the sheet\'s first part (Part A) is the typed part');
ok(one && cardItem, 'the sheet has a scored typed problem and a problem with cards');

/* 1. THE PAGE */
check('page: Part A has the pad, the field and no cards; Part B has three cards and no pad; the directions say "Find the total"', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await pad(page);
    const keys = await page.locator('#stage .bt-pad .bt-key').evaluateAll(n => n.map(e => e.dataset.key));
    eq(keys, ['7', '8', '9', 'C', '4', '5', '6', '0', '1', '2', '3', 'OK'], 'the keys of the pad, row by row');
    eq(await page.locator('#stage .bt-label').textContent(), 'Type the total', 'the field\'s label');
    eq(await page.locator('#stage .choice.money').count(), 0, 'answer cards on a typed problem');
    eq(sheet.directions, 'Count the bills. Find the total.', 'the directions');
    eq(await state(page), { field: '', ok: 'not armed, faded', digits: 10, steps: 0, tries: 0 }, 'the pad when it opens');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
  const u = await open(CLICK + '&item=' + index(cardItem));
  try {
    await u.page.waitForSelector('#stage .choice.money[data-armed]', { timeout: 15000 });
    eq(await u.page.locator('#stage .choice.money').count(), 3, 'the cards of Part B');
    eq(await u.page.locator('#stage .bt-pad').count(), 0, 'a pad on Part B');
    eq(u.errors, [], 'page errors');
  } finally { await u.close(); }
});

/* 2. TYPING */
check('typing: digits type, at most three; C clears; OK is faded until a digit is typed', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await pad(page);
    await clickKey(page, '1');
    eq(await state(page), { field: '1', ok: 'armed', digits: 10, steps: 1, tries: 0 }, 'after 1');
    await type(page, '23');
    eq((await state(page)).field, '123', 'after 1 2 3');
    eq((await state(page)).digits, 0, 'digit keys that can still be picked after three digits');
    await clickKey(page, 'C');
    eq(await state(page), { field: '', ok: 'not armed, faded', digits: 10, steps: 4, tries: 0 }, 'after C');
    eq(await lastSession(page), null, 'typing wrote a score');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('typing: a resting pointer types a key once; it types again after the pointer has left it', async () => {
  const t = await open(HOVER + '&item=' + index(one));
  const { page } = t;
  try {
    await pad(page);
    await moveOn(page, KEY('5')); await stepsAbove(page, 0);
    await page.waitForTimeout(REST * 2);
    eq((await state(page)).field, '5', 'the field after a long rest on 5');
    await moveOn(page, KEY('6')); await stepsAbove(page, 1);
    await moveOn(page, KEY('5')); await stepsAbove(page, 2);
    eq((await state(page)).field, '565', 'the field after 5, 6, 5');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 3. RIGHT, WRONG, SHOWN, HELP */
check('right: the first try gives the star and the record line "Typed $' + one.answer + '"', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await pad(page);
    await type(page, one.answer);
    await clickOk(page);
    await page.waitForSelector(OK + '.yes', { timeout: 3000 });
    await page.waitForFunction(() => !!JSON.parse(localStorage.getItem('iw1.sessions') || '[]').length || !!document.querySelector('#stamps .stamp.star'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const s = await lastSession(page);
    ok(s, 'no record');
    eq([s.first, s.asks[0].i, s.asks[0].out, s.asks[0].picks], [1, one.id, 'first', ['Typed $' + one.answer]], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('wrong: a wrong total empties the field, the bills are counted, the second try is "fixed" with both totals', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await pad(page);
    const said = (await spoken(page)).length;
    await type(page, one.answer + 10);
    await clickOk(page);
    await openAgain(page, 1);
    eq((await state(page)).field, '', 'the field after the wrong total');
    eq((await spoken(page)).slice(said).filter(l => !/^problem/.test(l)), counts(one).map(c => 'count: ' + c), 'what the voice said after the miss');
    await type(page, one.answer);
    await clickOk(page);
    await page.waitForSelector(OK + '.yes', { timeout: 3000 });
    await page.waitForTimeout(2500);
    const s = await lastSession(page);
    eq([s.asks[0].out, s.asks[0].picks], ['fixed', ['Typed $' + (one.answer + 10), 'Typed $' + one.answer]], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('shown: a second miss puts the total in the field and he picks OK', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await pad(page);
    await type(page, '9'); await clickOk(page); await openAgain(page, 1);
    await type(page, '8'); await clickOk(page);
    await page.waitForSelector(OK + '.show[data-armed]', { timeout: 10000 });
    eq((await state(page)).field, String(one.answer), 'the field after the second miss');
    await page.waitForTimeout(PAUSE); await page.locator(OK).click({ force: true });
    await page.waitForSelector(OK + '.yes', { timeout: 3000 });
    await page.waitForTimeout(2500);
    const s = await lastSession(page);
    eq(s.asks[0].out, 'shown', 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('help: Help counts the bills; the answer is "with help"', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await pad(page);
    await page.waitForTimeout(PAUSE); await page.locator('#helpbtn').click({ force: true });
    await page.waitForFunction(() => document.querySelectorAll('#stage .bills .bill.lit').length > 0, null, { timeout: 8000 });
    await page.waitForSelector(KEY('1') + '[data-armed]', { timeout: 8000 });
    await type(page, one.answer); await clickOk(page);
    await page.waitForSelector(OK + '.yes', { timeout: 3000 });
    await page.waitForTimeout(2500);
    eq((await lastSession(page)).asks[0].out, 'help', 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 4. NOTHING IS SAID BY THE KEYS */
check('voice: typing and picking OK says nothing; no line names a key', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await pad(page);
    const said = (await spoken(page)).length, shown = (await lines(page)).length;
    await type(page, one.answer);
    eq((await spoken(page)).slice(said), [], 'what the voice said while he typed');
    eq((await lines(page)).slice(shown), [], 'lines at the bottom while he typed');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 5. THE ROBOT */
for (const [how, plan, want] of [['click', 'first', 'all first'], ['hover', 'first', 'all first'], ['click', 'wrong1', 'fixed'], ['click', 'wrong2', 'shown'], ['click', 'help', 'help'], ['click', 'mash', 'finished'], ['hover', 'wrong1', 'fixed']]) {
  check('robot: ' + how + ' ' + plan + ' plays the whole sheet (' + want + ')', async () => {
    const run = await robot(how, plan);
    ok(run.r, 'the robot crashed');
    ok(run.r.finished, 'the sheet did not finish: ' + JSON.stringify(run.r));
    eq(run.r.errors, [], 'page errors');
    eq(run.r.stray, [], 'lines the voice said by itself that are neither the problem nor a count');
    const scored = sheet.items.filter(i => !i.guided).length;
    if (want === 'all first') eq(run.r.score, scored + '/' + scored, 'the score');
    if (want === 'fixed') ok(run.r.fixed > 0, 'no problem was fixed: ' + JSON.stringify(run.r));
    if (want === 'shown') ok(run.r.shown > 0, 'no problem was shown: ' + JSON.stringify(run.r));
    if (want === 'help') ok(run.r.helped > 0, 'no problem with help: ' + JSON.stringify(run.r));
  });
}

/* 6. IT FITS THE SCREEN */
for (const [w, h] of [[1366, 1024], [1024, 768], [1180, 820], [1920, 1080], [1024, 1366]]) {
  check('fits: the pad, the field, the bills and Help fit at ' + w + 'x' + h + ', and nothing overlaps', async () => {
    const t = await open(CLICK + '&item=' + index(one), { width: w, height: h });
    const { page } = t;
    try {
      await pad(page);
      const bad = await page.evaluate(() => {
        const out = [], W = innerWidth, H = innerHeight;
        const box = s => [...document.querySelectorAll(s)].map(e => [s, e.getBoundingClientRect()]);
        const all = [...box('#stage .bt-key'), ...box('#stage .bt-field'), ...box('#stage .bills .bill'), ...box('#stage .ask'), ...box('#helpbtn')];
        for (const [s, r] of all) if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(s + ' is off the screen');
        const keys = box('#stage .bt-key').map(x => x[1]);
        for (const r of keys) if (r.width < 44 || r.height < 44) { out.push('a key smaller than 44 px'); break; }
        const solo = [...box('#stage .bt-pad'), ...box('#stage .bt-field'), ...box('#stage .bills'), ...box('#stage .ask'), ...box('#helpbtn')];
        for (let i = 0; i < solo.length; i++) for (let j = i + 1; j < solo.length; j++) {
          const a = solo[i][1], b = solo[j][1];
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(solo[i][0] + ' overlaps ' + solo[j][0]);
        }
        return out;
      });
      eq(bad, [], 'what does not fit');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

let failed = 0;
const report = (name, err) => { if (err) failed++; console.log((err ? 'FAIL ' : 'ok   ') + name + (err ? '\n       ' + String(err.message || err).split('\n').join('\n       ') : '')); };
const mine = c => c.fn().then(() => report(c.name), e => report(c.name, e));
const robots = checks.filter(c => /^robot/.test(c.name)), others = checks.filter(c => !robots.includes(c));
let next = 0;
await Promise.all(Array.from({ length: Math.min(3, robots.length) }, async () => { while (next < robots.length) await mine(robots[next++]); }));
for (const c of others) await mine(c);

console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of typing the total');
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (srv) srv.close();
process.exit(failed ? 1 : 0);
