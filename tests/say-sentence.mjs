/* WHAT DO YOU SAY AT MATA MART? (sheet type say-sentence, sheet E0105-A), checked in a real browser (Playwright +
   Chromium).

     node tests/say-sentence.mjs                  everything
     node tests/say-sentence.mjs --only flow      only the checks whose name has "flow" in it
     node tests/say-sentence.mjs --break gap-1u   the same checks on a broken copy (BREAKS below): some must fail

   He sees a Mata Mart moment (the scene line, the customer's words in a bubble, the thing) and picks what he says
   from three cards; on problem 3 he fills the order slip's two fields, one pick each, ONE score. What must be true
   (the design of 12/11/2026, FIX ROUND 2, "Tests that must exist"):

   1. FIT on the iPad Pro, in and out of full screen (1366x1024, 1366x940), every problem, problem 3 with field 1
      open, field 2 open and both filled: nothing overlaps, nothing leaves the stage, nothing scrolls; no picture of
      the customer and the bubble as wide as the card's inside; the slip 24.2u high with two rows, each label on one
      line, both blanks starting at the same x; one lit blank while a field is open, none when both are filled; 2.5u
      free right of the cards and the check / X badge inside the stage; cards 12u to 15u high, the three equal, 28 px
      or more apart, words not cut and on one line, one letter size; field 2's cards where field 1's were.
   2. VOICE at the three levels, plans right / wrong1 / wrong2 / help: by itself only the directions, the together
      cue, each scene line and each customer line, once each; no choice is ever said or in lines(); nothing said
      between the two fields, "Now write how many." written only; the scene line, the bubble and the question can be
      picked to hear them (each use counted); nothing else of the page can be (cards, his bubble, the slip, the tag,
      the chips).
   3. FLOW: his bubble is empty until the right pick, then holds exactly the answer; the slip fills field by field,
      the star waits for the whole slip; a miss fades the card in place and writes the model's line; a second miss
      shows the right card with "Pick it to go on."; Do it together guides the right card and is not scored; a skip at
      field 1 skips field 2 too.
   4. RECORD: all right = 4 first, the goal met, the kinds 1/1, 2/2, 1/1, 5 responses; a wrong pick carries its name;
      Help = "help"; problem 3 is "first" only when both fields were first, and the missed list names the field.
   5. ORDER: over 200 sessions the right choice of every choice set stands in each of the three places, and never in
      one place three times in a row.
   6. RESTING: with the pointer left resting where field 1's right card was, field 2's card that comes up under it is
      not picked until the pointer moves, and then it needs the longer hold (engine/access.js GATE and UNDER).

   The sheet is played with ?sheet=E0105-A. This test's own server adds the sheet to the packet the app opens by
   default when that packet does not list it, so it runs before the sheet is in a packet. Each BREAK changes one file
   as this server sends it (the files on disk are never touched). Exit code 1 when a check fails. */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const only = String(arg('only', ''));
const ID = 'E0105-A';
const DWELL = 350, UNDER = 1.6, PAUSE = 520;
const U = 7.68;                                   // 1u on the iPad Pro in landscape (1366 px wide), in and out of full screen
const SIZES = [[1366, 1024], [1366, 940]];
const sheet = JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', ID + '.json'), 'utf8'));
const DEFAULT_PACKET = /DEFAULT_PACKET = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'js/engine/main.js'), 'utf8'))[1];
const byId = id => sheet.items.find(i => i.id === id);
const index = id => sheet.items.findIndex(i => i.id === id);
const form = sheet.items.find(i => i.slip), [F1, F2] = form.slip.fields;
const cardItems = sheet.items.filter(i => !i.slip);
const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };

