/* THE WORD BANK SHEETS (sheet type word-bank: N2Y / Unique vocabulary and sentence frames), checked in a real browser
   (Playwright + Chromium), and the converter that makes them (tools/n2y_to_wordbank.mjs).

     node tests/word-bank.mjs                    everything
     node tests/word-bank.mjs --only fit         only the checks whose name has "fit" in it

   What must be true (the flow of 12/11/2026: no example, tap the sentence first, right is instant, a wrong pick
   pauses the page under a gray film):
   1. THE CONVERTER, run on the chapter's frames config (tests/fixtures/n2y-hpp3-frames.json) with its defaults (no
      Do it together, no Look first), gives exactly the two committed sheet files: 9 scored problems each, goal 80%
      (8 of 9), snappy. It still makes Do it together (--together first) and Look first (--study hear / silent) when
      asked, and handles the cases a later chapter will bring: a blank at the start (a capital letter) or in the
      middle, a two-word answer, an apostrophe, banks of 3, 4 and 5 words, two words of one bank with the same first
      letter (the cue of those items is "look"), and it refuses what it cannot make.
   2. BOTH SHEETS play to the end, by click and by hover, right, wrong once, wrong twice, help and mash; the voice
      says nothing by itself, and what it says when he taps the sentence is that problem's own line, once.
   3. TAP THE SENTENCE FIRST: the line pulses; the bank cards look like cards but wait (not armed, a tap on one is no
      pick); nothing is said. His tap on the line reads it once and opens the cards at once (no timed lockout). A
      later tap on the line reads it again, as a line he picked to hear.
   4. RIGHT IS INSTANT: the card turns green and the blank fills at once, the line at the bottom does not hold the
      page, and the next question is on the screen within a second.
   5. A WRONG PICK: the gray film over the page for 1.1 s (taps on it bump it and do nothing else), then it is gone;
      the first letter of the answer stands in the blank ("a" with a line after it, never the bare letter), the cue
      at the bottom names it, the second pick fills the blank: "fixed".
   6. A WORD BANK WORD IS NEVER SAID on a question screen (the speech layer is watched): not by itself, not on a
      hold, not on a pick. A bank card is never armed to hear it. Look first (an option) reads a card only on his
      tap or hold.
   7. SCORING: 9 scored problems; 8 first-try stars is the goal and the party, 7 is the calm ending.
   8. THE FIT at 1180x820, 1024x768, 820x1180, 1180x720, 768x924 and 1366x1024: nothing off the screen, nothing
      overlaps (the top strip, the picture, the line, the bank, Help, the bottom line), every target at least 64 px
      high, every word whole, and the line keeps its number of lines when the blank shows the cue and when it is filled.

   It starts its own web server on a free port unless --base is given. Exit code 1 when a check fails. */

import { spawn, spawnSync } from 'node:child_process';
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
let base = arg('base', ''), srv = null;
if (!base) { srv = await serve(root); base = 'http://127.0.0.1:' + srv.address().port; }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-wordbank-'));
const WORDS = 'N0001-PP3', SENT = 'N0002-PP3';
const readSheet = id => JSON.parse(fs.readFileSync(path.join(root, 'content', 'sheets', id + '.json'), 'utf8'));
const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(what + '\n         expected ' + JSON.stringify(want) + '\n         got      ' + JSON.stringify(got)); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };
const PAUSE = 520;              // the page ignores clicks for 450 ms after a pick (engine/access.js, DEAF)
const PENALTY_MS = 1100;        // runner.js: the gray film after a wrong pick on a snappy sheet

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

/* ---------- 1. THE CONVERTER ---------- */
const FIXTURE = path.join(root, 'tests', 'fixtures', 'n2y-hpp3-frames.json');
const CH3 = { prefix: 'hpp3', strand: 'Holiday Pen Pals 3', codes: ['N0001', 'N0002'], form: 'PP3', created: '2026-12-11', interactive: '2026-12-11',
  unit: 'Holiday Pen Pals', chapter: 3, vocabOrder: ['air show', 'pilot', 'parade', 'flag', 'grasslands', 'sailing', 'ocean', 'donut', 'cricket'] };
const conv = () => import('../tools/n2y_to_wordbank.mjs');
const config = () => JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const throws = (fn, re, what) => { let e = null; try { fn(); } catch (x) { e = x; } ok(e, what + ': no refusal'); ok(re.test(e.message), what + ': the refusal says "' + e.message + '"'); };

check('converter: the chapter 3 config with the defaults gives exactly the two committed sheet files', async () => {
  const { convert } = await conv();
  const out = convert(config(), CH3);
  eq(out.sheets.map(s => s.id), [WORDS, SENT], 'the sheets');
  for (const s of out.sheets) eq(JSON.stringify(s, null, 1) + '\n', fs.readFileSync(path.join(root, 'content', 'sheets', s.id + '.json'), 'utf8'), 'the file ' + s.id + '.json');
  ok(out.copies.length >= 31, 'the picture copy list has ' + out.copies.length + ' pictures');
  for (const c of out.copies) ok(fs.existsSync(path.join(root, 'assets', 'pictures', c.name + '.png')), 'picture ' + c.name + ' is not in assets/pictures');
  ok(out.report.some(l => /parade.*What is this\?.*This is the ___\./.test(l)), 'the report lists every Words item for a person to confirm');
});

