/* WHAT'S GOING ON NOW? (sheet type schedule-now), checked in a real browser (Playwright + Chromium).

     node tests/schedule.mjs                  everything
     node tests/schedule.mjs --only fits      only the checks whose name has "fits" in it
     node tests/schedule.mjs --base http://127.0.0.1:8765

   The sheet: he reads the time now and picks, from four activity cards, the one that is going on (the one that
   started last before now). The test works that activity out from the times itself, and checks that the app takes
   that card as the right one. What must be true:

   1. NOTHING SHOWS THE ANSWER BEFORE HIS FIRST PICK. From the moment the page opens until the cards are open on a
      scored problem (by click, and by hover after the look step), the timeline never gets a "Started" flag, a hop
      or a lit start time, no card ever looks different from the others, and no line at the bottom names the
      activity or its start time.
   2. THE WAY THAT IS SHOWN ("Do it together", and after a miss) starts where the activity started: the "Started"
      flag stands at the start time before the first hop (at normal speed it is up for a beat, at least 400 ms,
      before the first hop), the hops run from it to "Now", each from one time on the line to the next, and the
      line that stays while he picks again is the start time ("It started at 8:00."), never the name.
   3. IT FITS THE SCREEN at the iPad sizes, a TV and upright: the cards open, after a miss, after a second miss, on
      the problem with the longest name and on a problem whose way is one hop ("Started" right next to "Now"). A
      flag is measured by its word bubble.

   It starts its own web server on a free port unless --base is given. Exit code 1 when a check fails. */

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
const ID = 'M0147-A';
const DWELL = 350;                       // the hold time of the hover runs (ms)
const sheet = JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', ID + '.json'), 'utf8'));
const mins = t => { const [h, m] = t.split(':').map(Number); return (h < 7 ? h + 12 : h) * 60 + m; };   // a school day: 1:00 is after 12:30
/* the activity going on, worked out from the times (not taken from the answer in the data) */
const going = it => it.choices.filter(c => mins(c.time) < mins(it.now)).sort((x, y) => mins(x.time) - mins(y.time)).pop();
/* the hops of the way, worked out from the times: from the start time to each later time on the line, up to now */
const hopsWanted = it => {
  const a = going(it).time, stops = it.timeline.filter(t => mins(t) > mins(a) && mins(t) <= mins(it.now));
  return stops.map((t, k) => (k ? stops[k - 1] : a) + ' to ' + t);
};

const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };

/* (runs in the page, from its first moment) keeps every line that comes up at the bottom; the order and the time
   in which the way's marks come onto the timeline ("flag" for the "Started" flag, "hop" for a hop, also when one
   comes inside a bigger piece); and every moment at which a time on the line was lit, a card looked different from
   the others or a card had a ring (what could show the answer, even for an instant) */