/* ---------- broken copies: one file changed as the server sends it ---------- */
const sub = (from, to) => text => { if (!text.includes(from)) throw new Error('the break does not apply: ' + from); return text.split(from).join(to); };
const content = fn => text => { const s = JSON.parse(text); fn(s); return JSON.stringify(s); };
const TYPE = '/js/types/say-sentence.js', CSS = '/css/types/say-sentence.css', ACCESS = '/js/engine/access.js', DATA = '/content/sheets/' + ID + '.json';
const BREAKS = {
  'long-card': [DATA, content(s => { s.items.find(i => i.id === '1').choices[1].text = 'Yes, we have chips here, in the big blue box by the door.'; })],   // FIT: a card text of 60 letters
  'gap-1u': [CSS, sub('--ss-g:max(calc(var(--u)*4.6),30px)', '--ss-g:calc(var(--u)*1)')],                                                           // FIT: a gap of 1u
  'long-label': [DATA, content(s => { s.items.find(i => i.slip).slip.fields[1].label = 'How many does the customer want today:'; })],              // FIT: a slip label of 40 letters
  'hear-card': [TYPE, sub("b.setAttribute('aria-label', c.text);", "b.setAttribute('aria-label', c.text); ctx.hear(b, [c.text]);")],              // VOICE: a card handed to ctx.hear
  'lines-card': [TYPE, sub('return [item.scene, item.says, ASK.say, cueOf(item), PRAISE[item.moment]];', 'return [item.scene, item.says, ASK.say, cueOf(item), PRAISE[item.moment], ...item.choices.map(c => c.text)];')],   // VOICE: a card text in lines()
  'hear-slipcard': [TYPE, sub("b.setAttribute('aria-label', c.text);", "b.setAttribute('aria-label', c.text); if (form) ctx.hear(b, [c.text]);")],   // VOICE: a slip-field card handed to ctx.hear
  'prefilled': [TYPE, sub("<span class=\"ss-minetext\"></span>", "<span class=\"ss-minetext\">' + esc(item.answer) + '</span>")],                  // FLOW: the bubble filled before the pick
  'more-on-second': [TYPE, sub('again: true, what: f2.what });', 'again: true, more: true, what: f2.what });')],                                       // FLOW: the second field asked with more
  'no-more-first': [TYPE, sub('more: true, what: f1.what });', 'what: f1.what });')],                                                                // FLOW: the first field asked without more
  'no-name': [TYPE, sub("label: c.text + (ok ? '' : ' (' + name(c) + ')')", 'label: c.text')],                                                     // RECORD: a wrong pick without its name
  'fixed-order': [TYPE, sub('ctx.order(choices, false,', 'ctx.order(choices, true,')],                                                             // ORDER: the choices in the file's order
  'no-under': [ACCESS, sub('a.under = !!r && r.width > 0', 'a.under = false && r.width > 0')],                                                    // RESTING: field 2's cards with no under-pointer guard
  'no-gate': [ACCESS, sub('gate = { x: px, y: py };', '/* no gate */')]                                                                         // RESTING: no move needed after new targets appear
};
const broken = arg('break', '');
if (broken && !BREAKS[broken]) { console.log('no break "' + broken + '": ' + Object.keys(BREAKS).join(', ')); process.exit(2); }