check('converter: the defaults are no Do it together, no Look first, 9 scored problems, goal 80% (8 of 9), snappy', async () => {
  const { goalOf } = await import('../js/engine/store.js');
  for (const id of [WORDS, SENT]) {
    const s = readSheet(id);
    eq(s.items.filter(i => i.guided || i.kind === 'study' || i.scored === false).map(i => i.id), [], id + ': items that are not scored');
    eq([s.items.length, s.goalPct, s.snappy, goalOf({ scored: s.items.length, goalPct: s.goalPct })], [9, 80, true, 8], id + ': problems, goal %, snappy, goal');
    ok(!s.studyLine, id + ': a Look first line');
  }
  eq(readSheet(WORDS).study, 'off', 'the Words sheet\'s study');
});

check('converter: --together first and --study hear / silent still make Do it together and Look first', async () => {
  const { convert } = await conv();
  const out = convert(config(), Object.assign({}, CH3, { together: 'first', study: 'hear' }));
  const [w, s] = out.sheets;
  eq(s.items.filter(i => i.guided).map(i => [i.id, i.label]), [['At', 'Do it together'], ['Bt', 'Do it together']], 'Sentences: Do it together of each part');
  eq(w.items.filter(i => i.kind === 'study').map(i => [i.id, i.part, i.scored]), [['Alook', 0, false], ['Blook', 1, false]], 'Words: Look first of each part');
  eq(w.items.filter(i => i.guided).length, 2, 'Words: Do it together of each part');
  eq([w.study, w.studyLine], ['hear', 'Look first. Read each word.'], 'Words: the study');
  for (const p of [0, 1]) ok(w.items.find(i => i.guided && i.part === p).answer !== s.items.find(i => i.guided && i.part === p).answer, 'part ' + p + ': the two sheets\' Do it together have the same word');
  eq(convert(config(), Object.assign({}, CH3, { study: 'silent' })).sheets[0].study, 'silent', 'study silent');
  throws(() => convert(config(), Object.assign({}, CH3, { study: 'loud' })), /study/, 'a study that does not exist');
});

check('converter: the command line writes the same files', async () => {
  const dir = path.join(tmp, 'cli');
  const r = spawnSync(process.execPath, ['tools/n2y_to_wordbank.mjs', '--frames', FIXTURE, '--prefix', 'hpp3', '--strand', 'Holiday Pen Pals 3', '--codes', 'N0001,N0002',
    '--form', 'PP3', '--created', '2026-12-11', '--interactive', '2026-12-11', '--unit', 'Holiday Pen Pals', '--chapter', '3',
    '--vocab-order', CH3.vocabOrder.join(','), '--out', dir, '--list', path.join(tmp, 'pictures.json'), '--no-files'], { cwd: root, encoding: 'utf8' });
  eq(r.status, 0, 'exit code (' + r.stderr + ')');
  for (const id of [WORDS, SENT]) eq(fs.readFileSync(path.join(dir, id + '.json'), 'utf8'), fs.readFileSync(path.join(root, 'content', 'sheets', id + '.json'), 'utf8'), id + '.json');
  eq(JSON.parse(fs.readFileSync(path.join(tmp, 'pictures.json'), 'utf8')).length, 31, 'pictures in the copy list');
  eq(fs.readdirSync(dir).sort(), [WORDS + '.json', SENT + '.json'], 'files written into the sheets folder');
});

check('converter: a blank at the start gets no capital in the data, a blank in the middle and an apostrophe are kept', async () => {
  const { convert } = await conv();
  const s = convert(config(), CH3).sheets[1];
  const it = id => s.items.find(i => i.id === id);
  eq([it('B4').frame, it('A3').frame, it('B2').frame], ['A ___ flies the plane.', 'Javan likes ___ on the water.', "Javan's family eats a ___."], 'the frames');
  eq(it('B4').answer, 'pilot', 'the answer of the line that starts with the blank\'s article');
  eq(it('B2').syms["javan's"], 'hpp3-sym-javan', 'the apostrophe word keeps its symbol');
  eq(it('B3').answer, 'air show', 'a two-word answer');
  eq(s.words['air show'].picture, 'hpp3-word-air-show', 'the file name of a two-word answer');
});

check('converter: file names and symbol keys follow one rule', async () => {
  const { slug, symKey } = await conv();
  eq([slug('air show'), slug("Javan's"), slug('  Ice--Cream! '), slug('air_show')], ['air-show', 'javans', 'ice-cream', 'air-show'], 'slug');
  eq([symKey('Javan’s'), symKey('plane.'), symKey('Why?'), symKey('Kenya,')], ["javan's", 'plane', 'why', 'kenya'], 'symKey');
});

check('converter: banks of 3, 4 and 5; two words with one first letter get the "look" cue on those items only', async () => {
  const { convert } = await conv();
  const c = config();
  c.pages[0].bank = ['ocean', 'grasslands', 'cricket'];
  c.pages[0].items = c.pages[0].items.filter(i => c.pages[0].bank.includes(i.ans));
  c.pages[1].bank.push('pencil'); c.bank_sym.pencil = 'sym/pilot.png';
  c.pages[1].items.push({ text: 'He writes with a ______.', ans: 'pencil', pic: 'pics/p2-3-pilot.png', syms: {} });
  const out = convert(c, Object.assign({}, CH3, { vocabOrder: null }));
  const s = out.sheets[1];
  eq(s.parts.map(p => p.bank.length), [3, 5], 'the bank sizes');
  eq(s.items.filter(i => i.cue === 'look').map(i => i.answer).sort(), ['pencil', 'pilot'], 'the items with the look cue');
  ok(out.report.some(l => /same first letter/.test(l)), 'the report says why');
});

