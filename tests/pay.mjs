/* PAY AT MATA MART (sheet type bills-pay), checked in a real browser (Playwright + Chromium).

     node tests/pay.mjs                   everything
     node tests/pay.mjs --only resting    only the checks whose name has "resting" in it
     node tests/pay.mjs --base http://127.0.0.1:8765

   The sheet: he touches the bills one by one from the left, counting in his head, and picks Pay when he has
   reached the price. The answer is a RESPONSE IN STEPS (engine/runner.js, ask): each bill is a step, Pay is the
   one answer. What must be true:

   1. THE TOUCHES ARE HIS. Only the next bill from the left can be touched, and Pay only after a bill. A pointer
      that passes over the bills touches none. A bill out of turn does nothing (no ring, no sound).
   2. NOTHING COUNTS FOR HIM. On a first try no count is shown or said, no bill says "touch me next", and Pay
      looks the same at every number of bills: also with the aide's "Count aloud" switched on, and a right first
      Pay is then a first try whose record does not say "count aloud on".
   3. RIGHT, WRONG, SHOWN, HELP. Right on the first try: the star, the paid look, the till, the record line. Too
      few and too many bills are wrong: the bills go back, the count is said, "Stop at $15." stays, the second
      try is "fixed" and is listed under "missed" with both payments. A second miss is "shown": the app ticks the
      bills itself, the line is "Stop at $15. Pick Pay to go on.", only Pay can be picked, and it is paid quietly.
      Help is "with help", also after some bills were touched.
   4. PUTTING A BILL BACK. The bill he touched last can be put back by holding it again, with a soft tick, but
      not by a pointer that is still resting on it since the touch, also when that pointer drifts, or slips off
      its edge into the gap beside it and comes straight back; a click on it puts it back at once. The bill that
      was just put back is not touched again by a resting pointer that drifts or slips, and is touched once the
      pointer has left it and come back. With no bill touched Pay is faded again.
   5. A RESTING POINTER ON PAY after the second miss picks nothing until it has moved, and then needs the longer
      hold the app asks of every answer that came up under a resting pointer.
   6. CLICKS. Two clicks close together: the second is ignored, nothing breaks.
   7. "DO IT TOGETHER": the app counts first, then he touches the bills and picks Pay; nothing is scored.
      THE PRACTICE ROUND of a missed problem works the same way (a robot run of the whole sheet).
   8. THE AIDE. "Skip this problem" during the touches. "End sheet" during the correction keeps the wrong first
      pick, also when the bills of the right payment are already touched again.
   9. THE RECORD. The response time runs from the answers opening to Pay, across the touches, without the time
      the Menu was open. A fast guess (one bill and Pay at once) is counted, a counted wrong payment is not, by
      holds, by clicks and by both in one payment (the floor adds up each pick's own kind, and the session is
      then written as "both"). A touch keeps the floor of the hold time it was made with, when the aide changes
      the hold time in the middle of a payment. A fast guess stays in the record when "End sheet" comes in the
      middle of its correction. The record's two counters count every pick, the touches too.
   10. NOTHING FLICKERS BETWEEN TWO TOUCHES. The sound of the answers opening comes once, the bills do not fade,
      the Help button does not blink, no entrance is played again.
   11. THE GUESSING ROBOT ("mash") ends the sheet.
   12. IT FITS THE SCREEN at the iPad sizes, a TV and upright, in every state.

   It starts its own web server on a free port unless --base is given. Exit code 1 when a check fails.
   A few checks play against the clock (a slip, a payment "at once"). When the machine was too slow for the play to
   be what it was meant to be, the run says nothing about the page: the check is played again, three times at most. */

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
const CUE = "problem: Let's do it together first.";   // said right after the directions when the first problem is "Do it together" (Alex, 12/04/2026)
const only = String(arg('only', ''));
let base = arg('base', ''), srv = null;
if (!base) { srv = await serve(root); base = 'http://127.0.0.1:' + srv.address().port; }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-pay-'));
const ID = 'M0132-D';
const DWELL = 350;                       // the hold time of these runs (ms)
const UNDER = 1.6;                       // engine/access.js: an answer that came up under a resting pointer needs this many times the hold
const REST = Math.round(DWELL * UNDER * 2.4);   // how long a resting pointer is left alone: well past the longest hold
const PAUSE = 520;                       // the page ignores clicks for a moment after a pick: wait this long before the next click
const GRACE = 220;                       // engine/access.js: the time of a slip (ms). A pointer that is off a target for less has not left it
const AWAY = 400;                        // how long the pointer stays away from a bill it is to have left: well past a slip
const sheet = JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', ID + '.json'), 'utf8'));
const scoredItems = sheet.items.filter(i => !i.guided);
const sums = it => it.bills.map((b, k) => it.bills.slice(0, k + 1).reduce((a, x) => a + x, 0));
const payWith = (it, n) => 'Pay with ' + n + (n === 1 ? ' bill' : ' bills') + ' ($' + (n ? sums(it)[n - 1] : 0) + ')';
const counts = it => sums(it).slice(0, it.answer).map(v => 'count: ' + v);
const heading = it => 'Touch each bill until you reach $' + it.price + '.';

/* ---------- small helpers ---------- */
const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };

/* one robot run of the whole sheet (tests/robot.mjs); resolves with its result and the lines the voice said */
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
const sound = run => { ok(run.r, 'the robot crashed'); ok(run.r.finished, 'the sheet did not finish'); eq(run.r.errors, [], 'page errors'); };

/* (runs in the page, before Start) keeps every sound the sheet asks for, in order, with what it was called with:
   [["open"], ["found", 1], ["tick"], ...]. The sounds still play. */
const SOUNDS = async () => {
  const m = await import('/js/engine/audio.js');
  window.__snds = [];
  for (const k of ['open', 'found', 'tick', 'till', 'wrong', 'right', 'fixed', 'shown', 'reveal', 'chime', 'ding', 'next', 'hover', 'lockIn']) {
    const f = m.Snd[k];
    m.Snd[k] = (...a) => { window.__snds.push([k, ...a]); return f(...a); };
  }
};
/* (runs in the page, from its first moment) keeps every line that comes up at the bottom, in order: the lines of a
   test link pass faster than a robot can look */
const WATCH = () => {
  window.__lines = [];
  let last = '';
  new MutationObserver(() => {
    const c = document.getElementById('coachtext'), text = c ? c.textContent : '';
    if (text !== last) { last = text; if (text) window.__lines.push(text); }
  }).observe(document, { subtree: true, childList: true, characterData: true });
};
const lines = page => page.evaluate(() => (window.__lines || []).slice());
const snds = (page, ...names) => page.evaluate(names => (window.__snds || []).filter(s => !names.length || names.includes(s[0])), names);

const browser = await chromium.launch();
/* open the sheet on a fresh device (nothing stored), with these saved Menu settings, and press Start.
   query: what comes after "sheet=M0132-D&seed=7&test=1&" */