/* ---------- this test's own web server ---------- */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const srv = await new Promise(resolve => {
  const s = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const file = path.join(root, path.normalize(p));
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      try {
        if (p === '/content/packets/' + DEFAULT_PACKET + '.json') { const j = JSON.parse(data); if (!j.sheets.includes(ID)) j.sheets.push(ID); data = JSON.stringify(j); }
        if (broken && BREAKS[broken][0] === p) data = BREAKS[broken][1](String(data));
      } catch (e) { res.writeHead(500); return res.end(String(e.message)); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  s.listen(0, '127.0.0.1', () => resolve(s));
});
const base = 'http://127.0.0.1:' + srv.address().port;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-say-'));

function robot(how, plan, says) {
  return new Promise(resolve => {
    const file = path.join(tmp, [how, plan, says || 'count'].join('-'));
    const a = ['tests/robot.mjs', '--sheet', ID, '--how', how, '--plan', plan, '--base', base, '--quiet', '--spoken', file + '.spoken', '--said', file + '.said', '--max', '300', '--dump'];
    if (says) a.push('--says', says);
    const c = spawn(process.execPath, a, { cwd: root });
    let out = '';
    c.stdout.on('data', d => { out += d; });
    c.on('close', () => {
      let r = null, s = null, spoken = [], said = [];
      const parts = out.trim().split('\n');
      try { r = JSON.parse(parts.find(l => l.startsWith('{"sheet"'))); } catch (e) { /* crashed */ }
      try { s = JSON.parse(out.slice(out.indexOf('\n{\n') + 1)); } catch (e) { /* no record */ }
      try { spoken = JSON.parse(fs.readFileSync(file + '.spoken', 'utf8')); } catch (e) { /* none */ }
      try { said = JSON.parse(fs.readFileSync(file + '.said', 'utf8')); } catch (e) { /* none */ }
      resolve({ r, s, spoken, said });
    });
  });
}

/* ---------- the page ---------- */
const WATCH = () => {
  window.__lines = []; window.__fly = 0;
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('fly')) window.__fly++; })
    .observe(document, { childList: true, subtree: true });
  let last = '';
  new MutationObserver(() => {
    const c = document.getElementById('coachtext'), text = c ? c.textContent : '';
    if (text !== last) { last = text; if (text) window.__lines.push(text); }
  }).observe(document, { subtree: true, childList: true, characterData: true });
};
/* (runs in the page) everything FIT looks at, measured at this moment */
const MEASURE = () => {
  /* measured as laid out: an animation that is running (the pop of a right card, the model's pulse) is stopped */
  window.__ssMeasure = U => {
    const still = document.head.appendChild(document.createElement('style'));
    still.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
    try { return measure(U); } finally { still.remove(); }
  };
  const measure = U => {
    const out = [], R = e => e.getBoundingClientRect(), q = s => [...document.querySelectorAll(s)];
    const stage = R(document.getElementById('stage'));
    const named = [['scene', q('#stage .ss-scene')], ['chip Customer', q('#stage .ss-row .ss-chip')], ['bubble', q('#stage .ss-says')], ['thing', q('#stage .ss-thing')],
      ['tag', q('#stage .ss-tag')], ['question', q('#stage .ss-ask')], ['his bubble', q('#stage .ss-mine')], ['chip You', q('#stage .ss-you')], ['slip', q('#stage .ss-slip')],
      ...q('#stage .ss-card').map((e, k) => ['card ' + (k + 1), [e]]), ['top strip', q('#play .top')], ['bottom strip', q('#play .bottom')]]
      .flatMap(([n, els]) => els.map(e => [n, R(e)]));
    const inStage = ['top strip', 'bottom strip'];
    for (const [n, r] of named) if (!inStage.includes(n) && (r.left < stage.left - .5 || r.top < stage.top - .5 || r.right > stage.right + .5 || r.bottom > stage.bottom + .5)) out.push(n + ' leaves the stage');
    const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5;
    for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) {
      const [a, ra] = named[i], [b, rb] = named[j];
      if ((a === 'thing' && b === 'tag') || (a === 'tag' && b === 'thing')) continue;          // the tag sits on the thing's corner
      if (over(ra, rb)) out.push(a + ' overlaps ' + b);
    }
    const se = document.scrollingElement;
    if (se.scrollHeight > innerHeight + 1 || se.scrollWidth > innerWidth + 1) out.push('the page scrolls');
    const st = document.getElementById('stage');
    if (st.scrollHeight > st.clientHeight + 1 || st.scrollWidth > st.clientWidth + 1) out.push('the stage scrolls');
    if (q('#stage .ss-left img').some(i => !i.closest('.ss-thing'))) out.push('a picture that is not the thing (a portrait?)');
    const left = q('#stage .ss-left')[0], says = q('#stage .ss-says')[0];
    if (left && says) { const cs = getComputedStyle(left), inner = R(left).width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); if (Math.abs(R(says).width - inner) > 1) out.push('the bubble is ' + R(says).width.toFixed(1) + ' px wide, the card\'s inside ' + inner.toFixed(1)); }
    const slip = q('#stage .ss-slip')[0];
    if (slip) {
      if (Math.abs(R(slip).height - 24.2 * U) > .6 * U) out.push('the slip is ' + (R(slip).height / U).toFixed(1) + 'u high (24.2u)');
      const rows = q('#stage .ss-field');
      if (rows.length !== 2) out.push('the slip has ' + rows.length + ' rows');
      for (const l of q('#stage .ss-flabel')) if (l.scrollWidth > l.clientWidth + 1 || R(l).height > parseFloat(getComputedStyle(l).fontSize) * 1.5) out.push('the label "' + l.textContent + '" is not on one line');
      const bl = q('#stage .ss-blank').map(b => Math.round(R(b).left));
      if (new Set(bl).size !== 1) out.push('the blanks start at ' + bl.join(' and ') + ' px');
    }
    const cards = q('#stage .ss-card'), col = q('#stage .ss-right')[0];
    if (cards.length !== 3) out.push(cards.length + ' cards');
    const hs = cards.map(c => R(c).height);
    for (const c of cards) {
      const r = R(c);
      if (r.height < 12 * U - .5 || r.height > 15 * U + .5) out.push('a card ' + (r.height / U).toFixed(1) + 'u high (12u to 15u)');
      if (col && R(col).right - r.right < 2.5 * U - .5) out.push('only ' + ((R(col).right - r.right) / U).toFixed(2) + 'u free right of a card');
      if (r.right + 2.4 * U > stage.right + .5 || r.top - 2.4 * U < stage.top - .5) out.push('the check / X badge of a card would leave the stage');
      const t = c.querySelector('.ss-text');
      const rt = R(t);
      if (t.scrollWidth > t.clientWidth + 1 || rt.right > r.right + .5 || rt.bottom > r.bottom + .5 || rt.top < r.top - .5) out.push('the words of a card are cut off: ' + t.textContent);
      if (rt.height > parseFloat(getComputedStyle(t).fontSize) * 1.5) out.push('the words of a card are not on one line: ' + t.textContent);
    }
    if (Math.max(...hs) - Math.min(...hs) > 1) out.push('the cards are not equally high: ' + hs.map(h => h.toFixed(1)).join(' / '));
    for (let k = 1; k < cards.length; k++) { const g = R(cards[k]).top - R(cards[k - 1]).bottom; if (g < 28) out.push('only ' + g.toFixed(1) + ' px between two cards'); }
    const fsz = new Set(q('#stage .ss-text').map(t => getComputedStyle(t).fontSize));
    if (fsz.size > 1) out.push('more than one letter size on the cards: ' + [...fsz].join(', '));
    return { bad: out, now: q('#stage .ss-blank.ss-now').length, cardTops: cards.map(c => Math.round(R(c).top)), cardTexts: cards.map(c => c.textContent) };
  };
};

