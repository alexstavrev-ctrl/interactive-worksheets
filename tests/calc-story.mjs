/* THE CALCULATOR SHEETS WITH TIMES AND DIVIDE (sheet type calc-story, M0190-A and M0191-A), checked in a real browser
   (Playwright + Chromium). The + sheets (M0146-B, M0146-F) must play and look exactly as before.

     node tests/calc-story.mjs                 everything
     node tests/calc-story.mjs --only fit      only the checks whose name has "fit" in it
     node tests/calc-story.mjs --ref           take the M0146-B reference pictures again (only on the code of before!)
     node tests/calc-story.mjs --base http://127.0.0.1:8765

   What must be true (designs 02-times-with-calculator and 03-divide-with-calculator, ENGINE SPEC 7B):
   1. THE + SHEET IS UNCHANGED: M0146-B with the problem open and with the answers open is pixel for pixel the
      picture taken on the code of before (tests/ref/calc-story/), at 1366x1024 and 1366x940; two cards with a
      picture, the name and the price tag.
   2. THE CARDS. Times: one card, one picture, "6 sandwiches" (the 6 blue), the tag "$8 each". Divide: the amount
      card "$42" "to share" (no picture, no tag), then the count card "7" "friends" on a pale blue pill (no picture,
      no tag), of the same size; the display's number has no pill. With a picture on the count card: the picture,
      "7 friends", no pill, no tag, the same size.
   3. THE BOX: one cap per key; the two caps of a two-digit number closer than 1u, the others about 2u apart; all
      caps on one line, inside the left column.
   4. THE DISPLAY after each key (12 x 2 =, 96 / 3 =).
   5. WRONG KEYS AND PICKS: a wrong sign key, a reversed start, a second wrong pick; "Press times." / "Press divide."
      (never "divided by" in a Press line); the record (`missed`, `asks`).
   6. RIGHT: the written praise "$48. 6 times 8 is 48.", "$6. 42 divided by 7 is 6.".
   7. DO IT TOGETHER: display 0, no cap green, no card marked; the cue before each key; never scored.
   8. THE VOICE: said by itself only the directions, "Let's do it together first." and the five stories; no answer
      card is ever said or handed to `hear`.
   9. THE RECORD of whole runs: right = 4 of 4 with 22 (times) / 24 (divide) responses, wrong1 = 0 first, 4 fixed,
      wrong2 = 4 shown.
  10. IT FITS at 1366x1024 and 1366x940 (iPad Pro, full screen and with Safari's bars), by click and by hover, every
      problem, typing and answers open: nothing overlaps, nothing off the stage, no scroll, every key and answer card
      at least 9u high, the story in two lines or fewer.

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
const takeRef = !!arg('ref', false);
let base = arg('base', ''), srv = null;
if (!base) { srv = await serve(root); base = 'http://127.0.0.1:' + srv.address().port; }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-calc-'));
const REF = path.join(root, 'tests', 'ref', 'calc-story');
const PAUSE = 520;                                   // the page ignores clicks for a moment after a pick
const SIZES = [[1366, 1024], [1366, 940]];           // iPad Pro landscape: full screen, and with Safari's bars
const sheetData = id => JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', id + '.json'), 'utf8'));
/* the packet a sheet is in (the app loads the sheets of one packet) */
const packetOf = id => {
  for (const f of fs.readdirSync(path.join(root, 'content', 'packets')).sort()) {
    const p = JSON.parse(fs.readFileSync(path.join(root, 'content', 'packets', f), 'utf8'));
    if ((p.sheets || []).includes(id)) return p.id;
  }
  return '';
};

const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };

const WATCH = () => {
  window.__lines = [];
  let last = '';
  new MutationObserver(() => {
    const c = document.getElementById('coachtext'), text = c ? c.textContent : '';
    if (text !== last) { last = text; if (text) window.__lines.push(text); }
  }).observe(document, { subtree: true, childList: true, characterData: true });
};
const lines = page => page.evaluate(() => (window.__lines || []).slice());
const lastSession = page => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all[all.length - 1] || null; });