check('converter: it refuses what it cannot make, and says why', async () => {
  const { convert } = await conv();
  const bad = f => { const c = config(); f(c); return () => convert(c, CH3); };
  throws(bad(c => { c.pages[0].items[1].text = 'Javan plays the game.'; }), /blank/, 'a frame with no blank');
  throws(bad(c => { c.pages[0].items[1].text = 'Javan ______ the game ______.'; }), /blank/, 'a frame with two blanks');
  throws(bad(c => { c.pages[0].items[1].ans = 'pilot'; }), /not in the bank/, 'an answer not in its bank');
  throws(bad(c => { c.pages[0].items[2].ans = 'cricket'; }), /answer of two/, 'a word that is the answer twice');
  throws(bad(c => { c.pages[0].bank.push('flag2', 'kite'); c.bank_sym.flag2 = 'sym/flag.png'; c.bank_sym.kite = 'sym/flag.png'; }), /3 to 5/, 'a bank of 7');
  throws(bad(c => { delete c.bank_sym.ocean; }), /bank_sym/, 'a bank word with no picture');
  throws(bad(c => { c.pages[0].bank[0] = 'a very long answer'; c.bank_sym['a very long answer'] = 'sym/ocean.png'; }), /two words/, 'an answer of three words');
});

check('converter: a vocabulary list alone gives the Words sheet in parts of at most 5, in page 1 order', async () => {
  const { convertVocab } = await conv();
  const words = ['run', 'jump', 'red', 'big', 'tree', 'dog', 'cat'].map(w => ({ word: w, sym: 'sym/' + w + '.png' }));
  words[0].ask = 'What is he doing?'; words[0].frame = 'He is going to ___.';
  const s = convertVocab({ title: 'Test Chapter', words }, Object.assign({}, CH3, { codes: ['N0009'] }));
  eq(s.parts.map(p => p.bank), [['run', 'jump', 'red', 'big'], ['tree', 'dog', 'cat']], 'the parts (as even as they can be, none over 5)');
  const run = s.items.find(i => i.answer === 'run');
  eq([run.ask, run.frame], ['What is he doing?', 'He is going to ___.'], 'a word given its own question and frame');
});

/* ---------- the browser ---------- */
/* in the page, from its first moment: the lines written at the bottom, the states of the blank, and the moments (ms)
   of the clicks, the gray film, the blank filling and each new question */
