/* THE WORD BANK SHEETS (sheet type word-bank: N2Y / Unique vocabulary and sentence frames), checked in a real browser
   (Playwright + Chromium), and the converter that makes them (tools/n2y_to_wordbank.mjs).

     node tests/word-bank.mjs                    everything
     node tests/word-bank.mjs --only fit         only the checks whose name has "fit" in it

   What must be true:
   1. THE CONVERTER, run on the chapter's frames config (tests/fixtures/n2y-hpp3-frames.json), gives exactly the two
      committed sheet files, and handles the cases a later chapter will bring: a blank at the start (a capital
      letter) or in the middle, a two-word answer, an apostrophe, banks of 3, 4 and 5 words, two words of one bank
      with the same first letter (the cue of those items is "look"), and it refuses what it cannot make.
   2. BOTH SHEETS play to the end, by click and by hover, right, wrong once, wrong twice, help and mash; the voice
      says nothing by itself but the problem (the robot's "stray" list is empty).
   3. DO IT TOGETHER opens unsolved: the blank empty, no card blinking, the pointer off; the first letter and the
      blinking card come only after the line was said; one cue line is written.
   4. A WRONG PICK, THEN THE RIGHT ONE: the first letter of the answer stands in the blank ("a" with a line after
      it, never the bare letter), the cue at the bottom names it, the second pick fills the blank: "fixed".
   5. A WORD BANK WORD IS NEVER SAID on a question screen (the speech layer is watched): not by itself, not on a
      hold, not on a pick. A bank card is never armed to hear it.
   6. LOOK FIRST: nothing is said of the words until he taps or holds a card; then only that card's word.
   7. SCORING: 7 scored problems; 6 first-try stars is the goal and the party, 5 is the calm ending.
   8. THE FIT at 1180x820, 1024x768, 820x1180, 1180x720 and 768x924: nothing off the screen, nothing overlaps (the
      top strip, the picture, the line, the bank, Help, the bottom line), every target at least 64 px high, every
      word whole, and the line keeps its number of lines when the blank shows the cue and when it is filled.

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
const PAUSE = 520;

const checks = [];
const check = (name, fn) => { if (!only || name.includes(only)) checks.push({ name, fn }); };

/* ---------- 1. THE CONVERTER ---------- */
const FIXTURE = path.join(root, 'tests', 'fixtures', 'n2y-hpp3-frames.json');
const CH3 = { prefix: 'hpp3', strand: 'Holiday Pen Pals 3', codes: ['N0001', 'N0002'], form: 'PP3', created: '2026-12-11', interactive: '2026-12-11',
  unit: 'Holiday Pen Pals', chapter: 3, study: 'hear', vocabOrder: ['air show', 'pilot', 'parade', 'flag', 'grasslands', 'sailing', 'ocean', 'donut', 'cricket'] };
const conv = () => import('../tools/n2y_to_wordbank.mjs');
const config = () => JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const throws = (fn, re, what) => { let e = null; try { fn(); } catch (x) { e = x; } ok(e, what + ': no refusal'); ok(re.test(e.message), what + ': the refusal says "' + e.message + '"'); };

check('converter: the chapter 3 config gives exactly the two committed sheet files', async () => {
  const { convert } = await conv();
  const out = convert(config(), CH3);
  eq(out.sheets.map(s => s.id), [WORDS, SENT], 'the sheets');
  for (const s of out.sheets) eq(JSON.stringify(s, null, 1) + '\n', fs.readFileSync(path.join(root, 'content', 'sheets', s.id + '.json'), 'utf8'), 'the file ' + s.id + '.json');
  ok(out.copies.length >= 31, 'the picture copy list has ' + out.copies.length + ' pictures');
  for (const c of out.copies) ok(fs.existsSync(path.join(root, 'assets', 'pictures', c.name + '.png')), 'picture ' + c.name + ' is not in assets/pictures');
  ok(out.report.some(l => /parade.*What is this\?.*This is the ___\./.test(l)), 'the report lists every Words item for a person to confirm');
});