const WATCH = () => {
  window.__lines = []; window.__marks = []; window.__times = []; window.__seen = [];
  let last = '';
  const counted = new WeakSet();     // a mark inside a piece that came in the same moment is reported with the piece and again by itself: count it once
  const looks = st => [...new Set([...st.querySelectorAll('.choice')].map(c =>
    [...c.classList].filter(k => !['choice', 'sn-card'].includes(k) && !/^(open|armed|hov|dwell)/.test(k)).sort().join(' ')))];
  new MutationObserver(list => {
    const now = performance.now(), c = document.getElementById('coachtext'), text = c ? c.textContent : '';
    if (text !== last) { last = text; if (text) window.__lines.push(text); }
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      for (const e of [n, ...n.querySelectorAll('.tl-flag-b, .tl-arc')]) {
        if (counted.has(e)) continue;
        counted.add(e);
        if (e.classList.contains('tl-flag-b')) { window.__marks.push('flag ' + e.textContent.trim()); window.__times.push(now); }
        if (e.classList.contains('tl-arc')) { window.__marks.push('hop'); window.__times.push(now); }
      }
    }
    const st = document.getElementById('stage');
    if (!st) return;
    const lit = [...st.querySelectorAll('.tl-tick.tl-lit, .tl-tick.tl-good')].map(t => t.textContent.trim()), l = looks(st);
    const rings = st.querySelectorAll('.sn-up, .sn-past').length;
    if (lit.length || l.length > 1 || rings) window.__seen.push({ ms: Math.round(now), lit, looks: l, rings });
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
};
const read = (page, k) => page.evaluate(k => (window[k] || []).slice(), k);
const lines = page => read(page, '__lines');
const marks = page => read(page, '__marks');

const browser = await chromium.launch();
/* open the sheet and press Start. speed: 'test=1' (the waits are short) or 'marks=1' (normal speed) */
async function open(query, size, speed = 'test=1') {
  const context = await browser.newContext({ viewport: size || { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(WATCH);
  await page.goto(base + '/index.html?sheet=' + ID + '&seed=7&' + speed + '&' + query + '#n=Testname');
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await rest(page);
  return { page, errors, close: () => context.close() };
}
const rest = page => page.mouse.move(6, 6);
const answers = page => page.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 30000 });
const card = (page, name) => page.locator('#stage .choice', { hasText: name }).first();
/* the cards are open again after the way was shown (a miss): the picked card is out, the others can be picked */
const openAgain = page => page.waitForFunction(() => document.querySelector('#stage .tl-flag-b') && document.querySelector('#play [data-t="ok"][data-armed]'), null, { timeout: 30000 });
/* the look step by hover: hold on the clock of the time now until the page takes the touch */
async function lookStep(page) {
  await page.waitForSelector('#stage .touchme[data-armed]', { timeout: 15000 });
  eq(await page.locator('#stage .touchme').count(), 1, 'things to touch in the look step');
  ok(await page.locator('#stage .sn-head .touchme').count() === 1, 'the look step is not the clock of the time now');
  const b = await page.locator('#stage .touchme').first().boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 3 });
  await page.waitForSelector('#stage .sn-head .touched', { timeout: 5000 });
  await rest(page);
}

/* what the page shows of the answer now: the way's marks on the timeline, lit start times, cards that look different */
const shown = page => page.evaluate(() => {
  const st = document.getElementById('stage');
  const cards = [...st.querySelectorAll('.choice')];
  const look = cards.map(c => [...c.classList].filter(k => !['choice', 'sn-card'].includes(k) && !/^(open|armed|hov|dwell)/.test(k)).sort().join(' '));
  return {
    flags: [...st.querySelectorAll('.tl-flag-b')].map(f => f.textContent.trim()),
    hops: st.querySelectorAll('.tl-arc').length,
    lit: [...st.querySelectorAll('.tl-tick.tl-lit, .tl-tick.tl-good')].map(t => t.textContent.trim()),
    looks: [...new Set(look)],
    rings: [...st.querySelectorAll('.sn-up, .sn-past')].length,
    line: (document.getElementById('coachtext') || {}).textContent || ''
  };
});
/* the hops on the timeline, each as "from to to": the times on the line under its two ends */
const hopEnds = page => page.evaluate(() => {
  const st = document.getElementById('stage');
  const ticks = [...st.querySelectorAll('.tl-tick')].map(t => ({ at: t.dataset.at, x: t.getBoundingClientRect().left }));
  const under = x => { const t = ticks.reduce((m, t) => Math.abs(t.x - x) < Math.abs(m.x - x) ? t : m); return Math.abs(t.x - x) < 3 ? t.at : '(no time at ' + Math.round(x) + ' px)'; };
  return [...st.querySelectorAll('.tl-arc')].map(a => { const r = a.getBoundingClientRect(); return under(r.left) + ' to ' + under(r.right); });
});

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

/* 1. NOTHING SHOWS THE ANSWER BEFORE HIS FIRST PICK */
const scored = sheet.items.map((it, k) => [it, k]).filter(([it]) => !it.guided);
for (const how of ['click', 'hover']) {
  check('first try, ' + how + ': from the moment the page opens until his first pick nothing shows the answer (no flag, no hop, no lit start time, no card set apart, no name or start time at the bottom); the app takes the activity going on as the right card', async () => {
    for (const [it, k] of scored) {
      const a = going(it);
      eq(it.answer, a.name, 'problem ' + it.id + ': the answer in the data is not the activity going on at ' + it.now);
      const t = await open((how === 'click' ? 'hover=0' : 'hover=1&dwell=' + DWELL) + '&item=' + k);
      try {
        if (how === 'hover') await lookStep(t.page);
        await answers(t.page);
        await t.page.waitForTimeout(400);
        eq(await t.page.locator('#stage .choice[data-t="ok"]').evaluateAll(n => n.map(e => e.getAttribute('aria-label'))), [a.name + ' at ' + a.time], 'problem ' + it.id + ': the card the app takes as right');
        eq(await marks(t.page), [], 'problem ' + it.id + ': marks of the way that came onto the timeline before his pick');
        eq(await read(t.page, '__seen'), [], 'problem ' + it.id + ': moments before his pick when a time was lit, a card looked different from the others or had a ring');
        const s = await shown(t.page);
        eq([s.flags, s.hops, s.lit, s.rings], [[], 0, [], 0], 'problem ' + it.id + ': the way on the timeline (flags, hops, lit times, rings)');
        ok(s.looks.length <= 1, 'problem ' + it.id + ': a card looks different from the others: ' + JSON.stringify(s.looks));
        for (const l of [s.line, ...await lines(t.page)]) ok(!l.includes(a.name) && !l.includes(a.time) && !l.includes('started at'), 'problem ' + it.id + ': a line before his pick gave the answer away: "' + l + '"');
        eq(t.errors, [], 'page errors');
      } finally { await t.close(); }
    }
  });
}

