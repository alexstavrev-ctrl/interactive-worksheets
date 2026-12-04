/* WHERE AND WHEN?: AFTER THE SENTENCE, HE FINISHES THE ANSWER (sheet type find-sentence, a problem with "finish"),
   checked in a real browser (Playwright + Chromium).

     node tests/finish-sentence.mjs                 everything
     node tests/finish-sentence.mjs --only robot    only the checks whose name has "robot" in it

   Alex's card of 12/04/2026: "Yes, add the answer sentence". When he has picked the line of the story that answers
   the question, the answer box shows a starter ("Lena runs ___.") and four choices from the same story. He picks
   one; the blank fills in. The problem has ONE score: the worse of the two picks. What must be true:

   1. THE PAGE. Before the right line nothing of the second step shows. After it: the starter in the box, four
      choices, "Finish the sentence." written at the bottom, nothing said, no choice read aloud.
   2. RIGHT: both picks right on the first try is a star, and the record holds both responses.
   3. WRONG: a wrong choice is a miss ("fixed"); the question word's cue is written; a second miss is "shown".
      A wrong line first and a right choice after is "fixed" too (one score: the worse).
   4. THE DATA: every problem has a starter with one blank and four different choices, the answer among them.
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-finish-'));
const ID = 'E0063-D';
const DWELL = 350;
const UNDER = 1.6;
const REST = Math.round(DWELL * UNDER * 2.4);
const PAUSE = 520;
const sheet = JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', ID + '.json'), 'utf8'));
const index = it => sheet.items.indexOf(it);
const one = sheet.items.find(i => !i.guided);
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
async function rest(page) { await page.mouse.move(4, 300, { steps: 2 }); await page.waitForTimeout(60); }
const HOVER = 'hover=1&dwell=' + DWELL, CLICK = 'hover=0&dwell=' + DWELL;
const LINE = k => '#stage .fs-row:nth-child(' + (k + 1) + ') .fs-pickbtn', WORD = '#stage .fs-bank .fs-word';
const triesAbove = (page, n) => page.waitForFunction(n => +(document.getElementById('stage').dataset.tries || 0) > n, n, { timeout: 6000 });
const bottom = page => page.evaluate(() => (document.getElementById('coachtext') || {}).textContent || '');
async function lineOpen(page) { await page.waitForSelector(LINE(0) + '[data-armed]', { timeout: 20000 }); }
async function clickLine(page, k) { await page.waitForTimeout(PAUSE); await page.locator(LINE(k)).click({ force: true }); }
async function bankOpen(page) { await page.waitForSelector(WORD + '[data-armed]', { timeout: 15000 }); }
async function clickWord(page, text) { await page.waitForTimeout(PAUSE); await page.locator(WORD, { hasText: text }).first().click({ force: true }); }
const wrongWord = it => it.finish.choices.find(c => c !== it.finish.answer);
const done = page => page.waitForFunction(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]').length > 0, null, { timeout: 10000 });

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

/* 4. THE DATA */
check('data: every problem has a starter with one blank and four different choices, the answer among them', async () => {
  for (const it of sheet.items) {
    const f = it.finish;
    ok(f, 'problem ' + it.id + ' has no "finish"');
    eq((f.starter.match(/___/g) || []).length, 1, 'blanks in the starter of ' + it.id);
    eq([f.choices.length, new Set(f.choices).size, f.choices.includes(f.answer)], [4, 4, true], 'the choices of ' + it.id);
  }
});

