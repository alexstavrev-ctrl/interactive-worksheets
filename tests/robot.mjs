/* A test robot that plays a sheet the way a student could, in a real browser (Playwright + Chromium).

     node tests/robot.mjs --sheet M0121-G --how click --plan right
     node tests/robot.mjs --sheet M0121-G --how hover --plan wrong1 --dwell 350 --shots out/

   --how    click | hover          (hover: the pointer is moved onto a target and held there, no click)
   --plan   right    every answer right on the first try
            wrong1   every first pick wrong, then right
            wrong2   wrong until the answer is shown, then the shown answer
            help     the Help button first, then right
            mash     random picks as fast as the page allows (a student who is guessing)
            mixN     the first N scored responses wrong1, the rest right
   --size   1366x1024 (iPad Pro 12.9 landscape) by default
   --real   normal speed with the real voice clips and every wait (slow: a sheet takes minutes); the page is opened
            with ?marks=1 instead of ?test=1, so the robot can still tell the answers apart
   --shots  folder for pictures of every new problem and of the end page
   --said   file to write every line the page said into (test mode), as a JSON list
   --spoken file to write the lines the voice would have said ALOUD into (test mode), in order, each with its role
            ("problem: How much?", "count: 5", "picked: How much?"), as a JSON list
   --says   count | problem | none: what the voice says by itself (the Menu's "Voice by itself"), for this run

   In test mode (and with ?marks=1) the page marks each target with data-t="ok" or "x" (runner.js), which is how
   the robot knows the answers. On a response in steps (Pay at Mata Mart: touch each bill, then pick Pay) the marks
   change with every touch: "ok" is the right next move. The page also counts the steps and the tries of the
   open response on #stage (data-steps, data-tries). It prints the saved score record as JSON, and exits with
   code 1 on any page error. */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const base = arg('base', 'http://127.0.0.1:8765');