check('converter: the command line writes the same files', async () => {
  const dir = path.join(tmp, 'cli');
  const r = spawnSync(process.execPath, ['tools/n2y_to_wordbank.mjs', '--frames', FIXTURE, '--prefix', 'hpp3', '--strand', 'Holiday Pen Pals 3', '--codes', 'N0001,N0002',
    '--form', 'PP3', '--created', '2026-12-11', '--interactive', '2026-12-11', '--unit', 'Holiday Pen Pals', '--chapter', '3', '--study', 'hear',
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
  eq([it('B3').frame, it('A2').frame, it('B1').frame], ['A ___ flies the plane.', 'Javan likes ___ on the water.', "Javan's family eats a ___."], 'the frames');
  eq(it('B1').syms["javan's"], 'hpp3-sym-javan', 'the apostrophe word keeps its symbol');
  eq(it('B2').answer, 'air show', 'a two-word answer');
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
const WATCH = () => {
  window.__lines = []; window.__log = [];
  let last = '';
  new MutationObserver(() => {
    const c = document.getElementById('coachtext'), text = c ? c.textContent : '';
    if (text !== last) { last = text; if (text) window.__lines.push(text); }
    const b = document.querySelector('#stage .wb-q > .wb-frame .wb-blank');
    if (b) {
      const st = { inBlank: (b.querySelector('.wb-in') || {}).textContent || '', guide: document.querySelectorAll('#stage .wb-word.guide').length,
        ghost: !!(document.getElementById('ghost') || { classList: { contains: () => false } }).classList.contains('on'), said: (window.__spoken || []).length,
        look: !!document.querySelector('#stage .wb-pic.wb-look') };
      const prev = window.__log[window.__log.length - 1];
      if (!prev || JSON.stringify(prev) !== JSON.stringify(st)) window.__log.push(st);
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
};
const lines = page => page.evaluate(() => (window.__lines || []).slice());
const spoken = page => page.evaluate(() => (window.__spoken || []).slice());
const heard = page => page.evaluate(() => (window.__heard || []).slice());
const bottom = page => page.evaluate(() => (document.getElementById('coachtext') || {}).textContent || '');
const lastSession = page => page.evaluate(() => { const all = JSON.parse(localStorage.getItem('iw1.sessions') || '[]'); return all[all.length - 1] || null; });

const browser = await chromium.launch();
async function open(id, query, size) {
  const context = await browser.newContext({ viewport: size || { width: 1180, height: 820 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(WATCH);
  await page.goto(base + '/index.html?sheet=' + id + '&seed=7&test=1&' + query);
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('iw1.sessions')) localStorage.removeItem(k); });
  await page.waitForSelector('#startbtn[data-armed]', { timeout: 15000 });
  await page.click('#startbtn');
  await page.waitForSelector('#open', { state: 'hidden', timeout: 5000 }).catch(() => {});
  await page.mouse.move(4, 300, { steps: 2 });
  return { page, errors, close: () => context.close() };
}
const CLICK = 'hover=0&dwell=350', HOVER = 'hover=1&dwell=350';
const CARD = '#stage .wb-bank .wb-word';
const IN = '#stage .wb-q > .wb-frame .wb-in';          // the blank of the line (not of the hidden lines that set the letter size)
const cardsOpen = page => page.waitForSelector(CARD + '[data-armed]', { timeout: 20000 });
const clickCard = async (page, word) => { await page.waitForTimeout(PAUSE); await page.locator(CARD, { hasText: new RegExp('^\\s*' + word + '\\s*$') }).first().click({ force: true }); };
const triesAbove = (page, n) => page.waitForFunction(n => +(document.getElementById('stage').dataset.tries || 0) > n, n, { timeout: 6000 });
const index = (s, id) => s.items.findIndex(i => i.id === id);
const done = page => page.waitForFunction(() => JSON.parse(localStorage.getItem('iw1.sessions') || '[]').some(s => s.done), null, { timeout: 20000 });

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
const bankWords = s => new Set(s.parts.flatMap(p => p.bank).map(w => w.toLowerCase()));
for (const id of [WORDS, SENT]) {
  for (const [how, plan] of [['click', 'right'], ['hover', 'right'], ['click', 'wrong1'], ['hover', 'wrong1'], ['click', 'wrong2'], ['click', 'help'], ['click', 'mash']]) {
    check('robot: ' + id + ' ' + how + ' ' + plan + ' plays to the end; no bank word is ever said', async () => {
      const s = readSheet(id);
      const { r, said } = await robot(id, how, plan);
      ok(r, 'the robot crashed');
      ok(r.finished, 'the sheet did not finish: ' + JSON.stringify(r));
      eq(r.errors, [], 'page errors');
      eq(r.stray, [], 'lines the voice said by itself that are neither the problem nor a count');
      const words = bankWords(s);
      eq(said.filter(l => words.has(l.replace(/^[^:]*: /, '').toLowerCase().replace(/\.$/, ''))), [], 'a bank word was said');
      if (plan === 'right') eq([r.score, r.pct], ['7/7', 100], 'the score');
      if (plan === 'wrong1') eq([r.score, r.fixed], ['0/7', 7], 'every problem fixed');
      if (plan === 'wrong2') eq([r.score, r.shown], ['0/7', 7], 'every answer shown');
      if (plan === 'help') eq([r.score, r.helped], ['0/7', 7], 'every problem with help');
    });
  }
}

/* ---------- 3. DO IT TOGETHER ---------- */
for (const id of [SENT, WORDS]) {
  check('together: ' + id + ' Do it together opens unsolved; the letter and the blinking card come after the line; one cue line', async () => {
    const s = readSheet(id), it = s.items.find(i => i.guided);
    const t = await open(id, CLICK + '&item=' + index(s, it.id));
    const { page } = t;
    try {
      await cardsOpen(page);
      await page.waitForTimeout(200);
      const log = await page.evaluate(() => window.__log.slice());
      eq([log[0].inBlank, log[0].guide, log[0].ghost, log[0].look], ['', 0, false, false], 'the screen as it opens');
      const firstCue = log.findIndex(x => x.inBlank !== '');
      ok(firstCue > 0, 'the first letter never showed');
      const said = await spoken(page);
      const line = it.ask || it.frame.replace('___', 'blank');
      const at = said.findIndex(l => l === 'problem: ' + line);
      ok(at >= 0, 'the problem\'s line was not said: ' + JSON.stringify(said));
      ok(log[firstCue].said > at, 'the first letter showed before the line was said');
      ok(log.findIndex(x => x.guide > 0) >= firstCue, 'a card blinked before the first letter showed');
      eq(await page.locator(CARD + '.guide').count(), 1, 'cards that blink');
      eq((await page.locator(CARD + '.guide').textContent()).trim(), it.answer, 'the card that blinks');
      ok(await page.evaluate(() => document.getElementById('ghost').classList.contains('on')), 'the pointer is not showing');
      const cue = await bottom(page);
      ok(/^The (word|answer) starts with [a-z]\.$|^Look at the picture\. Read each word\.$/.test(cue), 'the cue line: ' + cue);
      eq((await lines(page)).filter(l => /starts with|Look at the picture/.test(l)).length, 1, 'cue lines written');
      await clickCard(page, it.answer);
      await page.waitForFunction(() => document.querySelector('#stage .wb-blank.wb-fill'), null, { timeout: 5000 });
      eq(t.errors, [], 'page errors');
    } finally { await t.close(); }
  });
}

/* ---------- 4. A WRONG PICK, THEN THE RIGHT ONE ---------- */
check('wrong then right: the first letter with a line after it, the cue names it, the right pick fills the blank: fixed', async () => {
  const s = readSheet(SENT), it = s.items.find(i => i.id === 'B2');               // "Javan goes to the ___." air show: two words, "a"
  const t = await open(SENT, CLICK + '&item=' + index(s, it.id));
  const { page } = t;
  try {
    await cardsOpen(page);
    eq(await page.locator(IN).textContent(), '', 'the blank before a pick');
    await clickCard(page, 'flag');
    await triesAbove(page, 0);
    await page.waitForFunction(() => document.querySelector('#stage .wb-bank .wb-word[data-armed]'), null, { timeout: 8000 });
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
  const s = readSheet(SENT), it = s.items.find(i => i.id === 'B3');               // "A ___ flies the plane." pilot
  const t = await open(SENT, CLICK + '&item=' + index(s, it.id));
  const { page } = t;
  try {
    await cardsOpen(page);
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

/* ---------- 5. BANK WORDS ARE NEVER SAID ---------- */
check('never said: a hold and a click on a bank card are picks; no card is armed to hear it; nothing of the bank is said', async () => {
  const s = readSheet(WORDS), it = s.items.find(i => i.id === 'A1');
  const t = await open(WORDS, HOVER + '&item=' + index(s, it.id));
  const { page } = t;
  try {
    await cardsOpen(page);
    eq(await page.locator(CARD + '.hear').count(), 0, 'bank cards armed to hear');
    eq(await page.locator(CARD + ' .wb-spk').count(), 0, 'bank cards with a speaker sign');
    const wrong = s.parts[0].bank.find(w => w !== it.answer);
    const box = await page.locator(CARD, { hasText: wrong }).first().boundingBox();
    await page.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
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

/* ---------- 6. LOOK FIRST ---------- */
check('look first: nothing of the words is said by itself; a card is read only when he taps or holds it', async () => {
  const s = readSheet(WORDS);
  ok(s.items[0].kind === 'study' && s.study === 'hear', 'the Words sheet opens on Look first, with hearing on');
  const t = await open(WORDS, HOVER + '&item=0');
  const { page } = t;
  try {
    await page.waitForSelector('#stage .wb-go[data-armed]', { timeout: 20000 });
    await page.waitForTimeout(600);
    const words = bankWords(s);
    const said0 = await spoken(page);
    eq(said0.filter(l => words.has(l.replace(/^[^:]*: /, '').toLowerCase())), [], 'words said by themselves');
    eq(said0.filter(l => /^problem: /.test(l)), ['problem: ' + s.directions, 'problem: ' + s.studyLine], 'what the voice said by itself');
    eq(await page.locator('#stage .wb-card').count(), s.parts[0].bank.length, 'study cards');
    eq(await page.locator('#stage .wb-card .wb-spk').count(), s.parts[0].bank.length, 'speaker signs');
    eq(await heard(page), [], 'read before any tap');
    const cards = page.locator('#stage .wb-card');
    const w0 = (await cards.nth(0).locator('.wb-cw').textContent()).trim();
    await cards.nth(0).click();
    await page.waitForTimeout(150);
    eq(await heard(page), [w0], 'a click reads that card');
    const w1 = (await cards.nth(1).locator('.wb-cw').textContent()).trim();
    const b = await cards.nth(1).boundingBox();
    await page.mouse.move(b.x + b.width / 2 - 30, b.y + b.height / 2); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
    await page.waitForTimeout(1200);
    eq(await heard(page), [w0, w1], 'a hold reads that card');
    await page.mouse.move(4, 300, { steps: 3 });
    eq((await spoken(page)).filter(l => /^picked: /.test(l)), ['picked: ' + w0, 'picked: ' + w1], 'everything said of the words was picked');
    await page.waitForTimeout(PAUSE);
    await page.locator('#stage .wb-go').click({ force: true });
    await page.waitForSelector(CARD, { timeout: 10000 });
    eq(await page.evaluate(() => document.getElementById('helpbtn').hidden), true, 'Help on Look first');
    eq(t.errors, [], 'page errors');
  } finally { await t.close(); }
});

check('look first: with study "silent" the cards are shown and never read; the type reads no card it is not handed', async () => {
  const { default: T } = await import('../js/types/word-bank.js');
  const s = readSheet(WORDS);
  const st = s.items.find(i => i.kind === 'study');
  ok(T.lines(st, s).includes(s.parts[0].bank[0]), 'with "hear" the words are lines of the study screen');
  ok(!T.lines(st, Object.assign({}, s, { study: 'silent' })).some(l => s.parts[0].bank.includes(l)), 'with "silent" no word is a line');
  for (const it of s.items.filter(i => i.kind !== 'study')) ok(!T.lines(it, s).some(l => bankWords(s).has(l.toLowerCase())), 'problem ' + it.id + ' lists a bank word as a line');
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
      const scored = await page.evaluate(() => !document.getElementById('together') || document.getElementById('together').hidden);
      const isStudy = await page.locator('#stage .wb-go').count();
      let target = okT;
      if (scored && !isStudy && wrongs < wrongN && tries === 0 && await bad.count()) { target = bad.first(); wrongs++; }
      await target.click({ force: true, timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(480);
    }
    await page.waitForSelector('#result:not([hidden])', { timeout: 5000 });
    await page.waitForTimeout(300);
    const cls = await page.evaluate(() => (document.querySelector('#result main') || document.querySelector('#result .result') || {}).className || '');
    return { s: await lastSession(page), cls, errors: t.errors };
  } finally { await t.close(); }
}
for (const id of [WORDS, SENT]) {
  check('scoring: ' + id + ' 6 of 7 is the goal and the party; 5 of 7 is the calm ending; Look first and Do it together have no score', async () => {
    const six = await play(id, 1), five = await play(id, 2);
    eq([six.s.scored, six.s.first, six.s.done], [7, 6, true], 'one miss');
    ok(/\bmet\b/.test(six.cls), 'the end page at 6 of 7 is not the goal page: ' + six.cls);
    eq([five.s.scored, five.s.first], [7, 5], 'two misses');
    ok(!/\bmet\b/.test(five.cls), 'the end page at 5 of 7 is the goal page: ' + five.cls);
    eq(six.s.asks.length >= 7 && six.s.asks.every(a => !/look|t$/i.test(a.i)), true, 'only scored problems are in the record');
    eq([...six.errors, ...five.errors], [], 'page errors');
  });
}

/* ---------- 8. THE FIT ---------- */
const SIZES = [[1180, 820], [1024, 768], [820, 1180], [1180, 720], [768, 924]];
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
          if (it.kind === 'study') await page.waitForSelector('#stage .wb-go[data-armed]', { timeout: 20000 });
          else await cardsOpen(page);
          await page.waitForTimeout(500);
          for (const x of await page.evaluate(MEASURE)) bad.push(it.id + ' open: ' + x);
          if (it.kind !== 'study') {
            const l = await page.evaluate(LINES);
            if (l.empty !== l.cue || l.empty !== l.filled) bad.push(it.id + ': the line has ' + l.empty + ' line(s) empty, ' + l.cue + ' with the cue, ' + l.filled + ' filled');
            if (!it.guided && k === s.items.findIndex(i => !i.guided && i.kind !== 'study')) {       // the busiest screen: after a miss, with the cue and Help
              const wrong = s.parts[it.part || 0].bank.find(x => x !== it.answer);
              await clickCard(page, wrong); await triesAbove(page, 0);
              await page.waitForFunction(() => document.querySelector('#stage .wb-bank .wb-word[data-armed]'), null, { timeout: 8000 });
              await page.waitForTimeout(300);
              for (const x of await page.evaluate(MEASURE)) bad.push(it.id + ' after a miss: ' + x);
            }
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
