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
async function open(id, query, size, patch) {
  const context = await browser.newContext({ viewport: size || { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  /* a test copy of the sheet: its data changed on its way to the page (the file stays as it is) */
  if (patch) await page.route('**/content/sheets/' + id + '.json', route => { const d = sheetData(id); patch(d); route.fulfill({ contentType: 'application/json', body: JSON.stringify(d) }); });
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

const TIMES = 'M0190-A', DIVIDE = 'M0191-A';
const T = sheetData(TIMES), V = sheetData(DIVIDE);
const at = (s, id) => s.items.findIndex(i => i.id === id);
const CUE = "problem: Let's do it together first.";
/* the size of 1u on this page (the stage's unit) */
const unit = page => page.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;visibility:hidden;width:calc(var(--u)*100)'; document.getElementById('stage').append(d); const w = d.getBoundingClientRect().width / 100; d.remove(); return w; });
const display = page => page.evaluate(() => [document.querySelector('#stage .cs-expr').textContent, document.querySelector('#stage .cs-num').textContent]);
const doneThere = page => page.waitForFunction(() => !!document.querySelector('#stage .cs-ans.yes'), null, { timeout: 8000 });
const record = async page => { await page.waitForTimeout(2600); return lastSession(page); };

/* 2. THE CARDS */
check('cards: times: one card, one picture, "6 sandwiches" (the 6 blue), the tag "$8 each"; the story has 6 and $8 in blue', async () => {
  const t = await open(TIMES, CLICK + '&item=' + at(T, '1'));
  const { page } = t;
  try {
    await keysOpen(page);
    const c = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#stage .cs-thing')], c = cards[0];
      return { cards: cards.length, imgs: c.querySelectorAll('img').length, name: c.querySelector('.cs-tname').textContent, many: c.querySelector('.cs-tname').classList.contains('cs-many'),
        count: c.querySelector('.cs-count').textContent, blue: getComputedStyle(c.querySelector('.cs-count')).color, tag: c.querySelector('.cs-price').textContent, each: (c.querySelector('.cs-price .cs-each') || {}).textContent,
        story: [...document.querySelectorAll('#stage .cs-story b')].map(b => b.textContent), pill: c.querySelectorAll('.cs-cnt, .cs-sum').length };
    });
    eq(c, { cards: 1, imgs: 1, name: '6 sandwiches', many: true, count: '6', blue: 'rgb(31, 111, 214)', tag: '$8each', each: 'each', story: ['6', '$8'], pill: 0 }, 'the times card');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('cards: plus: M0146-B keeps two cards, each with its picture, its name and the price tag (no count, no "each")', async () => {
  const t = await open('M0146-B', CLICK + '&item=1');
  const { page } = t;
  try {
    await keysOpen(page);
    const c = await page.evaluate(() => [...document.querySelectorAll('#stage .cs-thing')].map(c => [c.className, c.querySelectorAll('img').length, c.querySelector('.cs-tname').className, c.querySelector('.cs-tname').textContent, c.querySelector('.cs-price').innerHTML]));
    const it = sheetData('M0146-B').items[1];
    eq(c, it.things.map(x => ['cs-thing', 1, 'cs-tname', x.name, '$' + x.price]), 'the two cards');
    eq(await page.locator('#stage .cs-box').getAttribute('class'), 'cs-box', 'the box of a + problem');
    eq(await page.locator('#stage .cs-cap.cs-join').count(), 0, 'joined caps on a + problem');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

const divideCards = page => page.evaluate(() => {
  const r = e => e.getBoundingClientRect();
  return [...document.querySelectorAll('#stage .cs-thing')].map(c => ({ cls: c.className, imgs: c.querySelectorAll('img').length, tag: c.querySelectorAll('.cs-price').length,
    sum: (c.querySelector('.cs-sum') || {}).textContent || null, cnt: (c.querySelector('.cs-cnt') || {}).textContent || null, count: (c.querySelector('.cs-count') || {}).textContent || null,
    name: c.querySelector('.cs-tname').textContent, x: Math.round(r(c).left), w: Math.round(r(c).width), h: Math.round(r(c).height) }));
});
check('cards: divide: the amount card "$42" "to share", then the count card "7" "friends" on a pale blue pill, the same size; no picture, no tag; the display\'s number has no pill', async () => {
  const t = await open(DIVIDE, CLICK + '&item=' + at(V, '1'));
  const { page } = t;
  try {
    await keysOpen(page);
    const [a, b] = await divideCards(page);
    eq([a.cls, a.imgs, a.tag, a.sum, a.name], ['cs-thing cs-amount', 0, 0, '$42', 'to share'], 'the amount card');
    eq([b.cls, b.imgs, b.tag, b.cnt, b.count, b.name], ['cs-thing cs-amount cs-howmany', 0, 0, '7', null, 'friends'], 'the count card');
    ok(a.x < b.x, 'the amount card is not left of the count card');
    ok(Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1, 'the two cards are not the same size: ' + JSON.stringify([a, b]));
    const pills = await page.evaluate(() => {
      const st = s => { const c = getComputedStyle(document.querySelector(s)); return [c.backgroundColor, c.color, c.borderRadius !== '0px']; };
      return { sum: st('#stage .cs-sum'), cnt: st('#stage .cs-cnt'), num: st('#stage .cs-num'), numClass: document.querySelector('#stage .cs-display .cs-num').className,
        story: [...document.querySelectorAll('#stage .cs-story b')].map(b => b.textContent) };
    });
    eq(pills, { sum: ['rgb(255, 198, 46)', 'rgb(18, 48, 92)', true], cnt: ['rgb(221, 240, 255)', 'rgb(31, 111, 214)', true], num: ['rgba(0, 0, 0, 0)', 'rgb(18, 48, 92)', false], numClass: 'cs-num', story: ['$42', '7'] }, 'the pills, the display\'s number and the blue of the story');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('cards: divide with a picture on the count card (a test copy): the picture, "7 friends" (the 7 blue), no pill, no tag, the same size', async () => {
  let plain;
  const u = await open(DIVIDE, CLICK + '&item=' + at(V, '1'));
  try { await keysOpen(u.page); plain = (await divideCards(u.page))[1]; } finally { await u.close(); }
  const t = await open(DIVIDE, CLICK + '&item=' + at(V, '1'), null, d => d.items.forEach(i => { i.things[1].picture = 'sandwich'; }));
  const { page } = t;
  try {
    await keysOpen(page);
    const [, b] = await divideCards(page);
    eq([b.cls, b.imgs, b.tag, b.cnt, b.count, b.name], ['cs-thing', 1, 0, null, '7', '7 friends'], 'the count card with its picture');
    ok(Math.abs(plain.w - b.w) <= 1 && Math.abs(plain.h - b.h) <= 1, 'the card with a picture is not the size of the card without: ' + JSON.stringify([plain, b]));
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* 3. THE BOX */
const boxOf = page => page.evaluate(() => {
  const r = e => e.getBoundingClientRect(), caps = [...document.querySelectorAll('#stage .cs-cap')], box = document.querySelector('#stage .cs-box'), left = document.querySelector('#stage .cs-left');
  return { cls: box.className, caps: caps.map(c => c.textContent), join: caps.map(c => c.classList.contains('cs-join')), tops: caps.map(c => c.offsetTop),
    gaps: caps.slice(1).map((c, k) => r(c).left - r(caps[k]).right), w: caps.map(c => r(c).width), right: r(box).right, leftRight: r(left).right, label: box.getAttribute('aria-label') };
});
for (const [w, h] of SIZES) for (const [s, id] of [[T, '1'], [T, '3'], [T, '4'], [V, '1'], [V, '3']]) {
  const it = s.items[at(s, id)];
  check('box: ' + s.id + ' problem ' + id + ' at ' + w + 'x' + h + ': one cap per key, a two-digit number\'s caps closer than 1u, the others about 2u apart, one line, inside the left column', async () => {
    const t = await open(s.id, CLICK + '&item=' + at(s, id), { width: w, height: h });
    const { page } = t;
    try {
      await keysOpen(page);
      const u = await unit(page), b = await boxOf(page);
      eq(b.caps, it.keys, 'the caps');
      eq(b.cls, it.keys.length > 4 ? 'cs-box cs-long' : 'cs-box', 'the box\'s class');
      const pair = it.keys.map((k, j) => j > 0 && /\d/.test(k) && /\d/.test(it.keys[j - 1]));
      eq(b.join, pair, 'the caps joined to the one before');
      b.gaps.forEach((g, j) => {
        if (pair[j + 1]) ok(g < u, 'the caps of the number ' + it.keys[j] + it.keys[j + 1] + ' are ' + (g / u).toFixed(2) + 'u apart (closer than 1u wanted)');
        else ok(g > 1.7 * u && g < 2.3 * u, 'caps ' + it.keys[j] + ' and ' + it.keys[j + 1] + ' are ' + (g / u).toFixed(2) + 'u apart (about 2u wanted)');
      });
      ok(b.tops.every(x => Math.abs(x - b.tops[0]) <= 1), 'the caps are not on one line: tops ' + b.tops.join(', '));
      ok(b.right <= b.leftRight + 0.5, 'the box (right ' + b.right + ') goes past the left column (' + b.leftRight + ')');
      if (it.keys.length > 4) ok(b.w.every(x => Math.abs(x - 10 * u) < 0.6 * u), 'a cap of a five-cap box is not 10u wide: ' + b.w.map(x => (x / u).toFixed(1)).join(', '));
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* 4. THE DISPLAY */
for (const [s, id, want] of [[T, '4', [['', '1'], ['', '12'], ['12 ×', '12'], ['12 × 2', '2'], ['12 × 2 =', '24']]], [V, '3', [['', '9'], ['', '96'], ['96 ÷', '96'], ['96 ÷ 3', '3'], ['96 ÷ 3 =', '32']]]]) {
  check('display: ' + s.id + ' problem ' + id + ' after each key: ' + want.map(x => x.join(' | ')).join(', '), async () => {
    const t = await open(s.id, CLICK + '&item=' + at(s, id));
    const { page } = t;
    try {
      await keysOpen(page);
      const got = [await display(page)];
      for (let k = 0; k < want.length; k++) { await pressRight(page); got.push(await display(page)); }
      eq(got, [['', '0'], ...want], 'the display');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* 5. WRONG KEYS AND PICKS */
check('wrong key: times, + at the sign: X on +, "Press times." written, no star; the record has "1 key 2: picked +, then ×" and the 2nd response fixed', async () => {
  const t = await open(TIMES, CLICK + '&item=' + at(T, '1'));
  const { page } = t;
  try {
    await pressRight(page);
    await pressKey(page, '+');
    await page.waitForSelector('#stage .cs-key.no, #stage .cs-key.soft', { timeout: 4000 });
    eq(await page.locator('#stage .cs-key.no, #stage .cs-key.soft').first().textContent(), '+', 'the key with the X');
    await keysOpen(page);
    await page.waitForFunction(() => (window.__lines || []).includes('Press times.'), null, { timeout: 6000 }).catch(() => {});
    const l = await lines(page);
    ok(l.includes('Not that one. Look again.') && l.includes('Press times.'), 'the lines after the wrong key: ' + JSON.stringify(l));
    for (let k = 0; k < 3; k++) await pressRight(page);
    await pick(page, true); await doneThere(page);
    const s = await record(page);
    ok(s.missed.includes('1 key 2: picked +, then ×'), 'missed: ' + JSON.stringify(s.missed));
    eq(s.asks.filter(a => a.i === '1').map(a => a.out), ['first', 'fixed', 'first', 'first', 'first'], 'the responses of problem 1');
    eq(await page.locator('#stamps .stamp.star').count(), 0, 'stars');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('wrong key: divide, × at the sign: "Press divide." written (never "divided by" in a Press line); the record has "1 key 3: picked ×, then ÷"; the ÷ key is called "divide"', async () => {
  const t = await open(DIVIDE, CLICK + '&item=' + at(V, '1'));
  const { page } = t;
  try {
    eq(await page.locator('#stage .cs-key', { hasText: '÷' }).getAttribute('aria-label'), 'divide', 'the ÷ key\'s label');
    eq(await page.locator('#stage .cs-key', { hasText: '×' }).getAttribute('aria-label'), 'times', 'the × key\'s label');
    await pressRight(page); await pressRight(page);
    await pressKey(page, '×');
    await page.waitForFunction(() => (window.__lines || []).includes('Press divide.'), null, { timeout: 6000 }).catch(() => {});
    for (let k = 0; k < 3; k++) await pressRight(page);
    await pick(page, true); await doneThere(page);
    const l = await lines(page);
    ok(l.includes('Press divide.'), 'no "Press divide." in ' + JSON.stringify(l));
    eq(l.filter(x => /Press divided/.test(x)), [], 'Press lines with "divided by"');
    const s = await record(page);
    ok(s.missed.includes('1 key 3: picked ×, then ÷'), 'missed: ' + JSON.stringify(s.missed));
    eq(s.asks.filter(a => a.i === '1').map(a => a.out), ['first', 'first', 'fixed', 'first', 'first', 'first'], 'the responses of problem 1');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('wrong key: divide, the reversed start (7 first): X on 7, "Press 4." written, the display stays 0, no star; the record has "1 key 1: picked 7, then 4" and { out: "fixed", picks: ["7", "4"] }', async () => {
  const t = await open(DIVIDE, CLICK + '&item=' + at(V, '1'));
  const { page } = t;
  try {
    await pressKey(page, '7');
    await page.waitForSelector('#stage .cs-key.no, #stage .cs-key.soft', { timeout: 4000 });
    eq(await page.locator('#stage .cs-key.no, #stage .cs-key.soft').first().textContent(), '7', 'the key with the X');
    eq(await display(page), ['', '0'], 'the display after the wrong key');
    await page.waitForFunction(() => (window.__lines || []).includes('Press 4.'), null, { timeout: 6000 }).catch(() => {});
    ok((await lines(page)).includes('Press 4.'), 'no "Press 4." in ' + JSON.stringify(await lines(page)));
    for (let k = 0; k < 5; k++) await pressRight(page);
    await pick(page, true); await doneThere(page);
    const s = await record(page);
    ok(s.missed.includes('1 key 1: picked 7, then 4'), 'missed: ' + JSON.stringify(s.missed));
    const first = s.asks.find(a => a.i === '1');
    eq([first.out, first.picks], ['fixed', ['7', '4']], 'the first response of problem 1');
    eq(Object.keys(first).sort(), ['how', 'i', 'out', 'picks', 'rt'], 'what a response holds');
    eq(await page.locator('#stamps .stamp.star').count(), 0, 'stars');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

for (const [s, told] of [[T, 'It is $48.'], [V, 'It is $6.']]) {
  check('second wrong pick: ' + s.id + ': "' + told + '" written, only the right card stays open', async () => {
    const t = await open(s.id, CLICK + '&item=' + at(s, '1'));
    const { page } = t;
    try {
      await typeAll(page);
      await pick(page, false);
      await page.waitForFunction(() => document.querySelectorAll('#stage .cs-ans.no, #stage .cs-ans.soft').length > 0, null, { timeout: 4000 });
      await cardsOpen(page);
      await pick(page, false);
      await page.waitForSelector('#stage .cs-ans.show[data-armed]', { timeout: 8000 });
      await page.waitForTimeout(400);
      ok((await lines(page)).some(l => l.startsWith(told)), 'no "' + told + '" in ' + JSON.stringify(await lines(page)));
      const open1 = await page.evaluate(() => [...document.querySelectorAll('#stage .cs-ans[data-armed]')].map(e => e.dataset.t));
      eq(open1, ['ok'], 'the cards that can still be picked');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* 6. RIGHT */
for (const [s, praise] of [[T, '$48. 6 times 8 is 48.'], [V, '$6. 42 divided by 7 is 6.']]) {
  check('right: ' + s.id + ': the first try gives the star and the written praise "' + praise + '"', async () => {
    const t = await open(s.id, CLICK + '&item=' + at(s, '1'));
    const { page } = t;
    try {
      await typeAll(page);
      await pick(page, true); await doneThere(page);
      await page.waitForFunction(p => (window.__lines || []).includes(p), praise, { timeout: 6000 }).catch(() => {});
      ok((await lines(page)).includes(praise), 'no praise in ' + JSON.stringify(await lines(page)));
      const r = await record(page);
      eq([r.first, r.asks.map(a => a.out)], [1, s.items[at(s, '1')].keys.map(() => 'first').concat('first')], 'the record');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* 7. DO IT TOGETHER */
for (const [s, cues] of [[T, ['Press 4.', 'Press times.', 'Press 3.', 'Press equals.']], [V, ['Press 1.', 'Press 2.', 'Press divide.', 'Press 3.', 'Press equals.']]]) {
  check('together: ' + s.id + ': the display starts at 0, no cap green, no card marked; the cue (' + cues.join(' ') + ') comes before each key; not scored', async () => {
    const t = await open(s.id, CLICK);
    const { page } = t;
    try {
      await keysOpen(page);
      eq(await display(page), ['', '0'], 'the display at the start');
      eq(await page.locator('#stage .cs-cap.cs-ok').count(), 0, 'green caps at the start');
      eq(await page.locator('#stage .cs-ans.yes, #stage .cs-ans.show, #stage .cs-answer.cs-on').count(), 0, 'cards marked or open at the start');
      for (let k = 0; k < cues.length; k++) {
        await keysOpen(page);
        await page.waitForFunction(c => (window.__lines || []).includes(c), cues[k], { timeout: 6000 }).catch(() => {});
        const l = await lines(page);
        eq(l.filter(x => /^Press /.test(x)), cues.slice(0, k + 1), 'the cues written before key ' + (k + 1));
        ok(await page.locator('#stage .cs-cap').nth(k).evaluate(e => e.classList.contains('cs-cue')), 'cap ' + (k + 1) + ' does not pulse');
        await pressRight(page);
      }
      await pick(page, true); await doneThere(page);
      await page.waitForTimeout(1500);
      const r = await lastSession(page);
      ok(!r || !r.asks.some(a => a.i === 't'), 'the Do it together is in the record');
      ok(!r || r.answered === 0, 'the Do it together was scored');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* 8. THE VOICE and 9. THE RECORD (whole runs by the robot) */
function robot(id, how, plan) {
  return new Promise(resolve => {
    const file = path.join(tmp, [id, how, plan].join('-') + '.json');
    const c = spawn(process.execPath, ['tests/robot.mjs', '--sheet', id, '--how', how, '--plan', plan, '--base', base, '--quiet', '--dump', '--spoken', file, '--max', '300'], { cwd: root });
    let out = '';
    c.stdout.on('data', d => { out += d; });
    c.on('close', () => {
      let r = null, s = null, spoken = [];
      const k = out.indexOf('\n');
      try { r = JSON.parse(out.slice(0, k)); s = JSON.parse(out.slice(k + 1)); } catch (e) { /* crashed */ }
      try { spoken = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* none */ }
      resolve({ r, s, spoken });
    });
  });
}
for (const s of [T, V]) {
  const said = ['problem: ' + s.directions, CUE, ...s.items.map(i => 'problem: ' + i.story)];
  const keys = s.items.filter(i => !i.guided).reduce((n, i) => n + i.keys.length + 1, 0);
  const cards = new Set(s.items.flatMap(i => i.choices.map(c => '$' + c)));
  for (const [how, plan] of [['click', 'right'], ['hover', 'right'], ['click', 'wrong1'], ['hover', 'wrong1'], ['click', 'wrong2'], ['click', 'help'], ['click', 'mash']]) {
    check('robot: ' + s.id + ' ' + how + ' ' + plan + ': said by itself only the directions, "Let\'s do it together first." and the five stories; the record', async () => {
      const run = await robot(s.id, how, plan);
      ok(run.r && run.s, 'the robot crashed');
      ok(run.r.finished, 'the sheet did not finish: ' + JSON.stringify(run.r));
      eq(run.r.errors, [], 'page errors');
      if (plan !== 'help' && plan !== 'mash') eq(run.spoken, said, 'what the voice said by itself');
      else eq(run.spoken.filter(l => !said.includes(l)), [], 'lines the voice said by itself that are not the directions, the cue or a story');
      eq(run.spoken.filter(l => cards.has(l.replace(/^[a-z ]+: /, ''))), [], 'an answer card said');
      eq([run.s.scored, run.s.goalPct], [4, 90], 'scored problems and the goal');
      if (plan === 'right') { eq([run.s.first, run.s.fixed, run.s.shown, run.s.helped], [4, 0, 0, 0], 'first, fixed, shown, helped'); eq(run.s.asks.length, keys, 'the responses of the scored problems'); }
      if (plan === 'wrong1') eq([run.s.first, run.s.fixed], [0, 4], 'first, fixed');
      if (plan === 'wrong2') eq([run.s.first, run.s.shown], [0, 4], 'first, shown');
      if (plan === 'help') eq([run.s.first, run.s.helped], [0, 4], 'first, helped');
      ok(!run.s.asks.some(a => a.i === 't'), 'the Do it together is in the record');
    });
  }
  check('voice: ' + s.id + ': only the story and "How much?" can be picked to hear; no answer card, also after a wrong pick and after the right one', async () => {
    const t = await open(s.id, CLICK + '&item=1');
    const { page } = t;
    const hearing = () => page.evaluate(() => ({ stage: [...document.querySelectorAll('#stage .hear')].map(e => e.textContent), cards: document.querySelectorAll('#stage .cs-ans.hear, #stage .cs-box.hear, #stage .cs-thing.hear, #stage .cs-thing .hear').length }));
    try {
      await typeAll(page);
      eq(await hearing(), { stage: [s.items[1].story, 'How much?'], cards: 0 }, 'what can be picked to hear, the answers open');
      await pick(page, false);
      await page.waitForFunction(() => document.querySelectorAll('#stage .cs-ans.no, #stage .cs-ans.soft').length > 0, null, { timeout: 4000 });
      await cardsOpen(page); await page.waitForTimeout(300);
      eq(await hearing(), { stage: [s.items[1].story, 'How much?'], cards: 0 }, 'what can be picked to hear after a wrong pick');
      await pick(page, true); await doneThere(page); await page.waitForTimeout(300);
      eq((await hearing()).cards, 0, 'answer cards that can be picked to hear after the right pick');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* 10. IT FITS */
async function measure(page, state) {
  const u = await unit(page);
  return page.evaluate(([u, state]) => {
    const out = [], W = innerWidth, H = innerHeight, r = e => e.getBoundingClientRect();
    const stage = r(document.getElementById('stage'));
    const all = s => [...document.querySelectorAll(s)].map(e => [s, r(e), e]);
    const parts = [...all('#stage .cs-story'), ...all('#stage .cs-thing'), ...all('#stage .cs-box'), ...all('#stage .cs-cap'), ...all('#stage .cs-calc'), ...all('#stage .cs-key'), ...all('#helpbtn')];
    if (state === 'answers') parts.push(...all('#stage .cs-answer'), ...all('#stage .cs-ans'));
    for (const [s, b] of parts) {
      if (b.left < -0.5 || b.top < -0.5 || b.right > W + 0.5 || b.bottom > H + 0.5) out.push(s + ' is off the screen');
      else if (s !== '#helpbtn' && (b.left < stage.left - 0.5 || b.top < stage.top - 0.5 || b.right > stage.right + 0.5 || b.bottom > stage.bottom + 0.5)) out.push(s + ' is off the stage');
    }
    for (const [s, b] of [...all('#stage .cs-key'), ...(state === 'answers' ? all('#stage .cs-ans') : [])]) if (b.height < 9 * u - 0.5) { out.push(s + ' is ' + (b.height / u).toFixed(1) + 'u high'); break; }
    const solo = [...all('#stage .cs-story'), ...all('#stage .cs-thing'), ...all('#stage .cs-box'), ...all('#stage .cs-calc'), ...all('#helpbtn'), ...all('#coach'), ...(state === 'answers' ? all('#stage .cs-answer') : [])];
    for (let i = 0; i < solo.length; i++) for (let j = i + 1; j < solo.length; j++) {
      const a = solo[i][1], b = solo[j][1];
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(solo[i][0] + ' overlaps ' + solo[j][0]);
    }
    const se = document.scrollingElement;
    if (se.scrollHeight > se.clientHeight + 1 || se.scrollWidth > se.clientWidth + 1) out.push('the page scrolls');
    const st = document.getElementById('stage');
    if (st.scrollHeight > st.clientHeight + 1) out.push('the stage scrolls');
    const story = document.querySelector('#stage .cs-story'), lh = parseFloat(getComputedStyle(story).lineHeight);
    if (Math.round(r(story).height / lh) > 2) out.push('the story takes ' + Math.round(r(story).height / lh) + ' lines');
    const tops = [...document.querySelectorAll('#stage .cs-cap')].map(c => c.offsetTop);      // (the layout: a pulsing cap is scaled)
    if (tops.some(x => Math.abs(x - tops[0]) > 1)) out.push('the box is more than one line');
    return out;
  }, [u, state]);
}
for (const [w, h] of SIZES) for (const s of [T, V]) for (const how of ['click', 'hover']) {
  check('fit: ' + s.id + ' at ' + w + 'x' + h + ' (' + how + '), every problem, typing and answers open: nothing overlaps, nothing off the stage, no scroll, keys and cards 9u or more, the story in two lines or fewer', async () => {
    const t = await open(s.id, 'hover=' + (how === 'hover' ? 1 : 0), { width: w, height: h });
    const { page } = t;
    const bad = [];
    try {
      for (let k = 0; k < s.items.length; k++) {
        await keysOpen(page);
        await page.waitForTimeout(300);
        for (const x of await measure(page, 'typing')) bad.push('problem ' + s.items[k].id + ', typing: ' + x);
        await typeAll(page);
        await page.waitForTimeout(500);
        for (const x of await measure(page, 'answers')) bad.push('problem ' + s.items[k].id + ', answers open: ' + x);
        await pick(page, true); await doneThere(page);
      }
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

console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of the calculator sheets');
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (srv) srv.close();
process.exit(failed ? 1 : 0);
