/* THE POINTER IN "DO IT TOGETHER", AND THE HOME AND TEACHER BUTTONS, checked in a real browser (Playwright + Chromium).

     node tests/pointer.mjs                 everything
     node tests/pointer.mjs --only home     only the checks whose name has "home" in it

   Alex's cards of 12/04/2026, both "Build it as drawn" (mockups 05 and 06 of the 12/04 evaluation):
   1. THE POINTER. In "Do it together" and in practice a pointer drawn like a mouse arrow (#ghost) glides to each
      thing the count names (each bill, as it is counted), and, when the answers open, to the right next pick: that
      target blinks (class "guide") and the other open targets go pale ("pale") until he picks it. On a response in
      steps (the number pad) it moves on to the next key after each one. It never shows on a scored problem. It cannot
      pick anything (no pointer events), and nothing new is said.
   2. HOME goes straight back to the page of all the sheets; what he answered so far stays in the scores (not
      finished). By hover it needs the Menu's long hold; a click works at once.
   3. TEACHER is today's Menu, renamed, with a gear. It opens the same panel.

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
const only = String(arg('only', ''));
let base = arg('base', ''), srv = null;
if (!base) { srv = await serve(root); base = 'http://127.0.0.1:' + srv.address().port; }
const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };
const sheets = fs.readdirSync(path.join(root, 'content', 'sheets')).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', f), 'utf8')));
const guidedFirst = sheets.filter(s => s.items[0] && s.items[0].guided);

const browser = await chromium.launch();
async function open(query) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(base + '/index.html?' + query + packetParam((/(?:^|&)sheet=([^&]+)/.exec(query) || [])[1] || ''));
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('iw1.sessions')) localStorage.removeItem(k); });
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await page.waitForSelector('#open', { state: 'hidden', timeout: 5000 });   // the opening page fades out first,
  await page.waitForTimeout(500);                                            // and a click right after a pick is ignored (DEAF)
  await page.mouse.move(4, 1000, { steps: 2 });
  return { page, errors, close: () => context.close() };
}
/* where the pointer's tip is, and whether it shows */
const ghost = page => page.evaluate(() => {
  const g = document.getElementById('ghost');
  if (!g) return null;
  const r = g.getBoundingClientRect(), cs = getComputedStyle(g);
  return { on: g.classList.contains('on') && cs.visibility !== 'hidden' && +cs.opacity > 0, x: r.left, y: r.top, events: cs.pointerEvents };
});
const inside = (p, b) => p && b && p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
/* wait until the pointer has come to rest on this element */
const restsOn = (page, sel, ms = 8000) => page.waitForFunction(sel => {
  const g = document.getElementById('ghost'), e = document.querySelector(sel);
  if (!g || !e || !g.classList.contains('on')) return false;
  const p = g.getBoundingClientRect(), b = e.getBoundingClientRect();
  return p.left >= b.left && p.left <= b.right && p.top >= b.top && p.top <= b.bottom && !g.getAnimations().some(a => a.playState === 'running' && /transform|left|top/.test(a.transitionProperty || ''));
}, sel, { timeout: ms });
const guides = page => page.evaluate(() => ({
  guide: [...document.querySelectorAll('#stage .guide')].map(e => e.dataset.t || '?'),
  pale: document.querySelectorAll('#stage .pale').length,
  paleSeen: [...document.querySelectorAll('#stage .pale:not(.lit)')].filter(e => +getComputedStyle(e).opacity > .6).map(e => e.textContent.trim())   /* a bill already put in the hand (.lit) stays bright */,
  liveNotPale: [...document.querySelectorAll('#stage .tgt.live:not(.locked)')].filter(e => !e.classList.contains('pale') && !e.classList.contains('guide')).length
}));

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