const browser = await chromium.launch();
async function open(query, size, saved) {
  const context = await browser.newContext({ viewport: size ? { width: size[0], height: size[1] } : { width: 1366, height: 1024 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (saved) await page.addInitScript(v => { try { localStorage.setItem('iw1.settings', JSON.stringify(v)); } catch (e) { /* no storage */ } }, saved);
  await page.addInitScript(WATCH);
  await page.addInitScript(MEASURE);
  await page.goto(base + '/index.html?sheet=' + ID + '&seed=7&test=1&' + query);
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await page.mouse.move(4, 300, { steps: 2 });
  return { page, errors, close: () => context.close() };
}
const CLICK = 'hover=0&dwell=' + DWELL, HOVER = 'hover=1&dwell=' + DWELL;
const CARD = '#stage .ss-card';
const bottom = page => page.evaluate(() => (document.getElementById('coachtext') || {}).textContent || '');
const spoken = page => page.evaluate(() => (window.__spoken || []).slice());
const lastSession = page => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all[all.length - 1] || null; });
const cardTexts = page => page.locator(CARD).evaluateAll(n => n.map(e => e.textContent));
/* the three cards of this choice set are open (armed) */
async function cardsOpen(page, texts, n = 3) {
  await page.waitForFunction(([t, n]) => { const c = [...document.querySelectorAll('#stage .ss-card')]; return c.filter(e => e.hasAttribute('data-armed') && !e.classList.contains('hear')).length === n && t.every(x => c.some(e => e.textContent === x)); }, [texts, n], { timeout: 20000 });
}
async function pick(page, text) { await page.waitForTimeout(PAUSE); await page.locator(CARD, { hasText: text }).filter({ hasText: new RegExp('^' + text.replace(/[.*+?^${}()|[\]\\$]/g, '\\$&') + '$') }).first().click({ force: true }); }
const triesAbove = (page, n) => page.waitForFunction(n => +(document.getElementById('stage').dataset.tries || 0) > n, n, { timeout: 8000 });
const texts = set => set.choices.map(c => c.text);
const wrongOf = set => set.choices.filter(c => c.text !== set.answer).map(c => c.text);
const done = (page, n = 1) => page.waitForFunction(n => { const s = JSON.parse(localStorage.getItem('iw1.sessions') || '[]').pop(); return s && s.asks.length >= n; }, n, { timeout: 15000 });
const hearing = page => page.evaluate(() => [...document.querySelectorAll('#play .hear')].map(e => e.id || e.className.split(' ').find(c => c.startsWith('ss-')) || e.className).sort());
const HEARABLE = ['coachtext', 'ss-ask', 'ss-says', 'ss-scene'];

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

/* ================= 1. FIT ================= */
for (const size of SIZES) {
  for (const it of cardItems) {
    check('fit: problem ' + it.id + ' at ' + size.join('x'), async () => {
      const t = await open(CLICK + '&item=' + index(it.id), size);
      try {
        await cardsOpen(t.page, []);
        await t.page.waitForTimeout(1100);                       // the cards have dealt in, the model's pulse is over
        const m = await t.page.evaluate(U => window.__ssMeasure(U), U);
        eq(m.bad, [], 'what does not fit');
        eq(t.errors, [], 'page errors');
      } finally { await t.close(); }
    });
  }
  check('fit: problem 3, field 1 open, field 2 open, both filled, at ' + size.join('x'), async () => {
    const t = await open(CLICK + '&item=' + index(form.id), size);
    const { page } = t;
    try {
      await cardsOpen(page, texts(F1));
      await page.waitForTimeout(1100);
      const m1 = await page.evaluate(U => window.__ssMeasure(U), U);
      eq([m1.bad, m1.now], [[], 1], 'field 1 open: what does not fit, and the lit blanks');
      await pick(page, F1.answer);
      await cardsOpen(page, texts(F2));
      await page.waitForTimeout(1100);
      const m2 = await page.evaluate(U => window.__ssMeasure(U), U);
      eq([m2.bad, m2.now], [[], 1], 'field 2 open: what does not fit, and the lit blanks');
      eq(m2.cardTops, m1.cardTops, 'the y of field 2\'s three cards (field 1\'s were there)');
      await page.waitForTimeout(PAUSE);
      await page.evaluate(() => { window.__fit = null; });
      await page.locator(CARD, { hasText: F2.answer }).first().click({ force: true });
      await page.waitForFunction(U => { if (document.querySelectorAll('#stage .ss-blank.ss-filled').length === 2) { window.__fit = window.__ssMeasure(U); return true; } return false; }, U, { polling: 'raf', timeout: 8000 });
      const m3 = await page.evaluate(() => window.__fit);
      eq([m3.bad, m3.now], [[], 0], 'both filled: what does not fit, and the lit blanks');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* ================= 2. VOICE ================= */
const ALL_CHOICES = sheet.items.flatMap(i => i.slip ? i.slip.fields.flatMap(texts) : texts(i));
const FIRST_READ = ['problem: ' + sheet.directions, "problem: Let's do it together first.", ...sheet.items.flatMap(i => ['problem: ' + i.scene, 'problem: ' + i.says])];
for (const says of ['count', 'problem', 'none']) {
  for (const plan of ['right', 'wrong1', 'wrong2', 'help']) {
    check('voice: ' + says + ' level, plan ' + plan + ': by itself only the directions, the cue, each scene line and customer line once; no choice said', async () => {
      const run = await robot(plan === 'help' ? 'hover' : 'click', plan, says === 'count' ? '' : says);
      ok(run.r, 'the robot crashed');
      ok(run.r.finished, 'the sheet did not finish: ' + JSON.stringify(run.r));
      eq(run.r.errors, [], 'page errors');
      eq(run.spoken, says === 'none' ? [] : FIRST_READ, 'what the voice said by itself');
      eq(run.said.filter(l => ALL_CHOICES.includes(l)), [], 'choices that were said or written as a line');
    });
  }
}
check('voice: lines() holds every line of the type and no choice (no sentence card, no slip choice)', async () => {
  const t = await open(CLICK);
  try {
    const got = await t.page.evaluate(async items => { const m = await import('/js/types/say-sentence.js'); return items.map(i => m.default.lines(i)); }, sheet.items);
    sheet.items.forEach((it, k) => {
      const inLines = got[k].filter(l => ALL_CHOICES.includes(l));
      eq(inLines, [], 'choice texts in lines() of problem ' + it.id);
      ok(got[k].includes(it.scene) && got[k].includes(it.says), 'lines() of problem ' + it.id + ' lacks the scene line or the customer\'s words');
    });
    eq(got[index(form.id)].includes('Now write how many.'), true, '"Now write how many." in lines() of problem 3');
  } finally { await t.close(); }
});
check('voice: the scene line, the bubble and the question are picked to hear them (counted); nothing else of the page can be', async () => {
  const t = await open(CLICK + '&item=' + index('2'));
  const { page } = t;
  try {
    const it = byId('2');
    await cardsOpen(page, texts(it));
    eq(await hearing(page), HEARABLE, 'what can be picked to hear it while the cards are open');
    for (const [sel, line] of [['.ss-scene', it.scene], ['.ss-says', it.says], ['.ss-ask', 'What do you say?']]) {
      await page.waitForTimeout(PAUSE);                                 // clicks are ignored for a moment after any pick (Start)
      await page.locator('#stage ' + sel).click({ force: true });
      await page.waitForFunction(l => (window.__heard || []).includes(l), line, { timeout: 4000 }).catch(() => {});
      ok((await page.evaluate(() => window.__heard || [])).includes(line), 'picking ' + sel + ' did not read "' + line + '"');
    }
    await pick(page, wrongOf(it)[0]);
    await triesAbove(page, 0);
    await cardsOpen(page, texts(it), 2);
    eq(await hearing(page), HEARABLE, 'what can be picked to hear it after a miss (the faded card too)');
    await pick(page, it.answer);
    await done(page);
    eq((await lastSession(page)).tts, 3, 'uses of "read aloud" in the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('voice: problem 3: nothing said between the fields, "Now write how many." written only; the slip and its cards cannot be heard', async () => {
  const t = await open(CLICK + '&item=' + index(form.id));
  const { page } = t;
  try {
    await cardsOpen(page, texts(F1));
    eq(await hearing(page), HEARABLE, 'what can be picked to hear it, field 1');
    const said = (await spoken(page)).length;
    await pick(page, F1.answer);
    await cardsOpen(page, texts(F2));
    eq((await spoken(page)).slice(said), [], 'what the voice said by itself between the fields');
    eq(await bottom(page), 'Now write how many.', 'the line at the bottom');
    eq(await hearing(page), HEARABLE, 'what can be picked to hear it, field 2');
    await pick(page, wrongOf(F2)[0]);
    await triesAbove(page, 0);
    await cardsOpen(page, texts(F2), 2);
    eq(await hearing(page), HEARABLE, 'what can be picked to hear it after a miss in field 2');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* ================= 3. FLOW ================= */
check('flow: a right pick: his bubble is empty before it and holds exactly the answer after it', async () => {
  const t = await open(CLICK + '&item=' + index('1'));
  const { page } = t;
  try {
    const it = byId('1');
    await cardsOpen(page, texts(it));
    eq(await page.locator('#stage .ss-minetext').textContent(), '', 'his bubble before the pick');
    await pick(page, it.answer);
    await page.waitForFunction(a => (document.querySelector('#stage .ss-minetext') || {}).textContent === a && document.querySelector('#stage .ss-mine.ss-filled'), it.answer, { timeout: 6000 });
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('flow: problem 3: field 1 writes "soda", the count blank is lit next, no stamp yet; field 2 writes "2", then the stamp', async () => {
  const t = await open(CLICK + '&item=' + index(form.id));
  const { page } = t;
  try {
    const stamp = () => page.evaluate(() => { const s = document.querySelector('#stamps .stamp'); return ['star', 'fixed', 'help', 'shown'].filter(c => s.classList.contains(c)); });
    await cardsOpen(page, texts(F1));
    eq(await page.locator('#stage .ss-blank .ss-btext').evaluateAll(n => n.map(e => e.textContent)), ['', ''], 'the blanks before');
    await pick(page, F1.answer);
    await cardsOpen(page, texts(F2));
    eq(await page.locator('#stage .ss-blank .ss-btext').evaluateAll(n => n.map(e => e.textContent)), [F1.answer, ''], 'the blanks after field 1');
    eq(await page.locator('#stage .ss-blank').evaluateAll(n => n.map(e => e.classList.contains('ss-now'))), [false, true], 'the lit blank after field 1');
    eq((await cardTexts(page)).sort(), texts(F2).sort(), 'the cards after field 1');
    eq([await stamp(), await page.evaluate(() => window.__fly)], [[], 0], 'the stamp of problem 3 after field 1, and stars that flew');
    await pick(page, F2.answer);
    await page.waitForFunction(() => { const s = document.querySelector('#stamps .stamp'); return s && s.classList.contains('star'); }, null, { timeout: 8000 });
    eq(await page.evaluate(() => window.__fly), 1, 'stars that flew from the right card of field 2 (the problem\'s one star, at his pick)');
    const s = await lastSession(page);
    eq(s.asks.filter(a => a.i === form.id).map(a => [a.out, a.picks]), [['first', [F1.answer]], ['first', [F2.answer]]], 'the record of problem 3');
    eq([s.first, s.answered], [1, 1], 'one score for the two fields');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('flow: a miss: the card fades in place and keeps its space, the model\'s line stays, two cards open; a second miss shows the right one', async () => {
  const t = await open(CLICK + '&item=' + index('2'));
  const { page } = t;
  try {
    const it = byId('2'), [w1, w2] = wrongOf(it);
    await cardsOpen(page, texts(it));
    const place = () => page.locator(CARD, { hasText: w1 }).evaluate(e => [e.offsetTop, e.offsetLeft, e.offsetWidth, e.offsetHeight]);      // as laid out (no animation)
    const before = await place();
    await pick(page, w1); await triesAbove(page, 0);
    await cardsOpen(page, texts(it), 2);
    eq([await page.locator(CARD, { hasText: w1 }).evaluate(e => e.classList.contains('soft')), await place()], [true, before], 'the missed card: faded, in its place, its size');
    eq(await bottom(page), 'Look at the price tag. Say the price.', 'the line at the bottom after a miss');
    await pick(page, w2); await triesAbove(page, 1);
    await page.waitForSelector(CARD + '.show[data-armed]', { timeout: 8000 });
    eq([await page.locator(CARD + '[data-armed]').count(), await page.locator(CARD + '.show').textContent()], [1, it.answer], 'after a second miss: the one card open');
    ok(/Pick it to go on\.$/.test(await bottom(page)), 'the line at the bottom does not end "Pick it to go on.": ' + await bottom(page));
    await page.waitForTimeout(PAUSE); await page.locator(CARD + '.show').click({ force: true });
    await done(page);
    eq((await lastSession(page)).asks[0].out, 'shown', 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('flow: Do it together: only the right card is guided, his bubble is empty until his pick, no score', async () => {
  const t = await open(CLICK);
  const { page } = t;
  try {
    const it = sheet.items[0];
    await page.waitForSelector(CARD + '.guide[data-armed]', { timeout: 20000 });
    eq([await page.locator(CARD + '.guide').count(), await page.locator(CARD + '.guide').textContent()], [1, it.answer], 'the guided card');
    eq(await page.locator('#stage .ss-minetext').textContent(), '', 'his bubble before his pick');
    await pick(page, it.answer);
    await page.waitForFunction(id => !!document.querySelector('#stage .ss-scene') && document.querySelector('#stage .ss-scene').textContent !== id, it.scene, { timeout: 10000 });
    eq(await page.evaluate(() => (JSON.parse(localStorage.getItem('iw1.sessions') || '[]').pop() || { asks: [] }).asks.length), 0, 'scores written for Do it together');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});
check('flow: a skip at field 1 of problem 3 skips field 2 too: two skipped responses, one score, then problem 4', async () => {
  const t = await open(CLICK + '&item=' + index('2'));             // one answer first: a sheet left with no answer leaves no record
  const { page } = t;
  try {
    await cardsOpen(page, texts(byId('2')));
    await pick(page, byId('2').answer);
    await cardsOpen(page, texts(F1));
    await page.evaluate(async () => { const m = await import('/js/engine/runner.js'); m.skipNow(); });
    await page.waitForFunction(s => (document.querySelector('#stage .ss-scene') || {}).textContent === s, byId('4').scene, { timeout: 10000 });
    const s = await lastSession(page);
    eq([s.asks.filter(a => a.i === form.id).map(a => a.out), s.skipped, s.answered], [['skip', 'skip'], 1, 2], 'the record of problem 3 (and problem 2 before it)');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* ================= 4. RECORD ================= */
const KINDS = s => (s.kinds || []).map(k => k.name + ' ' + k.first + '/' + k.scored);
check('record: all right: 4 first, the goal met, the kinds 1/1, 2/2, 1/1, 5 responses (problem 3 twice)', async () => {
  const run = await robot('click', 'right');
  ok(run.r && run.r.finished && run.s, 'the robot did not finish: ' + JSON.stringify(run.r));
  eq([run.s.first, run.s.scored, run.s.asks.length, run.s.asks.map(a => a.i)], [4, 4, 5, ['1', '2', '3', '3', '4']], 'the record');
  ok(run.s.first >= Math.ceil(run.s.scored * sheet.goalPct / 100), 'the goal is not met');
  eq(KINDS(run.s), ['Greeting and goodbye 1/1', 'Answering a question 2/2', 'Order slip 1/1'], 'the kinds');
});
check('record: wrong first picks carry their names; the missed list names the slip\'s field', async () => {
  const run = await robot('click', 'wrong1');
  ok(run.r && run.r.finished && run.s, 'the robot did not finish: ' + JSON.stringify(run.r));
  eq(run.s.fixed, 4, 'fixed problems');
  for (const m of run.s.missed) ok(/: picked .+ \((another moment|wrong item|wrong price|wrong number)\), then /.test(m), 'a missed line without the name of the mistake: ' + m);
  ok(run.s.missed.some(m => /^3 item: picked (chips|water) \(wrong item\), then soda$/.test(m)), 'no "3 item: picked ..." line: ' + JSON.stringify(run.s.missed));
  ok(run.s.missed.some(m => /^3 how many: picked [13] \(wrong number\), then 2$/.test(m)), 'no "3 how many: picked ..." line: ' + JSON.stringify(run.s.missed));
  eq(KINDS(run.s), ['Greeting and goodbye 0/1', 'Answering a question 0/2', 'Order slip 0/1'], 'the kinds');
});
check('record: Help then right is "with help", never a star', async () => {
  const run = await robot('hover', 'help');
  ok(run.r && run.r.finished && run.s, 'the robot did not finish: ' + JSON.stringify(run.r));
  eq([run.s.first, run.s.helped], [0, 4], 'first and with help');
});
for (const [what, plan1, plan2, want, kind] of [['field 1 wrong then right, field 2 right', 'wrong', 'right', 'fixed', 0], ['field 1 right, field 2 wrong then right', 'right', 'wrong', 'fixed', 0], ['both first try', 'right', 'right', 'first', 1]]) {
  check('record: problem 3, ' + what + ' = "' + want + '", the form kind ' + kind + '/1', async () => {
    const t = await open(CLICK + '&item=' + index(form.id));
    const { page } = t;
    try {
      for (const [f, plan] of [[F1, plan1], [F2, plan2]]) {
        await cardsOpen(page, texts(f));
        if (plan === 'wrong') { await pick(page, wrongOf(f)[0]); await triesAbove(page, 0); await cardsOpen(page, texts(f), 2); }
        await pick(page, f.answer);
      }
      await done(page, 2);
      await page.waitForFunction(() => { const s = JSON.parse(localStorage.getItem('iw1.sessions') || '[]').pop(); return s && s.answered >= 1; }, null, { timeout: 8000 });
      const s = await lastSession(page);
      eq([s.first, s.fixed, s.answered], want === 'first' ? [1, 0, 1] : [0, 1, 1], 'the one score of problem 3');
      eq((s.kinds || []).filter(k => k.name === 'Order slip').map(k => k.first + '/' + k.scored), [kind + '/1'], 'the kind Order slip');
      if (want === 'fixed') ok(s.missed.length === 1 && s.missed[0].startsWith('3 ' + (plan1 === 'wrong' ? F1.what : F2.what) + ': picked '), 'the missed list does not name the field: ' + JSON.stringify(s.missed));
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* ================= 5. ORDER ================= */
check('order: over 200 sessions the right choice of every choice set stands in each place, never three times in a row in one place', async () => {
  const SEEDS = 200, sets = sheet.items.flatMap(i => i.slip ? i.slip.fields : [i]), seen = sets.map(() => new Set()), runs = [];
  let next = 1;
  const one = async () => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
    const page = await context.newPage();
    try {
      while (next <= SEEDS) {
        const seed = next++;
        await page.goto(base + '/index.html?sheet=' + ID + '&seed=' + seed + '&test=1&hover=0');
        await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
        await page.click('#startbtn');
        const at = [];
        let last = Date.now();
        for (const st of sets) {
          await page.waitForFunction(t => { const c = [...document.querySelectorAll('#stage .ss-card')]; return c.length === 3 && c.filter(e => e.hasAttribute('data-armed')).length === 3 && t.every(x => c.some(e => e.textContent === x)); }, texts(st), { timeout: 15000 });
          const k = await page.locator(CARD).evaluateAll((n, a) => n.findIndex(e => e.textContent === a), st.answer);
          at.push(k);
          /* only the slip's first field is answered (its second field is dealt after it); every other set is left
             with the aide's skip, which is at once: the places are dealt as each set opens, whatever was picked */
          if (st !== F1) { await page.evaluate(async () => { const m = await import('/js/engine/runner.js'); m.skipNow(); }); continue; }
          await page.waitForTimeout(Math.max(0, last + 470 - Date.now()));      // clicks are ignored for 450 ms after a pick
          await page.locator(CARD).nth(k).click({ force: true });
        }
        runs.push(at); at.forEach((k, n) => seen[n].add(k));
      }
    } finally { await context.close(); }
  };
  await Promise.all(Array.from({ length: 8 }, one));
  eq(runs.length, SEEDS, 'sessions played');
  sets.forEach((st, n) => eq([...seen[n]].sort(), [0, 1, 2], 'the places of the right choice of set ' + (n + 1) + ' (' + st.answer + ')'));
  const three = runs.filter(r => r.some((k, n) => n >= 2 && r[n - 1] === k && r[n - 2] === k));
  eq(three.length, 0, 'sessions with the right choice in one place three times in a row (e.g. ' + JSON.stringify(three[0]) + ')');
});

/* ================= 6. RESTING ================= */
check('resting: field 2\'s card that comes up under the resting pointer is not picked until the pointer moves, then needs the longer hold', async () => {
  const t = await open(HOVER + '&item=' + index(form.id));
  const { page } = t;
  try {
    await cardsOpen(page, texts(F1));
    await page.waitForTimeout(PAUSE);
    const b = await page.locator(CARD, { hasText: F1.answer }).boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x - 30, y - 10); await page.mouse.move(x, y, { steps: 4 });
    await cardsOpen(page, texts(F2));                                   // field 1 picked by the hold; the pointer rests where it was
    const under = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); const c = e && e.closest('.ss-card'); return c ? c.textContent : ''; }, [x, y]);
    ok(under, 'no card of field 2 came up under the resting pointer');
    await page.waitForTimeout(DWELL * UNDER * 3);
    eq(await page.evaluate(() => [document.getElementById('stage').dataset.tries || '0', document.querySelectorAll('#stage .ss-card.yes, #stage .ss-card.no').length]), ['0', 0], 'a pick while the pointer only rested');
    const t0 = await page.evaluate(() => performance.now());
    await page.mouse.move(x + 12, y, { steps: 2 });                       // a toe that shifts where it rests: still on the same card
    await page.waitForFunction(() => document.querySelector('#stage .ss-card.yes, #stage .ss-card.no'), null, { timeout: 6000 });
    const ms = (await page.evaluate(() => performance.now())) - t0;
    const picked = await page.evaluate(() => document.querySelector('#stage .ss-card.yes, #stage .ss-card.no').textContent);
    eq(picked, under, 'the card that was picked');
    ok(ms >= DWELL * UNDER - 60, 'the card under the pointer was picked after ' + Math.round(ms) + ' ms: the longer hold is ' + DWELL * UNDER + ' ms');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* ================= the robot plays the whole sheet ================= */
for (const [how, plan] of [['hover', 'right'], ['hover', 'wrong1'], ['click', 'mash']]) {
  check('robot: ' + how + ' ' + plan + ' plays the whole sheet', async () => {
    const run = await robot(how, plan);
    ok(run.r, 'the robot crashed');
    ok(run.r.finished, 'the sheet did not finish: ' + JSON.stringify(run.r));
    eq(run.r.errors, [], 'page errors');
    eq(run.r.stray, [], 'lines the voice said by itself that are neither the problem nor a count');
    if (plan === 'right') eq(run.r.score, '4/4', 'the score');
  });
}

let failed = 0;
const report = (name, err) => { if (err) failed++; console.log((err ? 'FAIL ' : 'ok   ') + name + (err ? '\n       ' + String(err.message || err).split('\n').join('\n       ') : '')); };
const mine = c => c.fn().then(() => report(c.name), e => report(c.name, e));
const slow = checks.filter(c => /^(voice: \w+ level|robot|record: (all|wrong|Help))/.test(c.name)), others = checks.filter(c => !slow.includes(c));
let nx = 0;
await Promise.all(Array.from({ length: Math.min(4, slow.length) }, async () => { while (nx < slow.length) await mine(slow[nx++]); }));
for (const c of others) await mine(c);

console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of What Do You Say at Mata Mart?' + (broken ? '  [BROKEN COPY: ' + broken + ']' : ''));
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
srv.close();
process.exit(failed ? 1 : 0);
