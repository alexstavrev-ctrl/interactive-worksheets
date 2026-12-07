/* MORNING ROUTINE (sheet type morning, R0001-A), checked in a real browser (Playwright + Chromium).

     node tests/morning.mjs
     node tests/morning.mjs --base http://127.0.0.1:8765

   What must be true:
   1. EVERY SCREEN FITS: on each of the 4 screens, at the iPad size, every question box and the picture are inside
      the page (nothing under the directions line or off the side), with no page error.
   2. THE SIGN-IN CARD shows the name saved on the device (the link's #n=), never "{name}".
   3. COLDEST TO WARMEST (Alex's card 12/07: real week, order by the high): days with the same high go in either
      order. At the first place both 71° days are right; after one is picked, only the other 71° day is right
      at the next place, and the day already in the row is wrong.
   4. NOTHING GIVES AN ANSWER AWAY: before a pick, no forecast day, date or schedule card has a mark (.mr-was or
      .mr-pulse) on the question being asked.

   It starts its own web server on a free port unless --base is given. Exit code 1 when a check fails. */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
let base = arg('base', ''), srv = null;
if (!base) { srv = await serve(root); base = 'http://127.0.0.1:' + srv.address().port; }
const ID = 'R0001-A';
const sheet = JSON.parse(fs.readFileSync(path.join(root, 'content/sheets', ID + '.json'), 'utf8'));
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };

const browser = await chromium.launch();
async function open(item) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/index.html?sheet=' + ID + '&seed=7&test=1&hover=0&item=' + item + '#n=Testname');
  await p.waitForSelector('#startbtn[data-armed]'); await p.click('#startbtn');
  await p.waitForSelector('#open', { state: 'hidden' });
  await p.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 15000 });
  await p.waitForTimeout(300);
  return { p, errors, close: () => ctx.close() };
}
const pickDay = async (p, day) => { await p.click('#play button[data-k="day:' + day + '"]', { force: true }); await p.waitForTimeout(900); };
const marks = p => p.$$eval('#play [data-t]', ns => Object.fromEntries(ns.filter(n => n.dataset.k).map(n => [n.dataset.k, n.dataset.t])));

/* 1 + 4: the first problem of each screen */
const firstOf = sheet.parts.map((_, k) => sheet.items.findIndex(i => (i.part || 0) === k));
for (const [k, idx] of firstOf.entries()) {
  const { p, errors, close } = await open(idx);
  const r = await p.evaluate(() => {
    const lim = document.querySelector('#coach, .directions, #bottom') ;
    const bottom = lim ? lim.getBoundingClientRect().top : innerHeight;
    const boxes = [...document.querySelectorAll('.mr-q, .mr-panel')].map(n => n.getBoundingClientRect());
    return { over: boxes.filter(b => b.bottom > bottom + 2 || b.right > innerWidth + 1 || b.left < -1).length, n: boxes.length,
      given: document.querySelectorAll('.mr-q.on ~ * .mr-was, .mr-panel .mr-pulse').length };
  });
  check(r.n >= 4 && r.over === 0, `screen ${k + 1} (${sheet.parts[k].screen}) fits: ${r.n} boxes, ${r.over} outside`);
  check(r.given === 0, `screen ${k + 1}: nothing marked before the pick`);
  check(!errors.length, `screen ${k + 1}: no page error ${errors.join(' | ')}`);
  if (k === 0) {
    const names = await p.$$eval('.mr-q.on .mr-ctext', ns => ns.map(n => n.textContent));
    check(names.includes('Testname') && !names.some(t => t.includes('{name}')), 'the sign-in card shows the name saved on the device: ' + names.join(', '));
  }
  await close();
}

/* 3: coldest to warmest, ties either way */
const o0 = sheet.items.findIndex(i => i.kind === 'order' && i.slot === 0);
{
  const { p, close } = await open(o0);
  const m0 = await marks(p);
  check(m0['day:Mon'] === 'ok' && m0['day:Fri'] === 'ok' && m0['day:Tue'] === 'x' && m0['day:Wed'] === 'x',
    'first place: Monday and Friday (both 71°) are right, the others wrong ' + JSON.stringify(m0));
  await pickDay(p, 'Fri');
  await p.waitForFunction(() => document.querySelector('.mr-q.on .mr-mnow') && [...document.querySelectorAll('.mr-order .mr-mslot.filled')].length === 1, null, { timeout: 15000 }).catch(() => {});
  await p.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 15000 });
  const m1 = await marks(p);
  check(m1['day:Mon'] === 'ok' && m1['day:Fri'] === 'x', 'second place after Friday: only Monday is right, Friday is already in the row ' + JSON.stringify(m1));
  const slot = await p.$eval('.mr-order .mr-mslot.filled', n => n.textContent).catch(() => '');
  check(slot === 'Fri', 'Friday is written in the first place of the row: "' + slot + '"');
  await close();
}

await browser.close(); if (srv) srv.close();
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nALL MORNING CHECKS PASSED');
process.exit(fails.length ? 1 : 0);