const WATCH = () => {
  window.__lines = []; window.__log = []; window.__ev = [];
  let last = '', film = false, q = null, fill = null;
  const ev = (k, v) => window.__ev.push({ k, v, t: performance.now() });
  addEventListener('click', e => { const w = e.target.closest && e.target.closest('.wb-word, .wb-frame, .penalty-film'); if (w) ev('click', w.textContent.trim()); }, true);
  new MutationObserver(() => {
    const c = document.getElementById('coachtext'), text = c ? c.textContent : '';
    if (text !== last) { last = text; if (text) { window.__lines.push(text); ev('line', text); } }
    const f = !!document.querySelector('#stage > .penalty-film');
    if (f !== film) { film = f; ev(f ? 'film' : 'filmgone', ''); }
    const fr = document.querySelector('#stage .wb-q > .wb-frame');
    if (fr && fr !== q) { q = fr; ev('question', fr.textContent); }
    const b = document.querySelector('#stage .wb-q > .wb-frame .wb-blank');
    const fl = b && b.classList.contains('wb-fill') ? b : null;
    if (fl !== fill) { fill = fl; if (fl) ev('filled', fl.querySelector('.wb-in').textContent); }
    if (b) {
      const st = { inBlank: (b.querySelector('.wb-in') || {}).textContent || '', said: (window.__spoken || []).length, look: !!document.querySelector('#stage .wb-pic.wb-look') };
      const prev = window.__log[window.__log.length - 1];
      if (!prev || JSON.stringify(prev) !== JSON.stringify(st)) window.__log.push(st);
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
};
const lines = page => page.evaluate(() => (window.__lines || []).slice());
const spoken = page => page.evaluate(() => (window.__spoken || []).slice());
const heard = page => page.evaluate(() => (window.__heard || []).slice());
const events = page => page.evaluate(() => (window.__ev || []).slice());
const bottom = page => page.evaluate(() => (document.getElementById('coachtext') || {}).textContent || '');
const lastSession = page => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all[all.length - 1] || null; });

const browser = await chromium.launch();
/* sheets: {id: sheet} served in place of the committed files (a converter option the committed sheets do not use) */
async function open(id, query, size, sheets) {
  const context = await browser.newContext({ viewport: size || { width: 1180, height: 820 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  for (const [sid, s] of Object.entries(sheets || {})) await page.route('**/content/sheets/' + sid + '.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(s) }));
  await page.addInitScript(WATCH);
  await page.goto(base + '/index.html?sheet=' + id + '&seed=7&' + (/(^|&)marks=1/.test(query) ? '' : 'test=1&') + query);
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('iw1.sessions')) localStorage.removeItem(k); });
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await page.waitForSelector('#open', { state: 'hidden', timeout: 5000 }).catch(() => {});
  await page.mouse.move(4, 300, { steps: 2 });
  return { page, errors, close: () => context.close() };
}
const CLICK = 'hover=0&dwell=350', HOVER = 'hover=1&dwell=350';
const REAL = 'marks=1&' + CLICK;                    // real speed (test=1 cuts every wait to 20 ms): for the checks that time the page
const CARD = '#stage .wb-bank .wb-word';
const LINE = '#stage .wb-q > .wb-frame';                // the line (not the hidden lines that set the letter size)
const IN = LINE + ' .wb-in';
const lineWaits = page => page.waitForSelector(LINE + '.wb-tapme[data-armed]', { timeout: 20000 });
const cardsOpen = page => page.waitForSelector(CARD + '[data-armed]', { timeout: 20000 });
/* tap the line (it opens the bank), then wait for the cards */
const tapLine = async page => { await lineWaits(page); await page.waitForTimeout(PAUSE); await page.locator(LINE).click({ force: true }); await cardsOpen(page); };
const cardOf = (page, word) => page.locator(CARD, { hasText: new RegExp('^\\s*' + word + '\\s*$') }).first();
const clickCard = async (page, word) => { await page.waitForTimeout(PAUSE); await cardOf(page, word).click({ force: true }); };
const triesAbove = (page, n) => page.waitForFunction(n => +(document.getElementById('stage').dataset.tries || 0) > n, n, { timeout: 6000 });
const index = (s, id) => s.items.findIndex(i => i.id === id);
const done = page => page.waitForFunction(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]').some(s => s.done), null, { timeout: 20000 });
const askedLine = it => (it.ask ? it.ask + ' ' : '') + it.frame.replace('___', 'blank');
const bankWords = s => new Set(s.parts.flatMap(p => p.bank).map(w => w.toLowerCase()));
const holdOn = async (page, loc, ms) => {
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + b.width / 2 - 24, b.y + b.height / 2); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await page.waitForTimeout(ms);
};

/* ---------- 2. BOTH SHEETS PLAY TO THE END ---------- */
function robot(id, how, plan, extra = []) {
  return new Promise(resolve => {
    const file = path.join(tmp, [id, how, plan].join('-') + '.json');
    const c = spawn(process.execPath, ['tests/robot.mjs', '--sheet', id, '--how', how, '--plan', plan, '--base', base, '--quiet', '--spoken', file, '--max', '300', '--size', '1180x820', ...extra], { cwd: root });
    let out = '';
    c.stdout.on('data', d => { out += d; });
    c.on('close', () => {
      let r = null, said = [];
      try { r = JSON.parse(out.trim().split('\n').pop()); } catch (e) { /* crashed */ }
      try { said = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* none */ }
      resolve({ r, said });
    });
  });
}
for (const id of [WORDS, SENT]) {
  for (const [how, plan] of [['click', 'right'], ['hover', 'right'], ['click', 'wrong1'], ['hover', 'wrong1'], ['click', 'wrong2'], ['click', 'help'], ['click', 'mash']]) {
    check('robot: ' + id + ' ' + how + ' ' + plan + ' plays to the end; no bank word is ever said; the voice says only the line he tapped', async () => {
      const s = readSheet(id);
      const { r, said } = await robot(id, how, plan);
      ok(r, 'the robot crashed');
      ok(r.finished, 'the sheet did not finish: ' + JSON.stringify(r));
      eq(r.errors, [], 'page errors');
      /* the robot's own "stray" list counts every line that is not "problem" or "count"; here the line he taps is
         said as "asked": that is allowed when it is a problem's own line. Anything else is stray. */
      const own = new Set(s.items.map(askedLine));
      eq(said.filter(l => !/^(problem|count): /.test(l) && !(l.startsWith('asked: ') && own.has(l.slice(7)))), [], 'lines the voice said that are neither a tapped line, the problem nor a count');
      const words = bankWords(s);
      eq(said.filter(l => words.has(l.replace(/^[^:]*: /, '').toLowerCase().replace(/\.$/, ''))), [], 'a bank word was said');
      /* each problem's line once, when he taps it; a problem of the practice round at the end is a new screen: its line once more */
      const asked = said.filter(l => l.startsWith('asked: '));
      if (plan !== 'mash') {
        eq(asked.slice(0, 9).sort(), s.items.map(i => 'asked: ' + askedLine(i)).sort(), 'the tapped lines: each problem\'s line once');
        eq(asked.length, 9 + (r.practiced || 0), 'tapped lines (9 problems and ' + (r.practiced || 0) + ' practice problems)');
      }
      if (plan === 'right') eq([r.score, r.pct], ['9/9', 100], 'the score');
      if (plan === 'wrong1') eq([r.score, r.fixed], ['0/9', 9], 'every problem fixed');
      if (plan === 'wrong2') eq([r.score, r.shown], ['0/9', 9], 'every answer shown');
      if (plan === 'help') eq([r.score, r.helped], ['0/9', 9], 'every problem with help');
    });
  }
}

/* ---------- 3. TAP THE SENTENCE FIRST ---------- */
for (const [id, itemId] of [[SENT, 'A1'], [WORDS, 'A1']]) {
  check('tap first: ' + id + ' the cards wait until he taps the line; the tap reads it once and opens them at once; a later tap reads it again', async () => {
    const s = readSheet(id), it = s.items.find(i => i.id === itemId);
    const t = await open(id, CLICK + '&item=' + index(s, it.id));
    const { page } = t;
    try {
      await lineWaits(page);
      await page.waitForTimeout(600);
      const n = s.parts[it.part || 0].bank.length;
      eq([await page.locator(CARD).count(), await page.locator(CARD + '.wb-wait').count(), await page.locator(CARD + '[data-armed]').count()], [n, n, 0], 'the cards: shown, waiting, armed');
      eq(await spoken(page), [], 'said by itself before the tap');
      eq(await bottom(page), s.directions, 'the directions, written at the bottom');
      /* a tap on a waiting card is no pick: the line bumps instead */
      const other = s.parts[it.part || 0].bank.find(w => w !== it.answer);
      await cardOf(page, other).click({ force: true });
      await page.waitForTimeout(300);
      ok(!(await page.evaluate(() => document.getElementById('stage').dataset.tries)), 'a tap on a waiting card was taken as a pick');
      eq(await page.locator(CARD + '.no').count(), 0, 'a waiting card marked wrong');
      ok(await page.locator(LINE + '.bump').count(), 'the line does not bump when a waiting card is tapped');
      eq(await spoken(page), [], 'said after a tap on a waiting card');
      /* the tap on the line */
      const t0 = await page.evaluate(() => performance.now());
      await page.locator(LINE).click({ force: true });
      await page.waitForFunction(n => document.querySelectorAll('#stage .wb-bank .wb-word[data-armed]').length === n, n, { timeout: 3000 });
      const opened = await page.evaluate(() => performance.now()) - t0;
      ok(opened < 400, 'the cards opened ' + Math.round(opened) + ' ms after the tap (no timed lockout)');
      eq([await page.locator(CARD + '.wb-wait').count(), await page.locator(LINE + '.wb-tapme').count()], [0, 0], 'cards waiting and the line pulsing after the tap');
      eq(await spoken(page), ['asked: ' + askedLine(it)], 'what the tap read');
      await page.waitForTimeout(1200);
      eq((await spoken(page)).length, 1, 'lines said after the tap (once)');
      /* a later tap reads it again: as a line he picked to hear */
      await page.locator(LINE).click({ force: true });
      await page.waitForTimeout(300);
      eq(await heard(page), [it.frame.replace('___', 'blank')], 'a second tap on the line');
      eq((await spoken(page)).filter(l => l.startsWith('asked: ')).length, 1, 'the line said as asked');
      await clickCard(page, it.answer);
      await page.waitForFunction(() => document.querySelector('#stage .wb-blank.wb-fill'), null, { timeout: 5000 });
      /* the next question waits for its own tap: nothing more is said */
      await lineWaits(page);
      await page.waitForTimeout(600);
      eq((await spoken(page)).filter(l => !l.startsWith('picked: ')), ['asked: ' + askedLine(it)], 'said up to the next question\'s tap');
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* ---------- 4. RIGHT IS INSTANT ---------- */
check('right: the card turns green and the blank fills at once; the next question is on the screen within a second', async () => {
  const s = readSheet(SENT), it = s.items[0], next = s.items[1];
  const t = await open(SENT, REAL + '&item=0');
  const { page } = t;
  try {
    await tapLine(page);
    await clickCard(page, it.answer);
    await page.waitForFunction(fr => { const f = document.querySelector('#stage .wb-q > .wb-frame'); return f && f.classList.contains('wb-tapme') && f.textContent.includes(fr); }, next.frame.split('___')[0].trim().split(' ').pop(), { timeout: 3000 });
    const ev = await events(page);
    const click = ev.filter(e => e.k === 'click' && e.v === it.answer).pop();
    ok(click, 'the click was not seen');
    const after = k => { const e = ev.find(x => x.k === k && x.t >= click.t); return e ? Math.round(e.t - click.t) : null; };
    const filled = after('filled'), q = ev.find(x => x.k === 'question' && x.t > click.t), praise = ev.find(x => x.k === 'line' && x.v === s.praise && x.t >= click.t);
    ok(filled !== null && filled < 150, 'the blank filled ' + filled + ' ms after the pick');
    ok(praise && praise.t - click.t < 150, 'the praise line came ' + (praise ? Math.round(praise.t - click.t) + ' ms' : 'never') + ' after the pick');
    ok(q && q.t - click.t < 1000, 'the next question came ' + (q ? Math.round(q.t - click.t) + ' ms' : 'never') + ' after the pick');
    ok(q.t - click.t >= 550, 'the finished sentence showed only ' + Math.round(q.t - click.t) + ' ms');
    eq(ev.filter(e => e.k === 'film').length, 0, 'a gray film after a right pick');
    const sess = await lastSession(page);
    eq([sess.asks[0].out, sess.asks[0].picks], ['first', [it.answer]], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* ---------- 5. A WRONG PICK ---------- */
check('wrong: the gray film for 1.1 s, taps on it bump it and pick nothing; then the first letter with a line after it, the cue names it, the right pick fills the blank: fixed', async () => {
  const s = readSheet(SENT), it = s.items.find(i => i.id === 'B3');               // "Javan goes to the ___." air show: two words, "a"
  const t = await open(SENT, REAL + '&item=' + index(s, it.id));
  const { page } = t;
  try {
    await tapLine(page);
    eq(await page.locator(IN).textContent(), '', 'the blank before a pick');
    await clickCard(page, 'flag');
    await page.waitForSelector('#stage > .penalty-film', { timeout: 1000 });
    ok(await page.evaluate(() => document.getElementById('stage').classList.contains('penalty')), 'the page is not gray under the film');
    eq(await page.locator(CARD + '[data-armed]').count(), 0, 'cards that can be picked under the film');
    await page.locator('#stage > .penalty-film').click({ force: true, position: { x: 40, y: 40 } });
    ok(await page.locator('#stage > .penalty-film.bump').count(), 'a tap on the film does not bump it');
    await page.waitForSelector('#stage > .penalty-film', { state: 'detached', timeout: 3000 });
    const ev = await events(page);
    const on = ev.find(e => e.k === 'film'), off = ev.find(e => e.k === 'filmgone' && e.t > on.t);
    const ms = Math.round(off.t - on.t);
    ok(ms >= PENALTY_MS - 50 && ms <= PENALTY_MS + 300, 'the film stayed ' + ms + ' ms');
    ok(!(await page.evaluate(() => document.getElementById('stage').classList.contains('penalty'))), 'the page is still gray after the film');
    await page.waitForFunction(() => document.querySelector('#stage .wb-bank .wb-word[data-armed]'), null, { timeout: 3000 });
    eq(+(await page.evaluate(() => document.getElementById('stage').dataset.tries)), 1, 'tries (the tap on the film picked nothing)');
    eq(await bottom(page), 'The answer starts with a.', 'the cue of a two-word answer');
    eq(await page.locator(IN + ' .wb-letter').textContent(), 'a', 'the letter in the blank');
    eq(await page.locator(IN + ' .wb-rule').count(), 1, 'the line after the letter');
    ok(await page.locator('#stage .wb-pic.wb-look').count() === 1, 'the picture is not framed');
    await clickCard(page, 'air show');
    await page.waitForFunction(() => document.querySelector('#stage .wb-blank.wb-fill'), null, { timeout: 5000 });
    eq(await page.locator(IN).textContent(), 'air show', 'the filled blank');
    await done(page).catch(() => {});
    const sess = await lastSession(page);
    eq([sess.asks[0].out, sess.asks[0].picks], ['fixed', ['flag', 'air show']], 'the record');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('capital: a blank that starts the line is filled with a capital, the bank card keeps its own; elsewhere no capital', async () => {
  const { fillOf } = await import('../js/types/word-bank.js');
  eq([fillOf('___ flies the plane.', 'pilot'), fillOf('A ___ flies the plane.', 'pilot'), fillOf('___ is next.', 'air show')], ['Pilot', 'pilot', 'Air show'], 'the filled words');
});

check('wrong then right: "A ___ flies the plane." shows "p" and is filled with "pilot"', async () => {
  const s = readSheet(SENT), it = s.items.find(i => i.id === 'B4');               // "A ___ flies the plane." pilot
  const t = await open(SENT, CLICK + '&item=' + index(s, it.id));
  const { page } = t;
  try {
    await tapLine(page);
    await clickCard(page, 'donut');
    await triesAbove(page, 0);
    await page.waitForFunction(() => document.querySelector('#stage .wb-bank .wb-word[data-armed]'), null, { timeout: 8000 });
    eq(await bottom(page), 'The word starts with p.', 'the cue');
    eq(await page.locator(IN + ' .wb-letter').textContent(), 'p', 'the letter in the blank (the line reads "A p___", not a new sentence)');
    await clickCard(page, 'pilot');
    await page.waitForFunction(() => document.querySelector('#stage .wb-blank.wb-fill'), null, { timeout: 5000 });
    eq(await page.locator(IN).textContent(), 'pilot', 'the filled blank');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* ---------- 6. BANK WORDS ARE NEVER SAID ---------- */
check('never said: a hold on a waiting card does nothing; a hold and a click on a bank card are picks; no card is armed to hear it; nothing of the bank is said', async () => {
  const s = readSheet(WORDS), it = s.items.find(i => i.id === 'A1');
  const t = await open(WORDS, HOVER + '&item=' + index(s, it.id));
  const { page } = t;
  try {
    await lineWaits(page);
    const wrong = s.parts[0].bank.find(w => w !== it.answer);
    await holdOn(page, cardOf(page, wrong), 1200);
    ok(!(await page.evaluate(() => document.getElementById('stage').dataset.tries)), 'a hold on a waiting card was taken as a pick');
    await page.mouse.move(4, 300, { steps: 3 });
    await holdOn(page, page.locator(LINE), 900);                                   // a hold on the line opens the bank
    await cardsOpen(page);
    await page.mouse.move(4, 300, { steps: 3 });
    eq(await page.locator(CARD + '.hear').count(), 0, 'bank cards armed to hear');
    eq(await page.locator(CARD + ' .wb-spk').count(), 0, 'bank cards with a speaker sign');
    await holdOn(page, cardOf(page, wrong), 0);
    await triesAbove(page, 0);
    await page.mouse.move(4, 300, { steps: 3 });
    await page.waitForFunction(() => document.querySelector('#stage .wb-bank .wb-word[data-armed]'), null, { timeout: 8000 });
    await clickCard(page, it.answer);
    await done(page).catch(() => {});
    const words = bankWords(s);
    const all = (await spoken(page)).concat((await heard(page)).map(h => 'heard: ' + h));
    eq(all.filter(l => words.has(l.replace(/^[^:]*: /, '').toLowerCase())), [], 'bank words said');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

/* LOOK FIRST is an option now (--study hear): the converted sheet is served in place of the committed one */
check('look first (option): nothing of the words is said by itself; a card is read only when he taps or holds it', async () => {
  const { convert } = await conv();
  const s = convert(config(), Object.assign({}, CH3, { study: 'hear' })).sheets[0];
  ok(s.items[0].kind === 'study' && s.study === 'hear', 'the Words sheet opens on Look first, with hearing on');
  const t = await open(WORDS, HOVER + '&item=0', null, { [WORDS]: s });
  const { page } = t;
  try {
    await page.waitForSelector('#stage .wb-go[data-armed]', { timeout: 20000 });
    await page.waitForTimeout(600);
    const words = bankWords(s);
    const said0 = await spoken(page);
    eq(said0.filter(l => words.has(l.replace(/^[^:]*: /, '').toLowerCase())), [], 'words said by themselves');
    eq(await page.locator('#stage .wb-card').count(), s.parts[0].bank.length, 'study cards');
    eq(await page.locator('#stage .wb-card .wb-spk').count(), s.parts[0].bank.length, 'speaker signs');
    eq(await heard(page), [], 'read before any tap');
    const cards = page.locator('#stage .wb-card');
    const w0 = (await cards.nth(0).locator('.wb-cw').textContent()).trim();
    await cards.nth(0).click();
    await page.waitForTimeout(150);
    eq(await heard(page), [w0], 'a click reads that card');
    const w1 = (await cards.nth(1).locator('.wb-cw').textContent()).trim();
    await holdOn(page, cards.nth(1), 1200);
    eq(await heard(page), [w0, w1], 'a hold reads that card');
    await page.mouse.move(4, 300, { steps: 3 });
    eq((await spoken(page)).filter(l => /^picked: /.test(l)), ['picked: ' + w0, 'picked: ' + w1], 'everything said of the words was picked');
    await page.waitForTimeout(PAUSE);
    await page.locator('#stage .wb-go').click({ force: true });
    await page.waitForSelector(CARD, { timeout: 10000 });
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('look first (option): with study "silent" the cards are never read; the type reads no card it is not handed', async () => {
  const { default: T } = await import('../js/types/word-bank.js');
  const { convert } = await conv();
  const s = convert(config(), Object.assign({}, CH3, { study: 'hear' })).sheets[0];
  const st = s.items.find(i => i.kind === 'study');
  ok(T.lines(st, s).includes(s.parts[0].bank[0]), 'with "hear" the words are lines of the study screen');
  ok(!T.lines(st, Object.assign({}, s, { study: 'silent' })).some(l => s.parts[0].bank.includes(l)), 'with "silent" no word is a line');
  for (const sh of [s, readSheet(WORDS), readSheet(SENT)]) for (const it of sh.items.filter(i => i.kind !== 'study')) ok(!T.lines(it, sh).some(l => bankWords(sh).has(l.toLowerCase())), sh.id + ' problem ' + it.id + ' lists a bank word as a line');
});

/* ---------- 7. SCORING ---------- */
async function play(id, wrongN) {
  const t = await open(id, CLICK);
  const { page } = t;
  let wrongs = 0;
  try {
    const t0 = Date.now();
    while (Date.now() - t0 < 120000) {
      if (await page.locator('#result:not([hidden])').count()) break;
      const okT = page.locator('#play [data-t="ok"][data-armed]').first(), bad = page.locator('#play [data-t="x"][data-armed]');
      if (!(await okT.count())) { await page.waitForTimeout(30); continue; }
      const tries = +(await page.evaluate(() => document.getElementById('stage').dataset.tries || 0));
      let target = okT;                                       // the line first (it is the one target while the cards wait), then a card
      if (wrongs < wrongN && tries === 0 && await bad.count()) { target = bad.first(); wrongs++; }
      await target.click({ force: true, timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(PAUSE);
    }
    await page.waitForSelector('#result:not([hidden])', { timeout: 5000 });
    await page.waitForTimeout(300);
    const cls = await page.evaluate(() => (document.querySelector('#result main') || document.querySelector('#result .result') || {}).className || '');
    return { s: await lastSession(page), cls, errors: t.errors };
  } finally { await t.close(); }
}
for (const id of [WORDS, SENT]) {
  check('scoring: ' + id + ' 8 of 9 is the goal and the party; 7 of 9 is the calm ending', async () => {
    const eight = await play(id, 1), seven = await play(id, 2);
    eq([eight.s.scored, eight.s.first, eight.s.done], [9, 8, true], 'one miss');
    ok(/\bmet\b/.test(eight.cls), 'the end page at 8 of 9 is not the goal page: ' + eight.cls);
    eq([seven.s.scored, seven.s.first, seven.s.done], [9, 7, true], 'two misses');
    ok(!/\bmet\b/.test(seven.cls), 'the end page at 7 of 9 is the goal page: ' + seven.cls);
    eq(eight.s.asks.length, 9, 'problems in the record');
    eq([...eight.errors, ...seven.errors], [], 'page errors');
  });
}

/* ---------- 8. THE FIT ---------- */
const SIZES = [[1180, 820], [1024, 768], [820, 1180], [1180, 720], [768, 924], [1366, 1024]];
const MEASURE = () => {
  const out = [], W = innerWidth, H = innerHeight;
  const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden]') ? r : null; };
  const boxes = (s, name) => [...document.querySelectorAll(s)].map(e => [name || s, vis(e)]).filter(x => x[1]);
  const all = [...boxes('#play .top .tool', 'a top button'), ...boxes('#play .top .name', 'the title'), ...boxes('#play .top .stamps', 'the stamps'), ...boxes('#play .top .score', 'the score'),
    ...boxes('#stage .wb-pic', 'the picture'), ...boxes('#stage .wb-q', 'the line card'), ...boxes('#stage .wb-bankbox', 'the bank'), ...boxes('#stage .wb-study', 'the study cards'),
    ...boxes('#stage .wb-studyhead', 'the study line'), ...boxes('#stage .wb-go', 'Go on'), ...boxes('#helpbtn', 'Help'), ...boxes('#coachtext', 'the bottom line')];
  for (const [s, r] of all) if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) out.push(s + ' is off the screen');
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
    const [n1, r1] = all[a], [n2, r2] = all[b];
    if (n1 === n2 && /top button/.test(n1)) continue;
    if (r1.left < r2.right - 1 && r2.left < r1.right - 1 && r1.top < r2.bottom - 1 && r2.top < r1.bottom - 1) out.push(n1 + ' overlaps ' + n2);
  }
  for (const [s, r] of [...boxes('#stage .wb-word', 'a bank card'), ...boxes('#stage .wb-go', 'Go on'), ...boxes('#stage .wb-card', 'a study card'), ...boxes('#helpbtn', 'Help')]) if (r.height < 64 - 0.5) out.push(s + ' is ' + Math.round(r.height) + ' px high');
  for (const e of document.querySelectorAll('#stage .wb-word span, #stage .wb-cw, #stage .wb-q > .wb-frame > .wb-w')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') out.push('a word is cut: ' + e.textContent);
  for (const e of document.querySelectorAll('#stage .wb-word')) { const t = e.querySelector('span') || e; const r = t.getBoundingClientRect(), c = e.getBoundingClientRect(); if (r.left < c.left - 1 || r.right > c.right + 1) out.push('a word does not fit its card: ' + e.textContent); }
  const q = document.querySelector('#stage .wb-q'), f = document.querySelector('#stage .wb-frame');
  if (q && f) { const a = q.getBoundingClientRect(), b = f.getBoundingClientRect(); if (b.left < a.left - 1 || b.right > a.right + 1 || b.bottom > a.bottom + 1) out.push('the line is outside its card'); }
  if (document.scrollingElement.scrollHeight > H + 1) out.push('the page scrolls');
  const pic = document.querySelector('#stage .wb-pic');
  if (pic && pic.getBoundingClientRect().height < 150) out.push('the picture is ' + Math.round(pic.getBoundingClientRect().height) + ' px');
  return out;
};
/* the number of lines of the line with the blank, in each state of the blank: empty, the cue letter, filled */
const LINES = () => {
  const n = () => new Set([...document.querySelectorAll('#stage .wb-q > .wb-frame > .wb-w')].map(e => Math.round(e.getBoundingClientRect().top))).size;
  const b = document.querySelector('#stage .wb-q > .wb-frame .wb-blank'), inn = b.querySelector('.wb-in');
  const keep = [b.className, inn.innerHTML];
  const ans = b.dataset.fill;
  const out = { empty: n() };
  inn.innerHTML = '<span class="wb-letter">' + ans[0] + '</span><i class="wb-rule"></i>'; b.classList.add('wb-cue'); out.cue = n();
  b.classList.remove('wb-cue'); inn.textContent = ans; b.classList.add('wb-fill'); out.filled = n();
  b.className = keep[0]; inn.innerHTML = keep[1];
  return out;
};
for (const [w, h] of SIZES) {
  for (const id of [WORDS, SENT]) {
    check('fit: ' + id + ' every screen at ' + w + 'x' + h + ': on the screen, no overlap, targets 64 px or more, the line keeps its lines', async () => {
      const s = readSheet(id);
      const bad = [];
      for (let k = 0; k < s.items.length; k++) {
        const it = s.items[k];
        const t = await open(id, CLICK + '&item=' + k, { width: w, height: h });
        const { page } = t;
        try {
          await lineWaits(page);
          await page.waitForTimeout(400);
          for (const x of await page.evaluate(MEASURE)) bad.push(it.id + ' before the tap: ' + x);
          await page.locator(LINE).click({ force: true });
          await cardsOpen(page);
          await page.waitForTimeout(300);
          for (const x of await page.evaluate(MEASURE)) bad.push(it.id + ' open: ' + x);
          const l = await page.evaluate(LINES);
          if (l.empty !== l.cue || l.empty !== l.filled) bad.push(it.id + ': the line has ' + l.empty + ' line(s) empty, ' + l.cue + ' with the cue, ' + l.filled + ' filled');
          if (k === 0 || it.part !== s.items[k - 1].part) {          // the busiest screen of each part: after a miss, with the cue and Help
            const wrong = s.parts[it.part || 0].bank.find(x => x !== it.answer);
            await clickCard(page, wrong); await triesAbove(page, 0);
            await page.waitForFunction(() => document.querySelector('#stage .wb-bank .wb-word[data-armed]'), null, { timeout: 8000 });
            await page.waitForTimeout(300);
            for (const x of await page.evaluate(MEASURE)) bad.push(it.id + ' after a miss: ' + x);
          }
          for (const e of t.errors) bad.push(it.id + ': ' + e);
        } finally { await t.close(); }
      }
      eq(bad, [], 'what does not fit');
    });
  }
}

let failed = 0;
const report = (name, err) => { if (err) failed++; console.log((err ? 'FAIL ' : 'ok   ') + name + (err ? '\n       ' + String(err.message || err).split('\n').join('\n       ') : '')); };
const mine = c => c.fn().then(() => report(c.name), e => report(c.name, e));
const robots = checks.filter(c => /^robot/.test(c.name)), others = checks.filter(c => !robots.includes(c));
let next = 0;
await Promise.all(Array.from({ length: Math.min(4, robots.length) }, async () => { while (next < robots.length) await mine(robots[next++]); }));
for (const c of others) await mine(c);

console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' of ' + checks.length + ' checks)' : 'RESULT: PASS') + '  ' + checks.length + ' checks of the word bank sheets');
await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (srv) srv.close();
process.exit(failed ? 1 : 0);
