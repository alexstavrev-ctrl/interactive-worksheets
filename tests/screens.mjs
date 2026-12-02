/* Takes pictures of the pages that are not sheets: opening page, home, the aide's menu, the Scores page, the end page.
   It fills the device's score store with made-up sessions first, so the charts have something to show.

     node tests/screens.mjs --out shots/ [--size 1366x1024] [--base http://127.0.0.1:8765]              */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const base = arg('base', 'http://127.0.0.1:8765'), out = arg('out', 'shots');
const [W, H] = String(arg('size', '1366x1024')).split('x').map(Number);
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const shot = name => page.screenshot({ path: path.join(out, name + '-' + W + 'x' + H + '.png') });

/* made-up sessions: three sheets, several days, a rising line */
function fake() {
  const mk = (sheet, title, type, day, first, scored, extra = {}) => {
    const pct = Math.round(first / scored * 100), start = new Date(Date.UTC(2026, 10, day, 17, 5)).toISOString();
    return Object.assign({ v: 1, id: 'f' + sheet + day, sheet, title, type, packet: '2026-11-30-a', student: 'Sam', start, end: start, secs: 240 + day * 7, done: true,
      mode: 'hover', dwellMs: 1500, supports: ['problems read aloud'], goalPct: 80, scored, answered: scored, first, helped: 0, fixed: scored - first, shown: 0, skipped: 0, pct,
      fast: Math.max(0, 3 - first), slowDowns: 0, tts: 0, clicks: 0, holds: scored + 2, missed: [], asks: [], seed: 1 }, extra);
  };
  const list = [];
  [[10, 2], [12, 3], [16, 3], [18, 4], [20, 4], [24, 5]].forEach(([d, f]) => list.push(mk('M0121-G', 'Total the Bills', 'bills-total', d, f, 5)));
  [[12, 3], [18, 4], [24, 4]].forEach(([d, f]) => list.push(mk('M0132-D', 'Pay at Mata Mart', 'bills-pay', d, f, 5)));
  [[18, 30], [24, 41]].forEach(([d, f]) => list.push(mk('M0112-F', 'Fill In the Grid', 'grid-fill', d, f, 56)));
  list.push(mk('E0063-D', 'Where and When?', 'find-sentence', 24, 5, 9, { done: false, answered: 6, mode: 'click' }));
  return list;
}

await page.goto(base + '/index.html?test=1&hover=1#n=Sam');
await page.waitForTimeout(500);
await shot('01-open');
await page.evaluate(list => localStorage.setItem('iw1.sessions', JSON.stringify(list)), fake());
await page.click('#startbtn', { force: true });
await page.waitForTimeout(900);
await shot('02-home');
await page.waitForTimeout(500);
await page.click('#menubtn1', { force: true });
await page.waitForTimeout(500);
await shot('03-menu');
await page.locator('.mhead .nav', { hasText: 'Scores' }).click({ force: true });
await page.waitForTimeout(700);
await shot('04-scores');
await page.evaluate(() => { const m = document.getElementById('scoresmain'); m.scrollTop = m.scrollHeight; });
await page.waitForTimeout(200);
await shot('05-scores-bottom');
/* the menu inside a sheet */
await page.goto(base + '/index.html?test=1&hover=0&sheet=M0121-G&seed=3');
await page.waitForTimeout(400);
await page.click('#startbtn', { force: true });
await page.waitForTimeout(1200);
await page.click('#menubtn', { force: true });
await page.waitForTimeout(500);
await shot('06-menu-in-sheet');
console.log(JSON.stringify({ size: W + 'x' + H, errors }));
await browser.close();
process.exit(errors.length ? 1 : 0);