/* 1b. THE CARDS ARE IN TIME ORDER, like a real schedule (Alex's card 12/04: "Yes, time order"): on every problem
   the cards go from the earliest start time to the latest, left to right, every session */
check('time order: on every problem the cards go from the earliest start time to the latest, left to right', async () => {
  for (const [it, k] of sheet.items.map((it, k) => [it, k])) {
    const want = it.choices.slice().sort((x, y) => mins(x.time) - mins(y.time)).map(c => c.name + ' at ' + c.time);
    const t = await open('hover=0&item=' + k);
    try {
      await answers(t.page);
      const got = await t.page.locator('#stage .choice').evaluateAll(n => n
        .map(e => ({ l: e.getAttribute('aria-label'), x: e.getBoundingClientRect().left }))
        .sort((a, b) => a.x - b.x).map(c => c.l));
      eq(got, want, 'problem ' + it.id + ': the cards from left to right');
    } finally { await t.close(); }
  }
});

/* 2. THE WAY STARTS WHERE THE ACTIVITY STARTED */
check('the way, "Do it together": the "Started" flag stands at the start time before the first hop; the hops run from it to "Now", one time to the next; the start time stays at the bottom, not the name', async () => {
  const k = sheet.items.findIndex(i => i.guided), it = sheet.items[k], a = going(it);
  ok(k === 0, '"Do it together" is not the first problem');
  const t = await open('hover=0&item=' + k);
  try {
    await answers(t.page);
    eq(await marks(t.page), ['flag Started', ...hopsWanted(it).map(() => 'hop')], 'the order in which the way came onto the timeline');
    eq(await hopEnds(t.page), hopsWanted(it), 'the hops, from which time to which');
    await atStart(t.page, a.time);
    const s = await shown(t.page);
    eq(s.line, 'It started at ' + a.time + '.', 'the line that stays while he picks');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('the way, after a miss (he picks what comes next): the "Started" flag first, then the hops to "Now", one time to the next; "It started at ..." stays while he picks again; the picked card is out', async () => {
  const [it, k] = scored.find(([x]) => hopsWanted(x).length > 1) || scored[0], a = going(it);
  const next = it.choices.filter(c => mins(c.time) > mins(it.now)).sort((x, y) => mins(x.time) - mins(y.time))[0];
  const t = await open('hover=0&item=' + k);
  try {
    await answers(t.page);
    await card(t.page, next.name).click();
    await openAgain(t.page);
    eq(await marks(t.page), ['flag Started', ...hopsWanted(it).map(() => 'hop')], 'the order in which the way came onto the timeline');
    eq(await hopEnds(t.page), hopsWanted(it), 'the hops, from which time to which');
    await atStart(t.page, a.time);
    const s = await shown(t.page);
    eq(s.line, 'It started at ' + a.time + '.', 'the line that stays while he picks again');
    ok(!(await lines(t.page)).some(l => l.includes(a.name)), 'a line of the way named the activity');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('the way at normal speed ("Do it together"): the "Started" flag is up for a beat, at least 400 ms, before the first hop', async () => {
  const k = sheet.items.findIndex(i => i.guided);
  const t = await open('hover=0&item=' + k, null, 'marks=1');
  try {
    await answers(t.page);
    const m = await marks(t.page), at = await read(t.page, '__times');
    eq(m.slice(0, 2), ['flag Started', 'hop'], 'the first two marks of the way');
    ok(at[1] - at[0] >= 400, 'the "Started" flag was up only ' + Math.round(at[1] - at[0]) + ' ms before the first hop');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
/* the "Started" flag stands over the label of the start time */
async function atStart(page, time) {
  const d = await page.evaluate(time => {
    const f = document.querySelector('#stage .tl-flag-b'), tick = [...document.querySelectorAll('#stage .tl-tick')].find(x => x.textContent.trim() === time);
    if (!f || !tick) return null;
    const a = f.getBoundingClientRect(), b = tick.getBoundingClientRect();
    return Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2);
  }, time);
  ok(d !== null, 'no "Started" flag, or no label ' + time + ' on the timeline');
  ok(d < 6, 'the "Started" flag is ' + Math.round(d) + ' px off the label ' + time);
}

/* 3. IT FITS THE SCREEN */
const longName = scored.reduce((m, x) => x[0].choices.some(c => c.name.length > 7) ? x : m, scored[0]);
const oneHop = scored.find(([it]) => hopsWanted(it).length === 1);
for (const [w, h] of [[1366, 1024], [1180, 820], [1024, 768], [1920, 1080], [1280, 720], [1024, 1366], [768, 1024]]) {
  for (const [what, pick] of [['the longest name', longName], ['one hop: "Started" right next to "Now"', oneHop]]) {
    check('fits: ' + w + 'x' + h + ', ' + what + ': every part of the page is inside it and nothing lies on anything else: cards open, after a miss, after a second miss', async () => {
      ok(pick, 'no scored problem for this check (' + what + ')');
      const [it, k] = pick;
      const wrong = it.choices.filter(c => c.name !== going(it).name);
      const t = await open('hover=0&item=' + k, { width: w, height: h });
      const { page } = t;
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
        const head = stage.querySelector('.sn-head'), q = stage.querySelector('.sn-head .ask'), ck = stage.querySelector('.sn-head .ck-clock');
        if (q && ck && r(q).left < r(ck).right - 1 && r(q).top < r(ck).bottom - 1 && r(q).bottom > r(ck).top + 1) say('the question lies on the clock', q);
        if (head && (r(head).left < -1 || r(head).right > innerWidth + 1)) say('the clock and the question are wider than the page', head);
        for (const c of stage.querySelectorAll('.choice')) {
          const n = c.querySelector('.sn-name');
          if (n && (n.scrollWidth > n.clientWidth + 1 || r(n).right > r(c).right + 1 || r(n).left < r(c).left - 1)) say('a name does not fit its card', n);
        }
        /* a flag is a mark of no width over its time; what he sees is its word bubble */
        const word = f => r(f.querySelector('b') || f);
        for (const f of stage.querySelectorAll('.tl-flag-a, .tl-flag-b')) { const b = word(f); if (b.left < -1 || b.right > innerWidth + 1) say('the word of a flag is cut off at the side', f); }
        const a = stage.querySelector('.tl-flag-a'), b = stage.querySelector('.tl-flag-b');
        if (a && b) {
          const A = word(a), B = word(b);
          if (A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1) say('the word of the "Started" flag lies on the word of the "Now" flag', b);
        }
        if (document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1) bad.push(name + ': the page scrolls');
        return bad;
      }, name);
      try {
        await answers(page);
        await page.waitForTimeout(500);
        const bad = [...await fit('cards open')];
        await card(page, wrong[0].name).click();
        await openAgain(page);
        await page.waitForTimeout(500);
        bad.push(...await fit('after a miss, the way shown'));
        await card(page, wrong[1].name).click();
        await page.waitForFunction(() => /Pick it to go on/.test((document.getElementById('coachtext') || {}).textContent || ''), null, { timeout: 30000 });
        await page.waitForTimeout(500);
        bad.push(...await fit('after a second miss, the answer shown'));
        eq(bad, [], 'what does not fit');
        eq(t.errors, [], 'page errors');
      } finally { await t.close(); }
    });
  }
}

/* ---------- run ---------- */
let failed = 0;
for (const c of checks) {
  try { await c.fn(); console.log('ok   ' + c.name); } catch (e) { failed++; console.log('FAIL ' + c.name + '\n       ' + String(e.message || e).split('\n').join('\n       ')); }
}
console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + " checks of What's Going On Now?");
await browser.close();
if (srv) srv.close();
process.exit(failed ? 1 : 0);