check('pointer: Total the Bills "Do it together": it rests on each bill as it is counted (real speed)', async () => {
  const t = await open('sheet=M0121-G&seed=7&marks=1&hover=0');
  const { page } = t;
  try {
    for (let k = 1; k <= 3; k++) {
      await page.waitForSelector('#stage .bills > :nth-child(' + k + ').lit', { timeout: 20000 });
      await restsOn(page, '#stage .bills > :nth-child(' + k + ')', 3000).catch(() => { throw new Error('the pointer did not come to bill ' + k); });
    }
    eq((await ghost(page)).events, 'none', 'pointer events of the pointer');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('pointer: Total the Bills "Do it together": on the keys it shows 1, then 5, then OK; the key blinks, the others are pale', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=0');
  const { page } = t;
  try {
    const it = sheets.find(s => s.id === 'M0121-G').items[0];
    const total = String(it.bills.reduce((a, b) => a + b, 0));
    for (const key of [...total.split(''), 'OK']) {
      const sel = '#stage .bt-key.guide';
      await page.waitForSelector(sel + '[data-armed]', { timeout: 15000 });
      eq((await page.locator(sel).textContent()).trim(), key, 'the key that blinks');
      const g = await guides(page);
      eq([g.guide.length, g.liveNotPale], [1, 0], 'one key blinks and every other open key is pale');
      eq(g.paleSeen, [], 'keys marked pale that still look as strong as the blinking one (opacity over .6)');
      await restsOn(page, sel);
      await page.waitForTimeout(450);
      await page.locator(sel).click({ force: true });
      await page.waitForTimeout(300);
    }
    await page.waitForFunction(() => !document.querySelector('#stage .guide') && !document.getElementById('ghost').classList.contains('on'), null, { timeout: 8000 });
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('pointer: never on a scored problem (Total the Bills, problem 2)', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=0&item=1');
  const { page } = t;
  try {
    await page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 15000 });
    await page.waitForTimeout(600);
    const g = await ghost(page);
    ok(!g || !g.on, 'the pointer shows on a scored problem');
    eq((await guides(page)).guide.length + (await guides(page)).pale, 0, 'blinking or pale targets on a scored problem');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

for (const s of guidedFirst) {
  check('pointer: ' + s.id + ' "Do it together": the pointer rests on the one right pick, which blinks', async () => {
    const t = await open('sheet=' + s.id + '&seed=7&test=1&hover=0');
    const { page } = t;
    try {
      await page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 30000 });
      await page.waitForSelector('#stage .guide', { timeout: 5000 }).catch(() => { throw new Error('nothing blinks'); });
      const g = await guides(page);
      eq(g.guide, ['ok'], 'what blinks (its mark)');
      eq(g.liveNotPale, 0, 'open targets that are neither blinking nor pale');
      eq(g.paleSeen, [], 'targets marked pale that still look as strong as the blinking one (opacity over .6)');
      await restsOn(page, '#stage .guide');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

check('pointer: in practice it shows the way too (Total the Bills, every first pick wrong)', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=0&item=1');
  const { page } = t;
  try {
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      if (await page.locator('#together:not([hidden])', { hasText: 'Practice' }).count()) break;
      const tried = await page.evaluate(() => +(document.getElementById('stage').dataset.tries || 0));
      const bad = page.locator('#play [data-t="x"][data-armed]'), good = page.locator('#play [data-t="ok"][data-armed]');
      const target = tried === 0 && await bad.count() ? bad.first() : await good.count() ? good.first() : null;
      if (target) { await target.click({ force: true }).catch(() => {}); await page.waitForTimeout(480); } else await page.waitForTimeout(30);
    }
    await page.waitForSelector('#stage .guide[data-armed]', { timeout: 20000 }).catch(() => { throw new Error('nothing blinks in practice'); });
    await restsOn(page, '#stage .guide');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('pointer: a resting real pointer still picks by hover, and the robot plays every sheet with it (hover, right)', async () => {
  for (const s of guidedFirst.slice(0, 3)) {
    const t = await open('sheet=' + s.id + '&seed=7&test=1&hover=1&dwell=350');
    const { page } = t;
    try {
      await page.waitForSelector('#stage .guide[data-armed]', { timeout: 30000 });
      const b = await page.locator('#stage .guide').boundingBox();
      await page.mouse.move(b.x + b.width / 2 - 20, b.y + b.height / 2 - 8); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
      await page.waitForFunction(() => { const g = document.querySelector('#stage .guide'); return !g || !g.hasAttribute('data-armed') || +(document.getElementById('stage').dataset.steps || 0) > 0; }, null, { timeout: 8000 })
        .catch(() => { throw new Error(s.id + ': a hold on the blinking target did not pick it'); });
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  }
});

check('home: a Home button and a Teacher button (with a gear) in the top bar of a sheet; Menu is gone', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=0&item=1');
  const { page } = t;
  try {
    await page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 15000 });
    eq((await page.locator('#play .top #homebtn').textContent()).trim(), 'Home', 'the Home button');
    eq((await page.locator('#play .top #menubtn').textContent()).trim(), 'Teacher', 'the Teacher button');
    eq(await page.locator('#play .top #menubtn svg').count(), 1, 'the gear');
    eq((await page.locator('#home .top #menubtn1').textContent()).trim(), 'Teacher', 'the Teacher button on the home page');
    await page.locator('#menubtn').click();
    await page.waitForSelector('#menu:not([hidden])', { timeout: 3000 });
    eq((await page.locator('#menu .mhead h2').textContent()).trim(), 'Teacher', 'the panel title');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('home: a click on Home goes straight to the page of sheets; the answers so far stay, not finished', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=0&item=1');
  const { page } = t;
  try {
    await page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 15000 });
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]').length > 0);
    for (let n = 0; n < 8 && !(await stored()); n++) {                 // the keys of the answer, then OK: one problem answered
      const k = page.locator('#play [data-t="ok"][data-armed]').first();
      if (await k.count()) await k.click({ force: true });
      await page.waitForTimeout(600);
    }
    ok(await stored(), 'no record after answering the problem');
    await page.waitForTimeout(500);
    await page.locator('#homebtn').click();
    await page.waitForSelector('#home:not([hidden])', { timeout: 3000 });
    eq(await page.locator('#play').evaluate(n => n.hidden), true, 'the sheet is hidden');
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('iw1.sessions'))[0]);
    eq([s.answered, s.done], [1, false], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('home: by hover a resting pointer needs the long hold (not the answer hold) to go home', async () => {
  const t = await open('sheet=M0121-G&seed=7&test=1&hover=1&dwell=1000&item=1');
  const { page } = t;
  try {
    await page.waitForSelector('#play .touchme[data-armed], #play [data-t="ok"][data-armed]', { timeout: 15000 });
    const b = await page.locator('#homebtn').boundingBox();
    await page.mouse.move(b.x + b.width / 2 - 10, b.y + b.height / 2); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 3 });
    await page.waitForTimeout(1600);
    eq(await page.locator('#home').evaluate(n => n.hidden), true, 'home after 1.6 s (the answer hold is 1 s)');
    await page.waitForSelector('#home:not([hidden])', { timeout: 4000 });
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* Morning Routine (design of 12/08/2026): "Do it together" opens EVERY page. The class list here is made up. */
check('pointer: Morning Routine, his own row of the class sheet: Present blinks, Absent is pale, the pointer rests on the Present picture', async () => {
  const t = await open('sheet=R0001-A&day=Mon&seed=7&test=1&hover=0#n=Testname&c=Ana:g,Ben,Kai,Lee,Max,Sam,Zoe:g');
  const { page } = t;
  try {
    const sel = '#stage .mr-q.on .mr-mbtn.guide';
    await page.waitForSelector(sel + '[data-armed]', { timeout: 15000 });
    eq(await page.locator(sel).getAttribute('data-k'), 'mark:present', 'the answer that blinks');
    const g = await guides(page);
    eq([g.guide.length, g.pale, g.liveNotPale], [1, 1, 0], 'Present blinks and Absent is pale');
    await restsOn(page, sel + ' .mr-mpic');
    ok(!(await page.locator('#together').isHidden()), 'the "Do it together" pill shows');
    eq((await page.locator('#coachtext').textContent()).trim(), 'You are here. Pick Present.', 'the way, written at the bottom');
    await page.waitForTimeout(700);
    await page.locator(sel).click({ force: true });
    /* the classmates' card is not modelled: no pointer, nothing blinks, nothing is pale */
    await page.waitForFunction(() => /^Is Ana here today\?$/.test((document.querySelector('.mr-q.on .mr-ask') || {}).textContent || '') && document.querySelector('#stage .mr-q.on .mr-mbtn[data-armed]'), null, { timeout: 15000 });
    const g2 = await guides(page), gh = await ghost(page);
    eq([g2.guide.length, g2.pale, !!(gh && gh.on)], [0, 0, false], 'on a classmate\'s card: nothing blinks, nothing is pale, no pointer');
    ok(await page.locator('#together').isHidden(), 'the "Do it together" pill is gone on a classmate\'s card');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('pointer: Morning Routine: the first card of every page is shown by the pointer, and no other card is', async () => {
  const sheet = sheets.find(s => s.id === 'R0001-B');
  const { default: TYPE } = await import('../js/types/morning.js');
  const run = TYPE.prepare(sheet, { day: 'Tue', roster: [] });            // no class list: the sheet opens on the calendar
  for (let k = 0; k < run.items.length; k++) {
    const first = k === 0 || run.items[k - 1].part !== run.items[k].part, second = k > 0 && !first && (k === 1 || run.items[k - 2].part !== run.items[k - 1].part);
    if (!first && !second) continue;
    const t = await open('sheet=R0001-B&day=Tue&seed=7&test=1&hover=0&item=' + k + '#n=Testname');
    const { page } = t;
    try {
      await page.waitForSelector('#stage [data-t="ok"][data-armed]', { timeout: 15000 });
      await page.waitForTimeout(500);
      const g = await guides(page), gh = await ghost(page), pill = !(await page.locator('#together').isHidden());
      const where = 'page ' + (run.items[k].part + 1) + ' (' + run.parts[run.items[k].part].name + '), card ' + (first ? 1 : 2);
      if (first) { eq([g.guide.length, pill], [1, true], where + ': one answer blinks and the pill shows'); eq(g.guide, ['ok'], where + ': the answer that blinks is the right one'); await restsOn(page, '#stage .guide'); }
      else eq([g.guide.length, g.pale, pill, !!(gh && gh.on)], [0, 0, false, false], where + ': nothing blinks, no pill, no pointer');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  }
});

check('home: every sheet tile on a group page of sheets shows its own picture from the art library (Alex 12/04; groups 12/11)', async () => {
  const want = { 'Fill In the Grid': 'pictures/crayons', 'Total the Bills': 'home/bill5', 'Pay at Mata Mart': 'pictures/cart',
    "What's Going On Now?": 'home/clockface', "What's Next?": 'home/walk', 'When Does It End?': 'home/stop',
    'Shopping Story Problems': 'pictures/calculator', 'Where and When?': 'pictures/book',
    'Javan From Kenya: Words': 'pictures/hpp3-word-grasslands', 'Javan From Kenya: Sentences': 'pictures/hpp3-row-p1-dit-grasslands' };
  /* the goal pages of 12/14 are their own packet (2026-12-14-a): its page of sheets is checked the same way */
  const want2 = { 'Shopping Story Problems': 'pictures/calculator', 'Times With the Calculator': 'pictures/calculator',
    'Divide With the Calculator': 'pictures/calculator', 'What Do You Say at Mata Mart?': 'pictures/store' };
  /* every sheet of 2026-12-14-a is a goal sheet (M, E): that packet's home has the Working on Goals group only */
  for (const [query, wantHere, groups] of [['test=1&hover=0', want, ['goals', 'unique']], ['test=1&hover=0&packet=2026-12-14-a', want2, ['goals']]]) {
  const want = wantHere;
  const t = await open(query);
  const { page } = t;
  try {
    /* 12/11: the sheets sit inside the groups; the Morning Routine group opens its one sheet, so only the
       Working on Goals and Unique Learning pages have sheet tiles */
    const got = [];
    for (const g of groups) {
      await page.waitForSelector('#home:not([hidden]) #tiles .gbtn.g-' + g, { timeout: 15000 });
      await page.waitForTimeout(600); await page.click('#tiles .gbtn.g-' + g);
      await page.waitForSelector('#home:not([hidden]) #tiles .tile', { timeout: 15000 });
      await page.waitForFunction(() => [...document.querySelectorAll('#tiles .tile .ticon img')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 15000 });
      got.push(...await page.$$eval('#tiles .tile', ts => ts.map(t => {
        const i = t.querySelector('.ticon img'), r = i && i.getBoundingClientRect();
        return [t.querySelector('.ttitle').textContent, i ? (i.dataset.full || '').replace(/^assets\//, '').replace(/\.png$/, '') : null, r ? Math.round(r.height) : 0,
          i ? i.getAttribute('src') : '', i ? getComputedStyle(i).filter : '', r && (r.bottom <= t.getBoundingClientRect().bottom + 1)];
      })));
      await page.waitForTimeout(600); await page.click('#groupback');
    }
    eq(Object.fromEntries(got.map(g => [g[0], g[1]])), want, 'the picture of each tile');
    /* 12/07 (Alex: the pictures looked cut out, a gray line under each, and did not fit): each tile shows the
       library's trimmed tile copy of its picture, with no shadow, inside the tile */
    for (const g of got) {
      ok(g[3] === 'assets/tiles/' + g[1].split('/').pop() + '.png', g[0] + ': shows the tile copy, not ' + g[3]);
      ok(g[4] === 'none', g[0] + ': the picture has a filter (a shadow draws a line under it): ' + g[4]);
      ok(g[5], g[0] + ': the picture runs past the tile');
    }
    for (const g of got) ok(g[2] >= 80, g[0] + ': the picture is only ' + g[2] + ' px high');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
  }
});

let failed = 0;
for (const c of checks) {
  try { await c.fn(); console.log('ok   ' + c.name); }
  catch (e) { failed++; console.log('FAIL ' + c.name + '\n       ' + String(e.message || e).split('\n').join('\n       ')); }
}
console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of the pointer, Home and Teacher');
await browser.close();
if (srv) srv.close();
process.exit(failed ? 1 : 0);
