/* "DO IT TOGETHER" STARTS AT ONCE, checked in a real browser (Playwright + Chromium).

     node tests/together.mjs

   Alex's message of 12/04/2026 (18:28 UTC): when the first problem is a worked example, the narrator says right after
   the directions "let's do it together first" (or "count with me"), and the example starts at once: no long pause
   where the student tries to pick and nothing works (seen on Total the Bills). What must be true, on every sheet
   whose first problem is "Do it together":

   1. THE CUE is said by the voice, once, right after the directions: "Let's do it together first." (it is part of
      the problem, so "Voice by itself: none" leaves it written only, like the directions).
   2. NO LONG PAUSE: with the voice off for it, the cue waits only as long as saying it would take, not a reader's
      time, before the example goes on (measured at real speed).
   3. THE CUE is not said again: not on a later problem, not in practice.

   It starts its own web server on a free port unless --base is given. Exit code 1 when a check fails. */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { packetParam } from './packet.mjs';      // a sheet of another packet is opened with its packet

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
let base = arg('base', ''), srv = null;
if (!base) { srv = await serve(root); base = 'http://127.0.0.1:' + srv.address().port; }
const CUE = "Let's do it together first.";
const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };
const sheets = fs.readdirSync(path.join(root, 'content', 'sheets')).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', f), 'utf8'))).filter(s => s.items[0] && s.items[0].guided);

const WATCH = () => {
  window.__lines = [];
  let last = '';
  new MutationObserver(() => {
    const c = document.getElementById('coachtext'), text = c ? c.textContent : '';
    if (text !== last) { last = text; window.__lines.push([text, performance.now()]); }
  }).observe(document, { subtree: true, childList: true, characterData: true });
};

const browser = await chromium.launch();
async function open(id, query) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.addInitScript(WATCH);
  await page.goto(base + '/index.html?sheet=' + id + packetParam(id) + '&seed=7&' + query);
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await page.mouse.move(4, 300, { steps: 2 });
  return { page, errors, close: () => context.close() };
}

const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check('data: there are sheets that start with "Do it together"', async () => { ok(sheets.length >= 5, 'only ' + sheets.length); });

for (const s of sheets) {
  check('cue: ' + s.id + ' says the directions, then "' + CUE + '", then nothing more of its own before the example', async () => {
    const t = await open(s.id, 'test=1&hover=0');
    const { page } = t;
    try {
      /* until the example's answer opens for him to pick */
      await page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 30000 });
      const said = await page.evaluate(() => (window.__spoken || []).filter(l => /^problem: /.test(l)));
      eq(said.slice(0, 2), ['problem: ' + s.directions, 'problem: ' + CUE], 'the first two lines the voice said');
      ok(!said.slice(2).includes('problem: ' + CUE), 'the cue was said twice');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* Morning Routine (design of 12/08/2026): EVERY page opens with a "Do it together", so the cue is said on the first
   card of each page, once, and on no other card. (No class list on this device: the sheet opens on the calendar.) */
{
  const { default: TYPE } = await import('../js/types/morning.js');
  const all = fs.readdirSync(path.join(root, 'content', 'sheets')).filter(f => /^R0001-/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', f), 'utf8')));
  for (const raw of all) {
    const day = Object.keys(raw.morning.schedules)[0], run = TYPE.prepare(raw, { day, roster: [] });
    check('cue: ' + raw.id + ' on ' + day + ': "' + CUE + '" is said on the first card of each of its ' + run.parts.length + ' pages, and on no second card', async () => {
      for (let k = 0; k < run.items.length; k++) {
        const first = k === 0 || run.items[k - 1].part !== run.items[k].part, second = !first && (k === 1 || run.items[k - 2].part !== run.items[k - 1].part);
        if (!first && !second) continue;
        const t = await open(raw.id, 'test=1&hover=0&day=' + day + '&item=' + k);
        try {
          await t.page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 30000 });
          const said = await t.page.evaluate(() => (window.__spoken || []).filter(l => /^problem: /.test(l)));
          eq(said.filter(l => l === 'problem: ' + CUE).length, first ? 1 : 0, 'page ' + (run.items[k].part + 1) + ' (' + run.parts[run.items[k].part].name + '), card ' + (first ? 1 : 2) + ': times the cue was said');
          if (first) ok(said.indexOf('problem: ' + CUE) < said.indexOf('problem: ' + run.items[k].ask), 'the cue comes before the question');
          eq(t.errors, [], 'page errors');
        } finally { await t.close(); }
      }
    });
  }
}

check('pause: with "Voice by itself: none" the cue waits only as long as saying it takes (M0121-G, real speed)', async () => {
  const t = await open('M0121-G', 'marks=1&hover=0&says=none');
  const { page } = t;
  try {
    await page.waitForFunction(c => (window.__lines || []).some(([x]) => x === c) && window.__lines[window.__lines.length - 1][0] !== c, CUE, { timeout: 30000 });
    const lines = await page.evaluate(() => window.__lines.slice());
    const k = lines.findIndex(([x]) => x === CUE);
    const ms = lines[k + 1][1] - lines[k][1];
    ok(ms <= 1700, 'the cue stayed ' + Math.round(ms) + ' ms before the example went on (a reader\'s time is ' + (600 + CUE.length * 100) + ' ms)');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

let failed = 0;
for (const c of checks) {
  try { await c.fn(); console.log('ok   ' + c.name); }
  catch (e) { failed++; console.log('FAIL ' + c.name + '\n       ' + String(e.message || e).split('\n').join('\n       ')); }
}
console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of the "Do it together" start');
await browser.close();
if (srv) srv.close();
process.exit(failed ? 1 : 0);