/* 1. THE PAGE */
check('page: the starter and four choices come only after the right line; "Finish the sentence." is written, nothing is said', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await lineOpen(page);
    eq(await page.locator(WORD).count(), 0, 'choices before the right line');
    const said = (await spoken(page)).length;
    await clickLine(page, one.answer - 1);
    await bankOpen(page);
    const words = await page.locator(WORD).evaluateAll(n => n.map(e => e.textContent));
    eq(words.slice().sort(), one.finish.choices.slice().sort(), 'the four choices');
    eq(await page.locator('#stage .fs-ans').textContent(), one.finish.starter.replace('___', ''), 'the box: the starter with its blank');
    eq(await page.locator('#stage .fs-ans .fs-blank').count(), 1, 'the blank in the box');
    eq(await bottom(page), 'Finish the sentence.', 'the line at the bottom');
    eq((await spoken(page)).slice(said).filter(l => !/^(praise|feedback)/.test(l)), [], 'what the voice said after the right line');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 2. RIGHT */
check('right: both picks right is a star; the blank fills in; the record holds both responses', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await lineOpen(page);
    await clickLine(page, one.answer - 1);
    await bankOpen(page);
    await clickWord(page, one.finish.answer);
    await page.waitForFunction(w => (document.querySelector('#stage .fs-blank') || {}).textContent === w, one.finish.answer, { timeout: 5000 });
    await done(page);
    const s = await lastSession(page);
    eq([s.first, s.asks.length, s.asks.map(a => a.out), s.asks.map(a => a.picks)], [1, 2, ['first', 'first'], [['line ' + one.answer], [one.finish.answer]]], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 3. WRONG */
check('wrong: a wrong choice is "fixed": the cue is written, the second try is right; the problem has no star', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await lineOpen(page);
    await clickLine(page, one.answer - 1);
    await bankOpen(page);
    await clickWord(page, wrongWord(one));
    await triesAbove(page, 0);
    await page.waitForFunction(() => !!document.querySelector('#stage .fs-bank .fs-word[data-armed]'), null, { timeout: 8000 });
    eq(await bottom(page), one.wh === 'when' ? 'When tells a time.' : 'Where tells a place.', 'the line at the bottom after the miss');
    await clickWord(page, one.finish.answer);
    await done(page);
    const s = await lastSession(page);
    eq([s.first, s.asks.map(a => a.out), s.asks[1].picks], [0, ['first', 'fixed'], [wrongWord(one), one.finish.answer]], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('wrong: a second wrong choice is "shown": the right choice is framed for him to pick', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await lineOpen(page);
    await clickLine(page, one.answer - 1);
    await bankOpen(page);
    const wrong = one.finish.choices.filter(c => c !== one.finish.answer);
    await clickWord(page, wrong[0]); await triesAbove(page, 0);
    await page.waitForFunction(() => !!document.querySelector('#stage .fs-bank .fs-word[data-armed]'), null, { timeout: 8000 });
    await clickWord(page, wrong[1]); await triesAbove(page, 1);
    await page.waitForSelector(WORD + '.show[data-armed]', { timeout: 10000 });
    eq(await page.locator(WORD + '.show').textContent(), one.finish.answer, 'the choice that is shown');
    await page.waitForTimeout(PAUSE); await page.locator(WORD + '.show').click({ force: true });
    await done(page);
    eq((await lastSession(page)).asks.map(a => a.out), ['first', 'shown'], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('wrong: a wrong line, then the right line and the right choice: one score, "fixed"', async () => {
  const t = await open(CLICK + '&item=' + index(one));
  const { page } = t;
  try {
    await lineOpen(page);
    await clickLine(page, one.answer === 1 ? 1 : 0); await triesAbove(page, 0);
    await page.waitForFunction(k => { const b = document.querySelector('#stage .fs-row:nth-child(' + k + ') .fs-pickbtn'); return b && b.hasAttribute('data-armed'); }, one.answer, { timeout: 8000 });
    await clickLine(page, one.answer - 1);
    await bankOpen(page);
    await clickWord(page, one.finish.answer);
    await done(page);
    const s = await lastSession(page);
    eq([s.first, s.fixed, s.asks.map(a => a.out)], [0, 1, ['fixed', 'first']], 'the record: no first try, one fixed problem');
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
  check('fits: the story, the question card, the starter and the four choices fit at ' + w + 'x' + h, async () => {
    const t = await open(CLICK + '&item=' + index(one), { width: w, height: h });
    const { page } = t;
    try {
      await lineOpen(page);
      await clickLine(page, one.answer - 1);
      await bankOpen(page);
      await page.waitForTimeout(400);
      const bad = await page.evaluate(() => {
        const out = [], W = innerWidth, H = innerHeight;
        const box = s => [...document.querySelectorAll(s)].map(e => [s, e.getBoundingClientRect()]);
        for (const [s, r] of [...box('#stage .fs-word'), ...box('#stage .fs-q'), ...box('#stage .fs-row:not(.fs-probe)'), ...box('#helpbtn:not([hidden])')])
          if (r.left < 0 || r.top < 0 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(s + ' is off the screen');
        for (const [, r] of box('#stage .fs-word')) if (r.width < 44 || r.height < 44) { out.push('a choice smaller than 44 px'); break; }
        for (const e of document.querySelectorAll('#stage .fs-word')) if (e.scrollWidth > e.clientWidth + 1) out.push('the words do not fit their choice: ' + e.textContent);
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

console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of finishing the answer sentence');
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (srv) srv.close();
process.exit(failed ? 1 : 0);