const sheet = arg('sheet', 'M0121-G'), how = arg('how', 'click'), plan = arg('plan', 'right');
const [W, H] = String(arg('size', '1366x1024')).split('x').map(Number);
const real = !!arg('real', false), dwell = +arg('dwell', 350), shots = arg('shots', ''), seed = arg('seed', '7');
const maxSecs = +arg('max', real ? 900 : 240), from = arg('item', '');
const quiet = !!arg('quiet', false);
const shotAll = !!arg('shotall', false);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('requestfailed', r => { if (!/voice\/clips\.json|assets\/pictures\//.test(r.url())) errors.push('failed: ' + r.url()); });
page.on('response', r => { if (r.status() >= 400 && !/voice\/clips\.json|assets\/pictures\//.test(r.url())) errors.push(r.status() + ': ' + r.url()); });

const says = arg('says', '');
/* a sheet that is not in the app's first packet is opened with the packet it is in (the app loads one packet) */
const packet = (() => {
  const dir = new URL('../content/packets/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const p = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
    if ((p.sheets || []).includes(sheet)) return p.id === '2026-11-30-a' ? '' : p.id;
  }
  return '';
})();
const url = base + '/index.html?sheet=' + sheet + (packet ? '&packet=' + packet : '') + '&seed=' + seed + (real ? '&marks=1' : '&test=1') + '&hover=' + (how === 'hover' ? 1 : 0) + '&dwell=' + dwell + (from ? '&item=' + from : '') + (says ? '&says=' + says : '') + (arg('day', '') ? '&day=' + arg('day', '') : '') +
  (arg('class', '') ? '#n=Testname&c=' + arg('class', '') : '');      // --class Ana:g,Ben,...: a made-up class list, for the Morning Routine's attendance page
await page.goto(url);
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('iw1.sessions')) localStorage.removeItem(k); });
if (shots) fs.mkdirSync(shots, { recursive: true });
let shotN = 0;
const shot = async name => { if (shots && shotN < 80) await page.screenshot({ path: path.join(shots, String(++shotN).padStart(2, '0') + '-' + name + '.png') }); };

async function act(loc) {
  const box = await loc.boundingBox().catch(() => null);
  if (!box) return false;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (how === 'hover') {
    const h = await loc.elementHandle({ timeout: 1500 }).catch(() => null);
    if (!h) return false;
    /* the hold has picked it when it is no longer armed, or, for a step of a response in steps (a bill that is
       touched stays armed, so that it can be put back), when the page has counted one more step */
    const s0 = await page.evaluate(() => document.getElementById('stage').dataset.steps || '').catch(() => '');
    await page.mouse.move(x - 24, y - 10); await page.mouse.move(x - 8, y - 3, { steps: 3 }); await page.mouse.move(x, y, { steps: 3 });
    await page.waitForFunction(([el, s0]) => !el.isConnected || !el.hasAttribute('data-armed') || (document.getElementById('stage').dataset.steps || '') !== s0, [h, s0], { timeout: 8000 }).catch(() => {});
    /* move off to the nearest resting place that no pickable thing is near (the page may already have opened the
       next answers: a pointer left within reach of one of them would pick it while the robot waits) */
    const rest = await page.evaluate(([x, y]) => {
      const boxes = [...document.querySelectorAll('[data-armed], .tgt, .touchme')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
      const free = (px, py) => px > 6 && py > 6 && px < innerWidth - 6 && py < innerHeight - 6 &&
        !boxes.some(r => px > r.left - 36 && px < r.right + 36 && py > r.top - 36 && py < r.bottom + 36);
      for (let d = 50; d < innerWidth + innerHeight; d += 25)
        for (let a = 0; a < 16; a++) { const px = x + d * Math.cos(a * Math.PI / 8), py = y + d * Math.sin(a * Math.PI / 8); if (free(px, py)) return [px, py]; }
      return [8, innerHeight - 8];
    }, [x, y]).catch(() => [x + 30, box.y + box.height + 40]);
    await page.mouse.move(rest[0], rest[1], { steps: 2 });
  } else {
    try { await loc.click({ timeout: 1500, force: true }); } catch (e) { return false; }
  }
  return true;
}

await shot('open');
await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 }).catch(() => {});   // Start is armed once the packet has loaded
for (let k = 0; k < 6; k++) {                                     // a hold can land before the button is ready: try again
  await act(page.locator('#startbtn'));
  await page.waitForTimeout(350);
  if (await page.locator('#open').evaluate(n => n.hidden || n.classList.contains('leave')).catch(() => true)) break;
  await page.mouse.move(5, 5);
}
const t0 = Date.now();
let wrongDone = 0, helpedThis = false, lastKey = '', picks = 0, idle = 0;
const mixN = /^mix(\d+)$/.test(plan) ? +plan.slice(3) : -1;

while (Date.now() - t0 < maxSecs * 1000) {
  if (await page.locator('#result:not([hidden])').count()) break;
  const key = await page.evaluate(() => {
    const s = document.getElementById('stage');
    return (document.querySelector('.stamp.now') ? [...document.querySelectorAll('#stamps .stamp')].findIndex(x => x.classList.contains('now')) : 'p') + '|' + (s ? s.children.length : 0) + '|' + document.getElementById('together').hidden;
  }).catch(() => '');
  const touch = page.locator('#play .touchme[data-armed]').first();
  const ok = page.locator('#play [data-t="ok"][data-armed]').first();
  const bad = page.locator('#play [data-t="x"][data-armed]');
  const help = page.locator('#helpbtn[data-armed]:not([hidden])');
  const nTouch = await touch.count(), nOk = await ok.count(), nBad = await bad.count();
  if (!nTouch && !nOk && !nBad) { idle++; await page.waitForTimeout(real ? 150 : 25); continue; }
  idle = 0;
  if (key !== lastKey) { lastKey = key; helpedThis = false; await shot('p' + key.split('|')[0]); }
  if (nTouch) { await act(touch); await page.waitForTimeout(real ? 60 : 30); continue; }
  /* how many wrong answers this response has had: the marks on the wrong answers, or the page's own count (an
     answer that stays after a wrong pick, like Pay, loses its mark when the answers open again) */
  const tried = await page.evaluate(() => Math.max(document.querySelectorAll('#play [data-t].soft, #play [data-t].no').length, +(document.getElementById('stage').dataset.tries || 0)));
  let target = ok;
  if (plan === 'wrong1' || (mixN >= 0 && wrongDone < mixN)) { if (tried === 0 && nBad) { target = bad.first(); wrongDone++; } }
  else if (plan === 'wrong2') { if (nBad && tried < 2) target = bad.nth(0); }   // two misses show the answer; a mark in Do it together never shows one, so two misses there too, then the right pick
  else if (plan === 'help') { if (!helpedThis && await help.count()) target = help; }   // Help once per response (on a class sheet mark, Help can be picked again and again)
  else if (plan === 'mash') { const all = page.locator('#play [data-t][data-armed]'); const n = await all.count(); target = all.nth(Math.floor(Math.random() * n)); }
  if (!(await target.count())) { await page.waitForTimeout(20); continue; }
  await act(target); picks++;
  helpedThis = target === help;
  if (shotAll) { await page.waitForTimeout(260); await shot('pick' + picks); }
  await page.waitForTimeout(real ? 120 : 480);                    // the page ignores clicks for a moment after a pick
}

const finished = await page.locator('#result:not([hidden])').count() > 0;
if (finished) { await page.waitForTimeout(real ? 2500 : 700); await shot('result'); }
else await shot('stuck');
const sessions = await page.evaluate(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]'));
const s = sessions[sessions.length - 1] || {};
const said = await page.evaluate(() => [...(window.__said || [])]).catch(() => []);
if (arg('said', '')) fs.writeFileSync(arg('said', ''), JSON.stringify(said));
const spoken = await page.evaluate(() => (window.__spoken || []).slice()).catch(() => []);
if (arg('spoken', '')) fs.writeFileSync(arg('spoken', ''), JSON.stringify(spoken));
/* what the voice said by itself, by role. In a robot run nothing is picked to hear, so every line must be the
   problem or a count: anything else ("stray") breaks the voice rule (runner.js, THE VOICE). The one exception is
   'asked': explicit reading supports in find-sentence and bills-total use this role. */
const roles = {}, stray = [];
for (const line of spoken) {
  const role = line.slice(0, Math.max(0, line.indexOf(': ')));
  roles[role] = (roles[role] || 0) + 1;
  if (role !== 'problem' && role !== 'count' && role !== 'asked') stray.push(line);
}
const out = { sheet, how, plan, size: W + 'x' + H, finished, picks, ms: Date.now() - t0,
  score: s.first + '/' + s.scored, pct: s.pct, helped: s.helped, fixed: s.fixed, shown: s.shown, skipped: s.skipped, fast: s.fast, slowDowns: s.slowDowns,
  practiced: s.practiced || 0, done: s.done, clicks: s.clicks, holds: s.holds, tts: s.tts || 0, spoken: spoken.length, roles, stray: stray.slice(0, 5), errors };
console.log(quiet ? JSON.stringify(out) : JSON.stringify(out, null, 1));
if (arg('dump', false)) console.log(JSON.stringify(s, null, 1));
await browser.close();
process.exit(errors.length || !finished ? 1 : 0);