async function open(query, saved, size) {
  const context = await browser.newContext({ viewport: size || { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (saved) await page.addInitScript(v => { try { if (!localStorage.getItem('iw1.settings')) localStorage.setItem('iw1.settings', JSON.stringify(v)); } catch (e) { /* no storage */ } }, saved);
  await page.addInitScript(WATCH);
  await page.goto(base + '/index.html?sheet=' + ID + '&seed=7&test=1&' + query);
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.evaluate(SOUNDS);
  await page.click('#startbtn');
  const started = Date.now();                                                      // (the page ignores a click that comes within 450 ms of this one)
  await rest(page);
  return { page, errors, started, close: () => context.close() };
}
const HOVER = 'hover=1&dwell=' + DWELL, CLICK = 'hover=0&dwell=' + DWELL;
const BILL = k => '#stage .bp-bills .bill:nth-child(' + (k + 1) + ')', PAY = '#stage .bp-pay', HELP = '#helpbtn';
const spoken = page => page.evaluate(() => (window.__spoken || []).slice());
const heardLines = page => page.evaluate(() => (window.__heardLines || []).slice());
const bottom = page => page.evaluate(() => (document.getElementById('coachtext') || {}).textContent || '');
const lastSession = page => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all[all.length - 1] || null; });
const now = page => page.evaluate(() => performance.now());
/* what the page shows of the payment */
const state = page => page.evaluate(() => {
  const bills = [...document.querySelectorAll('#stage .bp-bills .bill')], pay = document.querySelector('#stage .bp-pay'), stage = document.getElementById('stage');
  return {
    n: bills.filter(b => b.classList.contains('touched')).length,
    touched: bills.map(b => +b.classList.contains('touched')).join(''),
    lit: bills.map(b => +b.classList.contains('lit')).join(''),
    counts: bills.map(b => b.querySelector('.cnt').textContent).join(','),
    armed: bills.map(b => +b.hasAttribute('data-armed')).join(''),
    pay: (pay.hasAttribute('data-armed') ? 'armed' : 'not armed') + (pay.classList.contains('locked') ? ', faded' : ''),
    steps: +(stage.dataset.steps || 0), tries: +(stage.dataset.tries || 0),
    help: !document.getElementById('helpbtn').hidden
  };
});
async function box(page, sel) { const b = await page.locator(sel).first().boundingBox(); ok(b, 'not on the page: ' + sel); return b; }
async function centre(page, sel) { const b = await box(page, sel); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
/* move the pointer onto something the way a hand does (a few steps), and leave it there */
async function moveOn(page, sel) {
  const c = await centre(page, sel);
  await page.mouse.move(c.x - 30, c.y - 12); await page.mouse.move(c.x - 7, c.y - 3, { steps: 3 }); await page.mouse.move(c.x, c.y, { steps: 2 });
  return c;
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
/* the machine was too slow for a play against the clock: the run says nothing, the check is played again */
class Busy extends Error {}
/* a slip: the pointer goes off to x for a moment (ms) and comes straight back, then rests. It has to be over well
   within the page's time for a slip. */
async function slip(page, x, back, y, ms) {
  const t0 = Date.now();
  await page.mouse.move(x, y, { steps: 2 }); await page.waitForTimeout(ms);
  await page.mouse.move(back, y, { steps: 2 });
  const took = Date.now() - t0;
  if (took > GRACE - 50) throw new Busy('the machine was busy: a slip of ' + ms + ' ms took ' + took + ' ms, which is no slip any more. Run this check again.');
  await page.waitForTimeout(REST);
}
const stepsAbove = (page, n) => page.waitForFunction(n => +(document.getElementById('stage').dataset.steps || 0) > n, n, { timeout: 4000 });
const triesAbove = (page, n) => page.waitForFunction(n => +(document.getElementById('stage').dataset.tries || 0) > n, n, { timeout: 4000 });
/* the answers are open: the first bill can be touched (in hover the price is touched first: the look step) */
async function answers(page, look = true) {
  if (look) {
    await page.waitForSelector('#play .touchme[data-armed], ' + BILL(0) + '[data-armed]', { timeout: 15000 });
    for (let n = 0; n < 4 && await page.locator('#play .touchme[data-armed]').count(); n++) { await moveOn(page, '#play .touchme[data-armed]'); await page.waitForTimeout(520); }
    await rest(page);
  }
  await page.waitForSelector(BILL(0) + '[data-armed]', { timeout: 15000 });
}
/* a bill, by a hold: the pointer goes onto it and stays until the page has counted the step */
async function holdBill(page, k) { const s = (await state(page)).steps; await moveOn(page, BILL(k)); await stepsAbove(page, s); }
/* Pay, by a hold: until the page has counted the try */
async function holdPay(page) { const s = (await state(page)).tries; await moveOn(page, PAY); await triesAbove(page, s); }
/* the same by clicks (the page ignores a click that comes too soon after a pick, so each waits first) */
async function clickBill(page, k) { const s = (await state(page)).steps; await page.waitForTimeout(PAUSE); await page.locator(BILL(k)).click({ force: true }); await stepsAbove(page, s); }
async function clickPay(page) { const s = (await state(page)).tries; await page.waitForTimeout(PAUSE); await page.locator(PAY).click({ force: true }); await triesAbove(page, s); }
/* after a wrong Pay: the way has been shown and the answers are open again (the bills are back) */
const openAgain = (page, tries) => page.waitForFunction(t => {
  const s = document.getElementById('stage'), b = document.querySelector('#stage .bp-bills .bill'), p = document.querySelector('#stage .bp-pay');
  return +(s.dataset.tries || 0) === t && b && b.hasAttribute('data-armed') && !p.classList.contains('no');
}, tries, { timeout: 8000 });
/* after a second wrong Pay: the answer is shown, Pay is framed and can be picked */
const shownNow = page => page.waitForSelector(PAY + '.show[data-armed]', { timeout: 8000 });
/* the next problem is on the page (its first bill can be touched, or its price is to be touched) */
const nextProblem = (page, thing) => page.waitForFunction(t => {
  const n = document.querySelector('#stage .bp-thing');
  return n && n.textContent === t && !!document.querySelector('#play .touchme[data-armed], #stage .bp-bills .bill[data-armed]');
}, thing, { timeout: 10000 });
async function menu(page, button) {
  await page.waitForTimeout(PAUSE);
  await page.click('#menubtn'); await page.waitForSelector('#menu:not([hidden])'); await page.waitForTimeout(PAUSE);
  if (button) await page.locator('#menu button', { hasText: button }).click();
}
const endSheet = async page => { await menu(page, 'End sheet'); await page.waitForSelector('#home:not([hidden])', { timeout: 5000 }); await page.waitForTimeout(150); };

/* ---------- the checks ---------- */
const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };
const one = scoredItems[0];              // the first scored problem: $15, three of five $5 bills
ok(one.answer === 3 && one.bills.length === 5, 'these checks need a first scored problem of five bills whose answer is three');

/* 1. THE TOUCHES ARE HIS */
check('touches: only the next bill from the left can be touched, and Pay only after a bill; a bill out of turn does nothing', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    eq(await state(page), { n: 0, touched: '00000', lit: '00000', counts: ',,,,', armed: '10000', pay: 'not armed, faded', steps: 0, tries: 0, help: true }, 'the page when the answers open');
    const before = (await snds(page)).length;
    await moveOn(page, BILL(2)); await page.waitForTimeout(250);
    eq(await page.locator(BILL(2) + '.dwelling').count(), 0, 'a ring filling on a bill out of turn');
    await page.waitForTimeout(REST);
    await moveOn(page, PAY); await page.waitForTimeout(REST);                      // Pay, with no bill touched
    eq(await page.locator(PAY + '.dwelling').count(), 0, 'a ring filling on Pay with no bill touched');
    await page.mouse.click(...Object.values(await centre(page, BILL(3)))); await page.waitForTimeout(PAUSE);
    await page.mouse.click(...Object.values(await centre(page, PAY))); await page.waitForTimeout(PAUSE);
    eq([(await state(page)).n, (await state(page)).steps, (await state(page)).tries], [0, 0, 0], 'bills touched, steps, tries after holds and clicks out of turn');
    eq((await snds(page)).slice(before), [], 'sounds for holds and clicks out of turn');
    await rest(page);
    await holdBill(page, 0);
    eq(await state(page), { n: 1, touched: '10000', lit: '10000', counts: ',,,,', armed: '11000', pay: 'armed', steps: 1, tries: 0, help: true }, 'the page after the first bill');
    await holdBill(page, 1);
    eq(await state(page), { n: 2, touched: '11000', lit: '11000', counts: ',,,,', armed: '01100', pay: 'armed', steps: 2, tries: 0, help: true }, 'the page after the second bill');
    eq((await snds(page)).slice(before).filter(s => s[0] === 'found'), [['found', 1], ['found', 2]], 'the ring of a touched bill rises with the number of bills');
    eq(await lastSession(page), null, 'touching bills wrote a score');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('touches: a pointer that passes over the bills and Pay touches none', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await holdBill(page, 0); await rest(page);
    const a = await box(page, BILL(0)), b = await box(page, BILL(4)), y = a.y + a.height / 2, p = await centre(page, PAY);
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k <= 24; k++) { await page.mouse.move(a.x - 60 + (b.x + b.width + 120 - a.x) * k / 24, y); await page.waitForTimeout(40); }   // along the row
      for (let k = 0; k <= 8; k++) { await page.mouse.move(p.x - 420 + 840 * k / 8, p.y); await page.waitForTimeout(40); }                              // across Pay
    }
    await rest(page); await page.waitForTimeout(400);
    eq([(await state(page)).n, (await state(page)).steps, (await state(page)).tries], [1, 1, 0], 'bills touched, steps, tries after the pointer passed over');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 2. NOTHING COUNTS FOR HIM */
for (const countAloud of [false, true]) {
  check('no count: nothing is shown or said while he touches, no bill says "touch me next", Pay looks the same at every number of bills' + (countAloud ? ', also with "Count aloud" on (and the record does not say "count aloud on")' : ''), async () => {
    const t = await open(HOVER + '&item=1', countAloud ? { countAloud: true } : null);
    const { page } = t;
    /* how Pay looks, and how the next bill looks beside a bill that waits */
    const look = () => page.evaluate(() => {
      const css = e => { const s = getComputedStyle(e); return [s.opacity, s.backgroundColor, s.boxShadow, s.outlineStyle, s.outlineColor, s.transform, s.animationName, s.filter].join(' | '); };
      const bills = [...document.querySelectorAll('#stage .bp-bills .bill')], n = bills.filter(b => b.classList.contains('touched')).length;
      const pay = document.querySelector('#stage .bp-pay');
      return { pay: css(pay) + ' | ' + [...pay.classList].filter(c => c !== 'dwelling').sort().join(' '), next: bills[n] ? css(bills[n]) : '', waits: bills[n + 1] ? css(bills[n + 1]) : '' };
    });
    try {
      await answers(page);
      const said = (await spoken(page)).length;
      const pays = [];
      for (let k = 0; k < 4; k++) {
        await holdBill(page, k); await rest(page); await page.waitForTimeout(450);     // (the lift of the bill has settled)
        const l = await look();
        pays.push(l.pay);
        if (k < 3) eq(l.next, l.waits, 'the next bill looks different from a bill that waits, after ' + (k + 1) + ' bill(s)');
        eq((await state(page)).counts, ',,,,', 'a count over the bills after ' + (k + 1) + ' bill(s)');
      }
      eq(pays, [pays[0], pays[0], pays[0], pays[0]], 'how Pay looks with 1, 2, 3 and 4 bills touched (3 is the price)');
      eq((await spoken(page)).slice(said), [], 'what the voice said while he touched');
      eq(await bottom(page), '', 'the line at the bottom while he touches');
      /* one too many: he puts the fourth bill back and pays with three */
      await holdBill(page, 3);
      eq((await state(page)).n, 3, 'bills touched after the fourth was put back');
      await holdPay(page);
      await nextProblem(page, scoredItems[1].thing);
      const s = await lastSession(page);
      eq([s.first, s.helped, s.asks[0].out, s.asks[0].picks], [1, 0, 'first', [payWith(one, 3)]], 'the record: first try, with help, outcome, what was picked');
      ok(!s.supports.includes('count aloud on'), 'the record says "count aloud on": ' + JSON.stringify(s.supports));
      eq((await spoken(page)).slice(said).filter(l => l.startsWith('count: ')), [], 'counts the voice said');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* 3. RIGHT, WRONG, SHOWN, HELP */
check('right: the first try gives the star, the paid look, the till and the record line; the counters count every pick', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    for (let k = 0; k < 3; k++) await holdBill(page, k);
    await holdPay(page);
    await page.waitForSelector('#stage .bp-bills.bp-on', { timeout: 3000 });
    await page.waitForFunction(() => document.querySelectorAll('#stage .bp-bills .bill.bp-paid').length === 3, null, { timeout: 3000 });
    const paid = await page.evaluate(() => [...document.querySelectorAll('#stage .bp-bills .bill')].map(b => (b.classList.contains('bp-paid') ? 'paid ' : '') + b.querySelector('.cnt').textContent + (b.classList.contains('touched') ? ' tick' : '')));
    eq(paid, ['paid 5', 'paid 10', 'paid 15', '', ''], 'the paid look: the running counts on the bills up to the price, no tick left');
    ok(await page.locator(PAY + '.yes').count() === 1, 'Pay has no right mark');
    eq(await bottom(page), '$15. You stopped at the price.', 'the line at the bottom');
    await nextProblem(page, scoredItems[1].thing);
    eq((await snds(page, 'till', 'right', 'wrong')).map(s => s[0]), ['right', 'till'], 'the bells and the till');
    const s = await lastSession(page);
    eq([s.first, s.answered, s.missed, s.asks.length, s.asks[0].i, s.asks[0].out, s.asks[0].how, s.asks[0].picks], [1, 1, [], 1, one.id, 'first', 'hover', [payWith(one, 3)]], 'the record');
    eq([s.holds, s.clicks, s.mode], [4, 0, 'hover'], 'the record\'s counters: holds, clicks, how');
    eq(await page.locator('#stamps .stamp.star, #stamps .stamp .ai, #stamps .stamp.done').count() > 0, true, 'the star on the first stamp');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

for (const [name, n] of [['too few', 2], ['too many', 4]]) {
  check('wrong: ' + name + ' bills: the bills go back, the count is said, "Stop at $15." stays, the second try is "fixed" and under "missed" with both payments', async () => {
    const t = await open(CLICK + '&item=1');
    const { page } = t;
    try {
      await answers(page, false);
      const wrongLines = await page.evaluate(async () => (await import('/js/engine/phrases.js')).PHRASES.wrong);
      const said = (await spoken(page)).length, shown = (await lines(page)).length;
      for (let k = 0; k < n; k++) await clickBill(page, k);
      await clickPay(page);
      await openAgain(page, 1);
      eq((await lines(page)).slice(shown).map(l => wrongLines.includes(l) ? '(the app\'s line for a wrong pick)' : l), ['(the app\'s line for a wrong pick)', 'Count with me.', 'Stop at $15.'], 'the lines at the bottom after the wrong Pay');
      /* (Help stays on offer after a first miss, as on every sheet) */
      eq(await state(page), { n: 0, touched: '00000', lit: '11100', counts: '5,10,15,,', armed: '10000', pay: 'not armed, faded', steps: n, tries: 1, help: true }, 'the page after the way was shown');
      eq(await bottom(page), 'Stop at $15.', 'the line that stays');
      eq((await spoken(page)).slice(said), counts(one), 'what the voice said after the miss');
      eq(await page.locator(PAY + '.no, ' + PAY + '.soft').count(), 0, 'Pay still has its wrong mark');
      for (let k = 0; k < 3; k++) await clickBill(page, k);
      eq((await state(page)).counts, '5,10,15,,', 'the counts stay over the bills while he touches again');
      await clickPay(page);
      await nextProblem(page, scoredItems[1].thing);
      const s = await lastSession(page);
      eq([s.first, s.fixed, s.asks[0].out, s.asks[0].picks], [0, 1, 'fixed', [payWith(one, n), payWith(one, 3)]], 'the record: first try, fixed, outcome, what was picked');
      eq(s.missed, [one.label + ': picked ' + payWith(one, n) + ', then ' + payWith(one, 3)], 'the "missed" line');
      eq((await snds(page, 'till')).length, 1, 'the till after a fixed answer');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

check('shown: after a second miss the app ticks the bills itself, the line is "Stop at $15. Pick Pay to go on.", only Pay can be picked, and it is paid quietly', async () => {
  const t = await open(CLICK + '&item=1');
  const { page } = t;
  try {
    await answers(page, false);
    for (let k = 0; k < 2; k++) await clickBill(page, k);
    await clickPay(page); await openAgain(page, 1);
    for (let k = 0; k < 4; k++) await clickBill(page, k);
    const said = (await spoken(page)).length, shown = (await lines(page)).length;
    const wrongLines = await page.evaluate(async () => (await import('/js/engine/phrases.js')).PHRASES.wrong);
    await clickPay(page); await shownNow(page);
    eq((await lines(page)).slice(shown).map(l => wrongLines.includes(l) ? '(the app\'s line for a wrong pick)' : l), ['(the app\'s line for a wrong pick)', 'Stop at $15.', 'Stop at $15. Pick Pay to go on.'], 'the lines at the bottom after the second wrong Pay');
    eq(await state(page), { n: 3, touched: '11100', lit: '11100', counts: '5,10,15,,', armed: '00000', pay: 'armed', steps: 6, tries: 2, help: false }, 'the page after the answer was shown');
    eq(await bottom(page), 'Stop at $15. Pick Pay to go on.', 'the line at the bottom');
    eq((await spoken(page)).slice(said), counts(one), 'what the voice said: the count again');
    await page.waitForTimeout(PAUSE);
    for (const k of [2, 3, 0]) { await page.mouse.click(...Object.values(await centre(page, BILL(k)))); await page.waitForTimeout(PAUSE); }   // no bill is a step any more
    eq([(await state(page)).n, (await state(page)).steps], [3, 6], 'bills touched, steps after clicks on the bills');
    const c = await centre(page, '#coachtext');
    await page.mouse.click(c.x, c.y); await page.waitForTimeout(250);
    eq((await heardLines(page)).slice(-1), [['Stop at $15.', 'Pick Pay to go on.']], 'what a click on the line reads: the two recorded lines');
    await clickPay(page);
    await nextProblem(page, scoredItems[1].thing);
    const s = await lastSession(page);
    eq([s.first, s.shown, s.asks[0].out, s.asks[0].picks], [0, 1, 'shown', [payWith(one, 2), payWith(one, 4), payWith(one, 3)]], 'the record');
    eq(s.missed, [one.label + ': picked ' + payWith(one, 2) + ', then ' + payWith(one, 4) + ', then ' + payWith(one, 3)], 'the "missed" line');
    eq((await snds(page, 'till')).length, 0, 'the till rang for an answer that had to be shown');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('help: the Help button counts with him, also after some bills were touched, and the answer is "with help"', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await holdBill(page, 0); await holdBill(page, 1);
    const said = (await spoken(page)).length;
    await moveOn(page, HELP);
    await page.waitForFunction(() => document.querySelectorAll('#stage .bp-bills .bill.lit .cnt').length === 3 && [...document.querySelectorAll('#stage .bp-bills .bill .cnt')].filter(c => c.textContent).length === 3 && !!document.querySelector('#stage .bp-bills .bill[data-armed]'), null, { timeout: 8000 });
    eq(await state(page), { n: 0, touched: '00000', lit: '11100', counts: '5,10,15,,', armed: '10000', pay: 'not armed, faded', steps: 2, tries: 0, help: false }, 'the page after Help');
    eq((await spoken(page)).slice(said), counts(one), 'what the voice said on Help');
    eq(await bottom(page), 'Stop at $15.', 'the line that stays');
    for (let k = 0; k < 3; k++) await holdBill(page, k);
    await holdPay(page);
    await nextProblem(page, scoredItems[1].thing);
    const s = await lastSession(page);
    eq([s.first, s.helped, s.asks[0].out, s.asks[0].picks, s.missed], [0, 1, 'help', [payWith(one, 3)], []], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 4. PUTTING A BILL BACK */
check('resting: a pointer that rests on the bill it just touched does not put it back, also when it drifts; a click does; the bill just put back is not touched again by the resting pointer', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await holdBill(page, 0);                                                       // the pointer stays on the bill
    const c = await centre(page, BILL(0));
    await page.waitForTimeout(REST);
    eq([(await state(page)).n, (await state(page)).steps], [1, 1], 'bills touched, steps after the pointer rested on the touched bill');
    await page.mouse.move(c.x + 12, c.y + 2, { steps: 3 }); await page.waitForTimeout(REST);   // a resting foot drifts 12 px
    await page.mouse.move(c.x - 2, c.y + 10, { steps: 3 }); await page.waitForTimeout(REST);
    eq([(await state(page)).n, (await state(page)).steps], [1, 1], 'bills touched, steps after the resting pointer drifted on the touched bill');
    eq(await page.locator(BILL(0) + '.dwelling').count(), 0, 'a ring filling on the bill under the resting pointer');
    await page.mouse.click(c.x, c.y); await stepsAbove(page, 1);                   // a click is his own act: the bill goes back at once
    eq(await state(page), { n: 0, touched: '00000', lit: '00000', counts: ',,,,', armed: '10000', pay: 'not armed, faded', steps: 2, tries: 0, help: true }, 'the page after the bill was put back by a click');
    /* the bill that was just put back is the next bill again, right under the pointer */
    await page.waitForTimeout(REST);
    await page.mouse.move(c.x + 12, c.y + 2, { steps: 3 }); await page.waitForTimeout(REST);
    await page.mouse.move(c.x - 2, c.y + 10, { steps: 3 }); await page.waitForTimeout(REST);
    eq([(await state(page)).n, (await state(page)).steps], [0, 2], 'bills touched, steps after the pointer rested and drifted on the bill that was just put back');
    await rest(page); await page.waitForTimeout(AWAY);
    await holdBill(page, 0);                                                       // it left and came back: touched
    eq([(await state(page)).n, (await state(page)).steps], [1, 3], 'bills touched, steps after the pointer left the bill and came back');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* The gap between two bills is narrower than two near-miss edges (engine/access.js, SLOP), so every point of it is
   "near" both bills, and the nearer one gets the pointer. A pointer that rests at the edge of a bill and drifts
   into the gap for a moment is then nearer to the bill beside it: it has still not left the bill it rests on. */
/* (shared by the two checks) the two first bills, the gap between them, and how far out of a bill the drift goes */
async function edges(page) {
  await page.waitForTimeout(500);                                                  // (a bill that was just picked springs for a moment: measure it at rest)
  const b0 = await box(page, BILL(0)), b1 = await box(page, BILL(1)), y = b0.y + b0.height / 2;
  const gap = b1.x - (b0.x + b0.width), out = Math.min(13, Math.round(gap * 0.62));
  ok(gap > 16 && gap < 28 && gap - out < out, 'this check needs a gap between two bills wider than one near-miss edge (14 px) and narrower than two; it is ' + gap + ' px');
  /* 3 px inside the first bill's right edge, and inside the second bill's left edge; and the far side of the gap,
     1 px from the other bill: farther from this one than a near miss */
  return { in0: b0.x + b0.width - 3, in1: b1.x + 3, far0: b1.x - 1, far1: b0.x + b0.width + 1, y, out };
}
const seen = async page => { const s = await state(page); return [s.n, s.steps]; };
check('resting: at the edge of the bill just touched, a slip into the gap beside it or across it and straight back is no leaving: the bill is not put back', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await holdBill(page, 0);
    const { in0, far0, y, out } = await edges(page);
    await page.mouse.move(in0, y, { steps: 4 }); await page.waitForTimeout(REST);
    eq(await seen(page), [1, 1], 'bills touched, steps after the pointer came to rest at the edge of the bill it touched');
    await slip(page, in0 + 3 + out, in0, y, 60);                                   // in the gap, nearer to the next bill, for a moment
    eq(await seen(page), [1, 1], 'bills touched, steps after the resting pointer drifted into the gap for a moment and came back (the bill it touched must not go back)');
    await slip(page, far0, in0, y, 80);                                            // a jerk across the gap, to the edge of the next bill, and straight back
    eq(await seen(page), [1, 1], 'bills touched, steps after the resting pointer jerked across the gap and came back at once (a slip is no leaving: the bill it touched must not go back)');
    await rest(page); await page.waitForTimeout(AWAY);                              // leaving is still leaving: away and back, and the bill goes back
    await holdBill(page, 0);
    eq(await seen(page), [0, 2], 'bills touched, steps after the pointer left the bill and came back');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('resting: at the edge of the bill just put back, a slip into the gap beside it or across it and straight back is no leaving: the bill is not touched again, and the bill beside it stays', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await holdBill(page, 0); await holdBill(page, 1);
    const { in1, far1, y, out } = await edges(page);
    await rest(page); await page.waitForTimeout(AWAY);
    await page.mouse.move(in1 + 30, y - 12); await page.mouse.move(in1 + 7, y - 3, { steps: 3 }); await page.mouse.move(in1, y, { steps: 2 });
    await stepsAbove(page, 2);                                                     // the second bill is put back by a hold 3 px inside its left edge
    eq(await seen(page), [1, 3], 'bills touched, steps after the second bill was put back by a hold at its left edge');
    await page.waitForTimeout(REST);
    await slip(page, in1 - 3 - out, in1, y, 60);                                   // in the gap, nearer to the first bill (which can be put back now), for a moment
    eq(await seen(page), [1, 3], 'bills touched, steps after the resting pointer drifted into the gap for a moment and came back (the bill it put back must not be touched again, and the first bill must stay)');
    await slip(page, far1, in1, y, 80);                                            // a jerk across the gap, to the edge of the first bill, and straight back
    eq(await seen(page), [1, 3], 'bills touched, steps after the resting pointer jerked across the gap and came back at once (a slip is no leaving: the bill it put back must not be touched again)');
    await rest(page); await page.waitForTimeout(AWAY);                              // leaving is still leaving: away and back, and the bill is touched
    await holdBill(page, 1);
    eq(await seen(page), [2, 4], 'bills touched, steps after the pointer left the bill and came back');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* The same at a slower pace, with a hold time of 0.9 s: the pointer drifts into the gap and stays there for half a
   second, longer than a slip and shorter than a hold. All that time it is nearer to the next bill, and still within
   a near miss of the bill it rests on: it has not left that bill. */
check('resting: at the edge of the bill just touched, half a second in the gap beside it, still within a near miss, is no leaving: the bill is not put back', async () => {
  const dwell = 900, t = await open('hover=1&dwell=' + dwell + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await holdBill(page, 0);
    const { in0, y, out } = await edges(page);
    await page.mouse.move(in0, y, { steps: 4 }); await page.waitForTimeout(300);
    const t0 = Date.now();
    await page.mouse.move(in0 + 3 + out, y, { steps: 2 }); await page.waitForTimeout(500);   // in the gap, nearer to the next bill
    await page.mouse.move(in0, y, { steps: 2 });
    const took = Date.now() - t0;
    if (took > dwell - 150) throw new Busy('the machine was busy: half a second in the gap took ' + took + ' ms, as long as a hold. Run this check again.');
    await page.waitForTimeout(Math.round(dwell * UNDER * 2));
    eq(await seen(page), [1, 1], 'bills touched, steps after the resting pointer stayed in the gap for half a second, within a near miss of the bill it touched, and came back (that bill must not go back, and the next bill must not be touched)');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('put back: the last touched bill goes back by a hold once the pointer has left it, with a soft tick; a resting pointer does not touch it again; only the last one can go back', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await holdBill(page, 0); await holdBill(page, 1);
    await rest(page); await page.waitForTimeout(AWAY);
    await moveOn(page, BILL(0)); await page.waitForTimeout(REST);                  // the first bill is not the last touched one: nothing
    eq([(await state(page)).n, (await state(page)).steps], [2, 2], 'bills touched, steps after a hold on the first bill');
    const ticks = (await snds(page, 'tick')).length;
    await holdBill(page, 1);                                                       // the pointer left the second bill and came back: it goes back
    eq(await state(page), { n: 1, touched: '10000', lit: '10000', counts: ',,,,', armed: '11000', pay: 'armed', steps: 3, tries: 0, help: true }, 'the page after the second bill was put back');
    eq((await snds(page, 'tick')).length, ticks + 1, 'the soft tick of a bill that is put back');
    const c = await centre(page, BILL(1));
    await page.waitForTimeout(REST);
    await page.mouse.move(c.x + 12, c.y + 2, { steps: 3 }); await page.waitForTimeout(REST);   // the resting pointer drifts on the bill it just put back
    await page.mouse.move(c.x - 2, c.y + 10, { steps: 3 }); await page.waitForTimeout(REST);
    eq([(await state(page)).n, (await state(page)).steps], [1, 3], 'bills touched, steps after the pointer rested and drifted on the bill that was just put back');
    await rest(page); await page.waitForTimeout(AWAY);
    await holdBill(page, 1);
    eq([(await state(page)).n, (await state(page)).steps], [2, 4], 'bills touched, steps after the pointer left and came back');
    await holdBill(page, 2);
    await holdPay(page);                                                           // judged on the bills that are touched now
    await nextProblem(page, scoredItems[1].thing);
    const s = await lastSession(page);
    eq([s.asks[0].out, s.asks[0].picks], ['first', [payWith(one, 3)]], 'the record: a bill put back on the way is no miss');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 5. A RESTING POINTER ON PAY after the second miss */
check('resting: after a second miss, Pay under the resting pointer is not picked until the pointer has moved, and then takes the longer hold', async () => {
  const dwell = 600, t = await open('hover=1&dwell=' + dwell + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await holdBill(page, 0); await holdPay(page); await openAgain(page, 1);        // the first miss
    await holdBill(page, 0); await holdPay(page);                                  // the second: the pointer stays on Pay
    const c = await centre(page, PAY);
    await shownNow(page);
    await page.waitForTimeout(dwell * 3);
    eq((await state(page)).tries, 2, 'tries after the pointer rested on the shown Pay without moving');
    await page.mouse.move(c.x + 5, c.y, { steps: 2 }); await page.waitForTimeout(dwell * 3);
    eq((await state(page)).tries, 2, 'tries after the pointer moved 5 px (it has to move 9)');
    eq(await page.locator(PAY + '.dwelling').count(), 0, 'a ring filling on Pay before the pointer moved far enough');
    await page.mouse.move(c.x + 16, c.y + 1, { steps: 2 });                        // it moved: the hold starts, the longer one
    const t0 = await now(page);
    await page.waitForTimeout(Math.round(dwell * 1.15));
    eq((await state(page)).tries, 2, 'tries after ' + Math.round(dwell * 1.15) + ' ms on Pay (the usual hold is ' + dwell + ' ms, here it is ' + dwell * UNDER + ')');
    const t1 = await (await triesAbove(page, 2)).evaluate(() => performance.now());
    ok(t1 - t0 >= dwell * UNDER * .92 && t1 - t0 <= dwell * UNDER + 600, 'Pay was picked after ' + Math.round(t1 - t0) + ' ms on it, expected about ' + dwell * UNDER);
    await nextProblem(page, scoredItems[1].thing);
    eq((await lastSession(page)).asks[0].out, 'shown', 'the outcome');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 6. CLICKS */
check('clicks: two clicks close together: the second is ignored, and nothing breaks', async () => {
  const t = await open(CLICK + '&item=1');
  const { page } = t;
  try {
    await answers(page, false);
    await page.waitForTimeout(PAUSE);
    const b0 = await centre(page, BILL(0)), b1 = await centre(page, BILL(1));
    await page.mouse.click(b0.x, b0.y); await page.waitForTimeout(110); await page.mouse.click(b1.x, b1.y);   // the second comes 110 ms after the first
    await page.waitForTimeout(PAUSE);
    eq([(await state(page)).n, (await state(page)).steps], [1, 1], 'bills touched, steps after two clicks close together on two bills');
    await page.mouse.click(b0.x, b0.y); await page.waitForTimeout(110); await page.mouse.click(b0.x, b0.y);   // twice on the same bill: put back once, not touched again
    await page.waitForTimeout(PAUSE);
    eq([(await state(page)).n, (await state(page)).steps], [0, 2], 'bills touched, steps after two clicks close together on the touched bill');
    for (let k = 0; k < 3; k++) await clickBill(page, k);
    await page.waitForTimeout(PAUSE);
    const p = await centre(page, PAY);
    await page.mouse.click(p.x, p.y); await page.waitForTimeout(110); await page.mouse.click(p.x, p.y);       // twice on Pay: one answer
    await nextProblem(page, scoredItems[1].thing);
    eq([(await state(page)).n, (await state(page)).steps, (await state(page)).tries], [0, 0, 0], 'the next problem: bills touched, steps, tries');
    const s = await lastSession(page);
    eq([s.first, s.asks.length, s.asks[0].out, s.asks[0].picks, s.asks[0].how, s.clicks, s.holds], [1, 1, 'first', [payWith(one, 3)], 'click', 6, 0], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 7. "DO IT TOGETHER" */
check('together: the app counts first, then he touches the bills and picks Pay; nothing is scored', async () => {
  const t = await open(HOVER), it = sheet.items[0];
  const { page } = t;
  try {
    ok(it.guided && it.answer === 2, 'the first problem of the sheet is not "Do it together" with two bills any more: this check needs it');
    await answers(page, false);
    eq(await spoken(page), ['problem: ' + sheet.directions, CUE, ...counts(it)], 'what the voice said before he touches');
    eq(await state(page), { n: 0, touched: '00000', lit: '11000', counts: '5,10,,,', armed: '10000', pay: 'not armed, faded', steps: 0, tries: 0, help: false }, 'the page when the answers open');
    eq(await bottom(page), 'Stop at $10.', 'the line that stays');
    eq((await page.locator('#stage h2.ask').textContent()).trim(), heading(it), 'the heading');
    await holdBill(page, 0); await holdBill(page, 1);
    eq((await state(page)).counts, '5,10,,,', 'the counts over the bills while he touches');
    await holdPay(page);
    await page.waitForSelector(PAY + '.yes', { timeout: 3000 });
    eq([(await state(page)).steps, (await state(page)).tries], [2, 1], 'full holds: two bills and Pay');
    await nextProblem(page, one.thing);
    eq(await lastSession(page), null, '"Do it together" wrote a score');
    eq((await spoken(page)).filter(l => l.startsWith('problem: ')), ['problem: ' + sheet.directions, CUE, 'problem: ' + heading(one)], 'the problems the voice read');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* the whole sheet with the robot: the practice round, the guessing plan */
{
  const twice = it => [...counts(it), ...counts(it)];
  const guided = sheet.items.filter(i => i.guided);
  /* the robot's wrong first pick here is one bill and Pay. After each miss the count is said; the missed problems
     come back in practice (four at most), where the way is shown first and again after the miss there */
  const missedAll = ['problem: ' + sheet.directions, CUE, ...guided.flatMap(twice), ...scoredItems.flatMap(it => ['problem: ' + heading(it), ...counts(it)]), ...scoredItems.slice(0, 4).flatMap(twice)];
  check('robot: every first Pay wrong, by holds: every problem is "fixed", the missed problems come back in practice, and the voice says the problem once and the counts', async () => {
    const run = await robot('hover', 'wrong1'); sound(run);
    eq([run.r.score, run.r.fixed, run.r.shown, run.r.helped, run.r.practiced, run.r.clicks], ['0/5', 5, 0, 0, 4, 0], 'score, fixed, shown, with help, practiced, clicks');
    eq(run.spoken, missedAll, 'what the voice said');
  });
  check('robot: the guessing plan ends the sheet, by clicks', async () => { const run = await robot('click', 'mash'); sound(run); eq(run.r.stray, [], 'lines the voice said that are no problem and no count'); });
  check('robot: the guessing plan ends the sheet, by holds', async () => { const run = await robot('hover', 'mash'); sound(run); eq(run.r.stray, [], 'lines the voice said that are no problem and no count'); });
}

/* 8. THE AIDE */
check('aide: "Skip this problem" during the touches: the problem is skipped with no pick, and the next problem starts clean', async () => {
  const t = await open(CLICK + '&item=1'), two = scoredItems[1];
  const { page } = t;
  try {
    await answers(page, false);
    await clickBill(page, 0); await clickBill(page, 1);
    await menu(page, 'Skip this problem');
    await nextProblem(page, two.thing);
    await page.waitForSelector(BILL(0) + '[data-armed]', { timeout: 8000 });
    eq(await state(page), { n: 0, touched: '00000', lit: '00000', counts: ',,,,', armed: '10000', pay: 'not armed, faded', steps: 0, tries: 0, help: true }, 'the next problem');
    for (let k = 0; k < two.answer; k++) await clickBill(page, k);
    await clickPay(page);
    await nextProblem(page, scoredItems[2].thing);
    const s = await lastSession(page);
    eq([s.skipped, s.first, s.missed, s.asks.map(a => [a.i, a.out, a.picks])], [1, 1, [], [[one.id, 'skip', []], [two.id, 'first', [payWith(two, two.answer)]]]], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('aide: "End sheet" during the correction keeps the wrong first pick, also when the bills of the right payment are already touched again', async () => {
  const t = await open(CLICK + '&item=1');
  const { page } = t;
  try {
    await answers(page, false);
    await clickBill(page, 0); await clickBill(page, 1);
    await clickPay(page); await openAgain(page, 1);
    for (let k = 0; k < 3; k++) await clickBill(page, k);                          // Pay would be right now
    eq((await state(page)).n, 3, 'bills touched before "End sheet"');
    await endSheet(page);
    const s = await lastSession(page);
    ok(s, 'the session left no record');
    eq([s.done, s.first, s.asks.length, s.asks[0].out, s.asks[0].picks, s.missed], [false, 0, 1, 'skip', [payWith(one, 2)], [one.label + ': picked ' + payWith(one, 2)]], 'the record: finished, first try, responses, outcome, picks, missed');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 9. THE RECORD */
check('record: the response time runs from the answers opening to Pay, across the touches, without the time the Menu was open', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });
    await moveOn(page, '#play .touchme[data-armed]');                              // the look step: the price
    const t0 = await (await page.waitForFunction(() => !!document.querySelector('#stage .bp-bills .bill[data-armed]'), null, { timeout: 15000 })).evaluate(() => performance.now());
    await page.waitForTimeout(300);
    await holdBill(page, 0); await page.waitForTimeout(300);
    await holdBill(page, 1);
    await page.waitForTimeout(PAUSE);
    await page.click('#menubtn'); const m0 = await now(page);                      // the Menu, between two touches
    await page.waitForSelector('#menu:not([hidden])'); await page.waitForTimeout(900);
    await page.locator('#menu button', { hasText: 'Back to the sheet' }).click(); const m1 = await now(page);
    await page.waitForTimeout(200);
    await holdBill(page, 2);
    await moveOn(page, PAY);
    const t1 = await (await triesAbove(page, 0)).evaluate(() => performance.now());
    await nextProblem(page, scoredItems[1].thing);
    const s = await lastSession(page), rt = s.asks[0].rt, want = Math.round(t1 - t0 - (m1 - m0));
    ok(Math.abs(rt - want) <= 300, 'the response time is ' + rt + ' ms; from the answers opening to Pay without the Menu it was about ' + want + ' ms (with the Menu ' + Math.round(t1 - t0) + ')');
    ok(rt >= 4 * DWELL, 'the response time (' + rt + ' ms) is shorter than its four holds');
    eq(s.asks[0].out, 'first', 'the outcome');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* a fast guess is a wrong first Pay that came faster than the floor of its picks (every hold: the hold time and
   300 ms; every click or tap: 650 ms). It is counted when the first Pay is made; "End sheet" saves the record. */
async function fastOf(page) { await endSheet(page); const s = await lastSession(page); ok(s, 'the session left no record'); return [s.fast, s.asks[0].out, s.asks[0].rt]; }
/* a payment played "at once" has to come in under the floor of its picks. On a busy machine the play can come out
   slower: then it was no fast guess, the page must not have counted one, and the check is played again. */
function atOnce(fast, rt, floor, picks) {
  const what = ' (the response time was ' + rt + ' ms, the floor of ' + picks + ' is ' + floor + ')';
  if (rt < floor - 3) return eq(fast, 1, 'fast guesses' + what);
  if (rt > floor + 3) eq(fast, 0, 'fast guesses of a payment that came slower than the floor' + what);
  throw new Busy('the machine was busy: the payment "at once" was not fast enough to be a fast guess' + what + '. Run this check again.');
}
check('record: one bill and Pay at once is a fast guess, by clicks', async () => {
  const t = await open('hover=0&dwell=1500&item=1');
  const { page } = t;
  try {
    await answers(page, false);
    const b0 = await centre(page, BILL(0)), p = await centre(page, PAY);
    await page.waitForTimeout(Math.max(0, 470 - (Date.now() - t.started)));         // as soon as the page takes a click again after Start
    await page.mouse.click(b0.x, b0.y); await stepsAbove(page, 0);
    await page.waitForTimeout(470);                                                // and as soon as it takes the next one
    await page.mouse.click(p.x, p.y); await triesAbove(page, 0);
    await openAgain(page, 1);
    for (let k = 0; k < 3; k++) await clickBill(page, k);
    await clickPay(page); await nextProblem(page, scoredItems[1].thing);
    const [fast, out, rt] = await fastOf(page);
    eq(out, 'fixed', 'the outcome');
    atOnce(fast, rt, 1300, 'two clicks');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('record: a counted wrong payment is no fast guess, by clicks (whatever the hold time is set to)', async () => {
  const t = await open('hover=0&dwell=1500&item=1');
  const { page } = t;
  try {
    await answers(page, false);
    await page.waitForTimeout(700);
    await page.locator(BILL(0)).click({ force: true }); await stepsAbove(page, 0);
    await page.waitForTimeout(900);
    await page.locator(BILL(1)).click({ force: true }); await stepsAbove(page, 1);
    await page.waitForTimeout(900);
    await page.locator(PAY).click({ force: true }); await triesAbove(page, 0);
    await openAgain(page, 1);
    for (let k = 0; k < 3; k++) await clickBill(page, k);
    await clickPay(page); await nextProblem(page, scoredItems[1].thing);
    const [fast, out, rt] = await fastOf(page);
    ok(rt > 1950 && rt < 5400, 'this check needs a response time between the floor of three clicks (1950 ms) and of three holds (5400 ms); it was ' + rt);
    eq([fast, out], [0, 'fixed'], 'fast guesses, outcome (the response time was ' + rt + ' ms, the floor of three clicks is 1950)');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('record: one bill and Pay at once is a fast guess, by holds', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });
    const b0 = await centre(page, BILL(0)), p = await centre(page, PAY);           // (the bills and Pay are in their places already)
    await moveOn(page, '#play .touchme[data-armed]');                              // the look step: the price
    await page.waitForSelector(BILL(0) + '[data-armed]', { timeout: 15000 });
    await page.mouse.move(b0.x, b0.y); await stepsAbove(page, 0);                  // as fast as the holds allow
    await page.mouse.move(p.x, p.y); await triesAbove(page, 0);
    await openAgain(page, 1);
    for (let k = 0; k < 3; k++) await holdBill(page, k);
    await holdPay(page); await nextProblem(page, scoredItems[1].thing);
    const [fast, out, rt] = await fastOf(page);
    ok(rt > DWELL + 300, 'this check needs a response time over the floor of one hold (' + (DWELL + 300) + ' ms); it was ' + rt);
    eq(out, 'fixed', 'the outcome');
    atOnce(fast, rt, 2 * (DWELL + 300), 'two holds');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('record: a counted wrong payment is no fast guess, by holds', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await page.waitForTimeout(500);
    await holdBill(page, 0); await page.waitForTimeout(700);
    await holdBill(page, 1); await page.waitForTimeout(700);
    await holdPay(page);
    await openAgain(page, 1);
    for (let k = 0; k < 3; k++) await holdBill(page, k);
    await holdPay(page); await nextProblem(page, scoredItems[1].thing);
    const [fast, out, rt] = await fastOf(page);
    eq([fast, out], [0, 'fixed'], 'fast guesses, outcome (the response time was ' + rt + ' ms, the floor of three holds is ' + 3 * (DWELL + 300) + ')');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
/* clicks and holds in one payment: the floor adds up each pick's own kind, the record says how the answer itself
   (Pay) was picked, and the session is written as played both ways */
check('record: four bills by clicks and Pay by a hold, at once, is a fast guess; the answer is written as a hold and the session as "both"', async () => {
  const t = await open('hover=1&dwell=1500&item=1');
  const { page } = t;
  try {
    await answers(page);
    const b = []; for (let k = 0; k < 4; k++) b.push(await centre(page, BILL(k)));
    const p = await centre(page, PAY);
    for (let k = 0; k < 4; k++) { await page.waitForTimeout(470); await page.mouse.click(b[k].x, b[k].y); await stepsAbove(page, k); }   // each click as soon as the page takes it
    await page.mouse.move(p.x, p.y); await triesAbove(page, 0);                    // and Pay by a hold of 1.5 s
    await openAgain(page, 1);
    for (let k = 0; k < 3; k++) await clickBill(page, k);
    await clickPay(page); await nextProblem(page, scoredItems[1].thing);
    await endSheet(page);
    const s = await lastSession(page); ok(s, 'the session left no record');
    const rt = s.asks[0].rt;
    eq([s.asks[0].out, s.asks[0].how, s.mode], ['fixed', 'hover', 'both'], 'the outcome, how the answer was picked, how the session was played');
    if (rt < 2700) throw new Error('this check needs a response time over the floor of the four clicks alone (2600 ms); it was ' + rt);
    atOnce(s.fast, rt, 4 * 650 + 1800, 'four clicks and one hold of 1.5 s');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('record: a counted wrong payment of two bills by clicks and Pay by a hold is no fast guess', async () => {
  const t = await open('hover=1&dwell=1500&item=1');
  const { page } = t;
  try {
    await answers(page);
    await page.waitForTimeout(900);
    await page.locator(BILL(0)).click({ force: true }); await stepsAbove(page, 0);
    await page.waitForTimeout(900);
    await page.locator(BILL(1)).click({ force: true }); await stepsAbove(page, 1);
    await page.waitForTimeout(600);
    await holdPay(page);
    await openAgain(page, 1);
    for (let k = 0; k < 3; k++) await clickBill(page, k);
    await clickPay(page); await nextProblem(page, scoredItems[1].thing);
    const [fast, out, rt] = await fastOf(page);
    if (rt <= 3200) throw new Error('this check needs a response time over the floor of two clicks and one hold of 1.5 s (3100 ms); it was ' + rt);
    if (rt >= 5300) throw new Busy('the machine was busy: the payment took ' + rt + ' ms, as long as the floor of three holds (5400 ms). Run this check again.');
    eq([fast, out], [0, 'fixed'], 'fast guesses, outcome (the response time was ' + rt + ' ms, the floor of two clicks and one hold of 1.5 s is 3100)');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* the floor of a touch is the hold time it was made with: the aide may change the hold time in the Menu in the
   middle of a payment, and the touches made before keep their own */
check('record: a hold time changed in the Menu in the middle of a payment does not change the floor of the touches made before it', async () => {
  const t = await open('hover=1&dwell=1000&item=1');
  const { page } = t;
  try {
    await page.waitForSelector('#play .touchme[data-armed]', { timeout: 15000 });
    await moveOn(page, '#play .touchme[data-armed]');                              // the look step: the price
    const t0 = await (await page.waitForFunction(() => !!document.querySelector('#stage .bp-bills .bill[data-armed]'), null, { timeout: 15000 })).evaluate(() => performance.now());
    await holdBill(page, 0); await holdBill(page, 1);                              // two holds of 1 s
    await rest(page); await page.waitForTimeout(PAUSE);
    await page.click('#menubtn'); const m0 = await now(page);
    await page.waitForSelector('#menu:not([hidden])'); await page.waitForTimeout(PAUSE);
    await page.locator('#menu button', { hasText: '3 s' }).click(); await page.waitForTimeout(PAUSE);   // the aide sets 3 s
    await page.locator('#menu button', { hasText: 'Back to the sheet' }).click();
    await page.waitForTimeout(Math.max(PAUSE, 4300 - (m0 - t0)));                // Pay at about 4.3 s of the payment's own time
    await page.locator(PAY).click({ force: true }); await triesAbove(page, 0);     // two bills for $15: a wrong payment
    await openAgain(page, 1);
    for (let k = 0; k < 3; k++) await clickBill(page, k);
    await clickPay(page); await nextProblem(page, scoredItems[1].thing);
    const [fast, out, rt] = await fastOf(page);
    /* two holds of 1 s and a click: 2 x 1300 + 650 = 3250 ms. Two holds of 3 s and a click would be 7250 ms. */
    if (rt <= 3300) throw new Error('this check needs a response time over the floor of two holds of 1 s and a click (3250 ms); it was ' + rt);
    if (rt >= 7200) throw new Busy('the machine was busy: the payment took ' + rt + ' ms, as long as the floor of two holds of 3 s and a click (7250 ms). Run this check again.');
    eq([fast, out], [0, 'fixed'], 'fast guesses, outcome (the response time was ' + rt + ' ms; the two touches were held 1 s each, a floor of 3250 ms with the click)');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
/* a fast guess is counted when the first Pay is made, so it stays in the record when "End sheet" comes in the
   middle of its correction */
check('record: "End sheet" in the middle of the correction of a fast guess keeps the fast guess', async () => {
  const t = await open('hover=0&dwell=1500&item=1');
  const { page } = t;
  try {
    await answers(page, false);
    const b0 = await centre(page, BILL(0)), p = await centre(page, PAY);
    await page.waitForTimeout(Math.max(0, 470 - (Date.now() - t.started)));         // as soon as the page takes a click again after Start
    await page.mouse.click(b0.x, b0.y); await stepsAbove(page, 0);
    await page.waitForTimeout(470);                                                // and as soon as it takes the next one
    await page.mouse.click(p.x, p.y); await triesAbove(page, 0);
    await openAgain(page, 1);                                                      // the way was shown: he is to pay again
    await endSheet(page);
    const s = await lastSession(page); ok(s, 'the session left no record');
    eq([s.done, s.asks.length, s.asks[0].out, s.asks[0].picks], [false, 1, 'skip', [payWith(one, 1)]], 'the record: finished, responses, outcome, picks');
    atOnce(s.fast, s.asks[0].rt, 1300, 'two clicks');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 10. NOTHING FLICKERS BETWEEN TWO TOUCHES */
check('steady: between two touches the opening sound is not played again, the bills do not fade, Help does not blink and no entrance is played again', async () => {
  const t = await open(HOVER + '&item=1');
  const { page } = t;
  try {
    await answers(page);
    await page.waitForTimeout(700);                                                // the bills have come in
    /* from here on, every painted frame is looked at: the lowest opacity of any bill, frames with Help hidden,
       and every entrance animation that starts on the stage */
    await page.evaluate(() => {
      const bills = [...document.querySelectorAll('#stage .bp-bills .bill')], help = document.getElementById('helpbtn');
      const w = window.__steady = { on: true, frames: 0, lowest: 1, helpHidden: 0, entrances: [] };
      const frame = () => {
        if (!w.on) return;
        w.frames++;
        for (const b of bills) w.lowest = Math.min(w.lowest, +getComputedStyle(b).opacity);
        if (help.hidden || getComputedStyle(help).display === 'none') w.helpHidden++;
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      document.getElementById('play').addEventListener('animationstart', e => { if (w.on && /^(deal|rise)$/.test(e.animationName)) w.entrances.push(e.animationName + ' on ' + e.target.className); }, true);
    });
    for (let k = 0; k < 4; k++) { await holdBill(page, k); await page.waitForTimeout(120); }
    await rest(page); await page.waitForTimeout(AWAY);
    await holdBill(page, 3);                                                       // and one put back (the pointer has left it first)
    await page.waitForTimeout(200);
    const w = await page.evaluate(() => { const w = window.__steady; w.on = false; return w; });
    ok(w.frames > 60, 'only ' + w.frames + ' frames were looked at');
    eq([w.lowest, w.helpHidden, w.entrances], [1, 0, []], 'the lowest opacity of a bill, frames with Help hidden, entrances played again (over ' + w.frames + ' frames)');
    eq((await snds(page, 'open')).length, 1, 'times the sound of the answers opening was played');
    await holdPay(page); await nextProblem(page, scoredItems[1].thing);
    eq((await lastSession(page)).asks[0].out, 'first', 'the outcome');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 12. IT FITS THE SCREEN: the problem with all five bills in its answer ($25), in every state */
for (const [w, h] of [[1366, 1024], [1180, 820], [1024, 768], [1920, 1080], [1280, 720], [1024, 1366], [768, 1024]]) {
  check('fits: ' + w + 'x' + h + ': every part of the page is inside it and nothing lies on anything else, in every state', async () => {
    const at = sheet.items.findIndex(i => !i.guided && i.answer === i.bills.length), it = sheet.items[at];
    ok(at > 0, 'no problem whose answer is every bill: this check needs one');
    const t = await open(CLICK + '&item=' + at, null, { width: w, height: h });
    const { page } = t;
    /* the boxes of the stage's parts, of every count over a bill and of the bars above and below the stage */
    const fit = name => page.evaluate(name => {
      const bad = [], r = e => e.getBoundingClientRect(), stage = document.getElementById('stage');
      const seen = e => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && r(e).height > 0; };
      const kids = [...stage.children].filter(seen);
      const top = r(document.querySelector('#play .top')).bottom, low = r(document.querySelector('#play .bottom')).top;
      const say = (what, e) => bad.push(name + ': ' + what + ' (' + (e.className || e.id) + ')');
      kids.forEach((e, k) => {
        const b = r(e);
        if (b.left < -1 || b.right > innerWidth + 1) say('wider than the page', e);
        if (b.top < top - 1) say('reaches into the bar at the top by ' + Math.round(top - b.top) + ' px', e);
        if (b.bottom > low + 1) say('reaches into the bar at the bottom by ' + Math.round(b.bottom - low) + ' px', e);
        if (k && b.top < r(kids[k - 1]).bottom - 1) say('lies on the part above it by ' + Math.round(r(kids[k - 1]).bottom - b.top) + ' px', e);
      });
      const row = document.querySelector('#stage .bp-bills'), above = kids[kids.indexOf(row) - 1], pay = document.querySelector('#stage .bp-payrow');
      for (const b of row.querySelectorAll('.bill')) {
        const c = b.querySelector('.cnt');
        if (c.textContent && above && r(c).top < r(above).bottom - 1) say('a count over a bill lies on the line above the bills by ' + Math.round(r(above).bottom - r(c).top) + ' px', b);
        if (r(b).top < (above ? r(above).bottom : top) - 1) say('a lifted bill lies on the line above the bills', b);
        if (r(b).bottom > r(pay).top + 1) say('a bill lies on Pay', b);
        if (r(b).left < -1 || r(b).right > innerWidth + 1) say('a bill is cut off at the side', b);
      }
      if (document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1) bad.push(name + ': the page scrolls');
      return bad;
    }, name);
    try {
      await answers(page, false);
      await page.waitForTimeout(600);
      const bad = [...await fit('answers open')];
      for (let k = 0; k < it.bills.length - 1; k++) await clickBill(page, k);
      await page.waitForTimeout(400);
      bad.push(...await fit('four bills touched'));
      await clickPay(page); await openAgain(page, 1);
      await page.waitForTimeout(400);
      bad.push(...await fit('after a miss, the counts over the bills'));
      for (let k = 0; k < it.bills.length; k++) await clickBill(page, k);
      await page.waitForTimeout(400);
      bad.push(...await fit('every bill touched over its count'));
      await clickPay(page);
      await page.waitForFunction(n => document.querySelectorAll('#stage .bp-bills .bill.bp-paid').length === n, it.bills.length, { timeout: 3000 });
      await page.waitForTimeout(350);
      bad.push(...await fit('paid'));
      eq(bad, [], 'what does not fit');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* ---------- run: the robot runs side by side, the rest one after the other ---------- */
let failed = 0;
const report = (name, err) => { if (err) failed++; console.log((err ? 'FAIL ' : 'ok   ') + name + (err ? '\n       ' + String(err.message || err).split('\n').join('\n       ') : '')); };
/* a check that found the machine too busy to judge is played again, three times at most */
const play = async c => {
  for (let n = 1; ; n++) {
    try { return await c.fn(); } catch (e) { if (!(e instanceof Busy) || n === 3) throw e; console.log('again ' + c.name + '\n       ' + e.message); }
  }
};
const mine = c => play(c).then(() => report(c.name), e => report(c.name, e));
const robots = checks.filter(c => /^robot/.test(c.name)), others = checks.filter(c => !robots.includes(c));
let next = 0;
await Promise.all(Array.from({ length: Math.min(3, robots.length) }, async () => { while (next < robots.length) await mine(robots[next++]); }));
for (const c of others) await mine(c);

console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of Pay at Mata Mart');
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (srv) srv.close();
process.exit(failed ? 1 : 0);