const browser = await chromium.launch();
async function open(id, query, size) {
  const context = await browser.newContext({ viewport: size || { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(WATCH);
  const p = packetOf(id);
  await page.goto(base + '/index.html?sheet=' + id + (p ? '&packet=' + p : '') + '&seed=7&test=1&' + query);
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await page.mouse.move(1360, 500);
  return { page, errors, close: () => context.close() };
}
const CLICK = 'hover=0';

/* the key that is asked now is armed (the answers are not open yet) */
const keysOpen = page => page.waitForSelector('#stage .cs-key[data-t="ok"][data-armed]', { timeout: 15000 });
const cardsOpen = page => page.waitForSelector('#stage .cs-ans[data-t="ok"][data-armed]', { timeout: 15000 });
const stepsAbove = (page, n) => page.waitForFunction(n => document.querySelectorAll('#stage .cs-cap.cs-ok').length > n, n, { timeout: 6000 });
async function pressRight(page) {
  await keysOpen(page);
  const n = await page.locator('#stage .cs-cap.cs-ok').count();
  await page.waitForTimeout(PAUSE);
  await page.locator('#stage .cs-key[data-t="ok"][data-armed]').click({ force: true });
  await stepsAbove(page, n);
}
async function pressKey(page, k) {            // a key by its sign, right or wrong
  await keysOpen(page);
  await page.waitForTimeout(PAUSE);
  await page.locator('#stage .cs-key[data-armed]', { hasText: new RegExp('^' + k.replace(/[+×÷−]/, m => '\\' + m) + '$') }).click({ force: true });
}
async function typeAll(page) { const n = await page.locator('#stage .cs-cap').count(); for (let k = 0; k < n; k++) await pressRight(page); await cardsOpen(page); }
async function pick(page, right) {
  await cardsOpen(page);
  await page.waitForTimeout(PAUSE);
  await page.locator('#stage .cs-ans[data-t="' + (right ? 'ok' : 'x') + '"][data-armed]').first().click({ force: true });
}

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

/* 1. THE + SHEET IS UNCHANGED */
async function plusShots(w, h) {
  const t = await open('M0146-B', CLICK + '&item=1', { width: w, height: h });
  const { page } = t, out = {};
  try {
    await keysOpen(page);
    await page.waitForTimeout(1200);
    out.open = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    await typeAll(page);
    await page.waitForTimeout(1500);
    out.answers = await page.screenshot({ animations: 'disabled', caret: 'hide' });
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
  return out;
}
for (const [w, h] of SIZES) {
  check('plus unchanged: M0146-B looks exactly as before at ' + w + 'x' + h + ' (problem open, answers open)', async () => {
    const got = await plusShots(w, h);
    for (const k of ['open', 'answers']) {
      const f = path.join(REF, 'M0146-B-' + k + '-' + w + 'x' + h + '.png');
      if (takeRef) { fs.mkdirSync(REF, { recursive: true }); fs.writeFileSync(f, got[k]); continue; }
      ok(fs.existsSync(f), 'no reference picture ' + f + ' (take it with --ref on the code of before)');
      const want = fs.readFileSync(f);
      if (!want.equals(got[k])) {
        const keep = path.join(tmp, '..', 'calc-story-' + k + '-' + w + 'x' + h + '.png');
        fs.writeFileSync(keep, got[k]);
        throw new Error('M0146-B (' + k + ') is not the same picture as before at ' + w + 'x' + h + ' (now: ' + keep + ')');
      }
    }
  });
}

let failed = 0;
const report = (name, err) => { if (err) failed++; console.log((err ? 'FAIL ' : 'ok   ') + name + (err ? '\n       ' + String(err.message || err).split('\n').join('\n       ') : '')); };
const mine = c => c.fn().then(() => report(c.name), e => report(c.name, e));
const robots = checks.filter(c => /^robot/.test(c.name)), others = checks.filter(c => !robots.includes(c));
let next = 0;
await Promise.all(Array.from({ length: Math.min(3, robots.length) }, async () => { while (next < robots.length) await mine(robots[next++]); }));
for (const c of others) await mine(c);

console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of the calculator sheets');
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (srv) srv.close();
process.exit(failed ? 1 : 0);
