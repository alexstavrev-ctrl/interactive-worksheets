/* MORNING ROUTINE (sheet type morning, R0001-A), checked in a real browser (Playwright + Chromium).

     node tests/morning.mjs
     node tests/morning.mjs --base http://127.0.0.1:8765

   What must be true:
   1. EVERY SCREEN IS COMPOSED (Alex 12/07: "those specific overlaps shouldn't really happen"). The whole sheet is
      played from its first problem, twice (every answer right at once; then a wrong pick first on every problem, so
      the way is written at the bottom and Help is there), at every size of an iPad in Safari: landscape with the
      bars showing (1180x740, 1080x730, 1024x690), landscape full screen (1180x820, 1366x1024), upright (820x1100).
      On EVERY problem, on the stop card between two pages and on the first practice problem:
        - nothing is off the screen and the page does not scroll,
        - no two of these overlap: each thing in the top bar (Home, Teacher, the title, the stamps, "N in a row",
          the score ...), the Help button, the line at the bottom, the tiny created line, the picture, each
          question card and its number,
        - nothing sticks out of its card or picture, no writing is cut,
        - every answer that can be picked is at least 64 px tall and wide, the question is at least 20 px,
        - the line at the bottom stays inside its strip, two lines at most (its room is kept: the page above
          never changes its size for it).
      And through each page:
        - THE PICTURE STAYS: it is the same picture from question to question (not drawn again), and the open
          card's place and the Next card do not move,
        - THE NEXT CARD GIVES NOTHING AWAY AND IS ONLY WORDS: it never holds the open question's answer or one of
          its cards; nothing in it can be picked, focused or heard; its words have not been said by the voice,
        - each question is read by the voice once (its own line, once),
        - A CHANGE OF SIZE in the middle of a question (Safari's bars come: 80 px less height; the iPad is turned)
          leaves the page composed, with the same picture.
      At 1024x690, the smallest of them, the weather's picture answers and the coldest-to-warmest row are named
      in the result (they are the tightest places).
   2. THE SIGN-IN CARD shows the full name saved on the device (the link's n= and l=), never "{fullname}".
   3. COLDEST TO WARMEST (Alex's card 12/07: real week, order by the high): days with the same high go in either
      order. At the first place both 71° days are right; after one is picked, only the other 71° day is right
      at the next place, and the day already in the row is wrong.
   4. NOTHING GIVES AN ANSWER AWAY: before a pick, no forecast day, date or schedule card has a mark (.mr-was or
      .mr-pulse) on the question being asked, and a question that waits shows no answer boxes.

   It starts its own web server on a free port unless --base is given. Exit code 1 when a check fails. */

import { createRequire } from 'node:module';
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
const sheet = await (await fetch(base + '/content/sheets/' + ID + '.json')).json();     // the sheet that is served (also with --base)
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };

const browser = await chromium.launch();
async function open(item, size) {
  const ctx = await browser.newContext({ viewport: size || { width: 1366, height: 1024 }, hasTouch: true });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/index.html?sheet=' + ID + '&seed=7&test=1&hover=0&item=' + item + '#n=Testname&l=Testlast');
  await p.waitForSelector('#startbtn[data-armed]'); await p.click('#startbtn');
  await p.waitForSelector('#open', { state: 'hidden' });
  await p.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 15000 });
  await p.waitForTimeout(300);
  return { p, errors, close: () => ctx.close() };
}
const pickDay = async (p, day) => { await p.click('#play button[data-k="day:' + day + '"]', { force: true }); await p.waitForTimeout(900); };
const marks = p => p.$$eval('#play [data-t]', ns => Object.fromEntries(ns.filter(n => n.dataset.k).map(n => [n.dataset.k, n.dataset.t])));

/* ---------- 1: the composition of every screen, at every size ---------- */
/* runs in the page: what is wrong with the screen as it is now (an empty list when it is composed) */
function composition() {
  const out = [], W = innerWidth, H = innerHeight;
  const vis = n => { if (!n || n.closest('[hidden]')) return false; const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return false; const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const R = n => { const r = n.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const hit = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
  const words = n => '"' + (n.textContent || '').trim().slice(0, 16) + '"';
  const name = n => (n.id ? '#' + n.id : '.' + String(n.className).split(' ')[0]);
  /* the blocks of the screen: no two may overlap, none may leave the screen */
  const blocks = [];
  const add = (n, label) => { if (vis(n)) blocks.push({ label: label || name(n), r: R(n), n }); };
  document.querySelectorAll('#play .top > *').forEach(n => add(n));
  document.querySelectorAll('#stamps > *').forEach((n, k) => add(n, 'stamp ' + (k + 1)));
  add(document.querySelector('#helpbtn')); add(document.querySelector('#coachtext')); add(document.querySelector('#made'));
  document.querySelectorAll('#stage .mr-panel, #stage .mr-lines, #stage .partstop').forEach(n => add(n));
  document.querySelectorAll('#stage .mr-q').forEach((q, k) => { add(q, 'question card ' + (k + 1)); add(q.querySelector('.mr-n'), 'the number of card ' + (k + 1)); });
  for (const b of blocks) if (b.r.l < -1 || b.r.t < -1 || b.r.r > W + 1 || b.r.b > H + 1) out.push('off the screen: ' + b.label + ' ' + words(b.n));
  for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
    const a = blocks[i], b = blocks[j];
    if (a.n.contains(b.n) || b.n.contains(a.n)) continue;
    if (hit(a.r, b.r)) out.push('overlap: ' + a.label + ' and ' + b.label);
  }
  const se = document.scrollingElement;
  if (se.scrollHeight > H + 1 || se.scrollWidth > W + 1) out.push('the page scrolls (' + se.scrollWidth + 'x' + se.scrollHeight + ' in ' + W + 'x' + H + ')');
  const st = R(document.querySelector('#stage'));
  document.querySelectorAll('#stage .mr-page, #stage .partstop').forEach(n => { const r = R(n); if (r.b > st.b + 1 || r.r > st.r + 1 || r.t < st.t - 1 || r.l < st.l - 1) out.push('the page is past its place by ' + Math.round(Math.max(r.b - st.b, r.r - st.r, st.t - r.t, st.l - r.l)) + ' px'); });
  /* nothing sticks out of its card or picture, no writing is cut (the thermometers are placed by hand: left out) */
  document.querySelectorAll('#stage .mr-q, #stage .mr-panel').forEach(box => {
    const br = R(box);
    box.querySelectorAll('*').forEach(n => {
      if (!vis(n) || n.classList.contains('mr-n') || n.closest('.mr-th, .mr-mini')) return;
      const r = R(n);
      if (r.b > br.b + 1.5 || r.r > br.r + 1.5 || r.l < br.l - 1.5 || r.t < br.t - 1.5) out.push('sticks out of ' + name(box) + ': ' + name(n) + ' ' + words(n));
      if (n.matches('.mr-card, .mr-ask, .mr-hint, .mr-date, .mr-day, .mr-act, .mr-mslot, .mr-ctext, .mr-nextask')) {
        const fs = parseFloat(getComputedStyle(n).fontSize) || 16;
        const badge = n.matches('.yes, .no, .show');                            // the engine's check or X sits on its corner, outside it
        if (!badge && (n.scrollWidth > n.clientWidth + 2 || n.scrollHeight > n.clientHeight + fs * .6)) out.push('cut: ' + name(n) + ' ' + words(n));
      }
    });
  });
  /* what can be picked is big enough; the question can be read */
  document.querySelectorAll('#stage [data-armed]:not(.hear)').forEach(n => { const r = R(n); if (r.h < 63.5 || r.w < 63.5) out.push('small answer (' + Math.round(r.w) + 'x' + Math.round(r.h) + ' px): ' + name(n) + ' ' + words(n)); });
  document.querySelectorAll('#stage .mr-q.on .mr-ask').forEach(n => { const f = parseFloat(getComputedStyle(n).fontSize); if (f < 19.5) out.push('small question (' + f.toFixed(1) + ' px)'); });
  return [...new Set(out)];
}

/* runs in the page: facts about the two cards and the picture as they are now */
function cards() {
  const R = n => { const r = n.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const q = s => document.querySelector(s);
  const next = q('#stage .mr-q.next'), open = q('#stage .mr-open'), on = q('#stage .mr-q.on'), panel = q('#stage .mr-panel'), coach = q('#coachtext'), strip = q('#play .bottom');
  const inside = (a, b) => a.l >= b.l - 1.5 && a.r <= b.r + 1.5 && a.t >= b.t - 1.5 && a.b <= b.b + 1.5;
  const first = !panel.__seen; panel.__seen = true;
  const row = q('#stage .mr-q.on .mr-order'), pics = [...document.querySelectorAll('#stage .mr-q.on .mr-pics .mr-card')];
  const cr = coach && coach.textContent ? R(coach) : null;
  return {
    next: next ? (next.querySelector('.mr-nextask') || next).textContent : null,
    last: !!next && next.classList.contains('mr-last'),
    live: next ? next.querySelectorAll('button, a, input, [tabindex], [data-armed], .hear').length + (next.getAttribute('aria-hidden') === 'true' ? 0 : 1) : -1,
    openTop: Math.round(R(open).t), openH: Math.round(R(open).h), nextTop: Math.round(R(next).t), panelTop: Math.round(R(panel).t), panelH: Math.round(R(panel).h),
    samePicture: !first,
    spoken: (window.__spoken || []).slice(),
    row: row ? { fits: inside(R(row), R(on)), w: Math.round(R(row).w), h: Math.round(R(row).h) } : null,
    pics: pics.length ? { fits: pics.every(n => inside(R(n), R(on))), w: Math.round(R(pics[0]).w), h: Math.round(R(pics[0]).h), n: pics.length } : null,
    coach: cr ? { text: coach.textContent, lines: Math.round((cr.h - 2 * parseFloat(getComputedStyle(coach).paddingTop)) / parseFloat(getComputedStyle(coach).lineHeight)), fits: inside(cr, R(strip)) } : null
  };
}
/* does this writing hold the answer of the open question, or one of its cards (as a whole word)? */
const DAY = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
const plain = t => ' ' + String(t).toLowerCase().replace(/[^a-z0-9:]+/g, ' ').trim() + ' ';
const holds = (text, it) => [String(it.answer), DAY[it.answer] || '', ...(it.kind === 'cards' ? it.choices.map(c => String(c.text)) : [])]
  .filter(w => w && !w.includes('{')).some(w => plain(text).includes(plain(w)));

const DEAF = 700;        // a click right after another pick is not taken (engine/access.js DEAF): wait it out
const SIZES = (arg("sizes", "") || "1180x740,1080x730,1024x690,1180x820,1366x1024,820x1100").split(",").map(x => x.split("x").map(Number));
const asked = p => p.waitForFunction(() => !document.querySelector('#stage').dataset.tries && document.querySelector('#stage [data-t="ok"][data-armed]'), null, { timeout: 20000 });
/* play the whole sheet at one size; miss: a wrong pick first on every problem. Gives back what was found, by place */
async function playAll(w, h, miss) {
  const { p, errors, close } = await open(0, { width: w, height: h });
  const found = [], look = async where => { for (const x of await p.evaluate(composition)) found.push(where + ': ' + x); };
  const tight = {};                                              // the tightest places, named in the result at the smallest size
  let seen = 0, at = 'the start', first = true;                  // first: the pick before this one was the Start button or "Go on"
  let place = null;                                              // where the cards of the open page stand
  try {
    for (let k = 0; k < sheet.items.length; k++) {
      const it = sheet.items[k], where = 'page ' + ((it.part || 0) + 1) + ' problem ' + it.id + (miss ? ' after a miss' : '');
      at = where;
      await asked(p); await p.waitForTimeout(first || miss ? DEAF : 520); first = false;   // 520: the cards' soft coming-in (.38 s) is over
      if (miss) {
        const bad = await p.$('#stage [data-t="x"][data-armed]');
        if (bad) {
          await bad.click({ force: true });
          await p.waitForFunction(() => document.querySelector('#stage').dataset.tries === '1' && document.querySelector('#stage [data-t="ok"][data-armed]') && !document.querySelector('#helpbtn').hidden, null, { timeout: 20000 });
          await p.waitForTimeout(DEAF);
        }
      }
      await look(where); seen++;
      /* the two cards and the picture */
      const c = await p.evaluate(cards), say = x => found.push(where + ': ' + x);
      const newPage = !k || (sheet.items[k - 1].part || 0) !== (it.part || 0);
      if (c.live) say('the Next card is not only words (' + c.live + ' things in it can be picked, focused or heard, or it is not hidden from a screen reader)');
      if (c.next == null) say('there is no Next card');
      else if (!c.last && holds(c.next, it)) say('the Next card gives the answer away: "' + c.next + '"');
      if (!miss && c.spoken.length) {
        const mine = c.spoken.filter(x => x.endsWith(': ' + it.ask)).length, due = sheet.items.slice(0, k + 1).filter(x => x.ask === it.ask).length;
        if (mine !== due) say('the question was read ' + mine + ' times by the voice, not ' + due);
        if (!c.last && c.spoken.some(x => x.endsWith(': ' + c.next))) say('the Next card\'s words were said by the voice');
      }
      if (newPage) place = c;
      else {
        if (!c.samePicture) say('the picture was drawn again');
        if (c.openTop !== place.openTop || c.openH !== place.openH || c.nextTop !== place.nextTop) say('the cards moved (open card ' + place.openTop + '+' + place.openH + ' -> ' + c.openTop + '+' + c.openH + ', Next ' + place.nextTop + ' -> ' + c.nextTop + ')');
        if (c.panelTop !== place.panelTop || c.panelH !== place.panelH) say('the picture moved');
      }
      if (c.coach && (!c.coach.fits || c.coach.lines > 2)) say('the line at the bottom does not fit its strip (' + c.coach.lines + ' lines): "' + c.coach.text + '"');
      if (c.row) { tight.row = tight.row || c.row; if (!c.row.fits) say('the coldest-to-warmest row does not fit its card'); }
      if (c.pics) { tight.pics = tight.pics || c.pics; if (!c.pics.fits) say('the picture answers do not fit their card'); }
      /* a change of size in the middle of a question: Safari's bars come (80 px less height), the iPad is turned */
      if (!miss && (k === 1 || (it.kind === 'order' && it.slot === 1))) {
        for (const [ww, hh, what] of [[w, h - 80, 'with 80 px less height'], [h, w, 'turned']]) {
          await p.setViewportSize({ width: ww, height: hh }); await p.waitForTimeout(300);
          await look(where + ', ' + what + ' (' + ww + 'x' + hh + ')'); seen++;
          const t = await p.evaluate(cards);
          if (!t.samePicture) found.push(where + ', ' + what + ': the picture was drawn again');
        }
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
        const back = await p.evaluate(cards);
        if (back.openTop !== c.openTop || back.nextTop !== c.nextTop) found.push(where + ': the cards are not back in their places after the size came back');
      }
      await p.click('#stage [data-t="ok"][data-armed]', { force: true });
      await p.waitForFunction(() => document.querySelector('#stage').dataset.tries, null, { timeout: 20000 });
      const next = sheet.items[k + 1];
      if (next && (next.part || 0) !== (it.part || 0)) {                       // the stop card between two pages
        await p.waitForSelector('#stage .ps-go[data-armed]', { timeout: 20000 }); await p.waitForTimeout(450);
        await look('the stop card after page ' + ((it.part || 0) + 1)); seen++;
        await p.click('#stage .ps-go', { force: true }); first = true;
      }
    }
    at = 'the last problem';
    if (miss) {                                                                // the practice round: "Practice" is in the top bar
      await p.waitForFunction(() => !document.querySelector('#together').hidden && !document.querySelector('#stage').dataset.tries && document.querySelector('#stage [data-t="ok"][data-armed]'), null, { timeout: 20000 });
      await p.waitForTimeout(350); await look('the first practice problem'); seen++;
    }
  } catch (e) {
    const now = await p.evaluate(() => 'tries ' + document.querySelector('#stage').dataset.tries + ', open "' + ((document.querySelector('.mr-q.on .mr-ask') || {}).textContent || '') + '", bottom "' + document.querySelector('#coachtext').textContent + '"').catch(() => '');
    found.push('the sheet could not be played past ' + at + ' (' + String(e.message).split('\n')[0] + '; ' + now + ')');
  }
  for (const e of errors) found.push('page error: ' + e);
  await close();
  return { found, seen, tight };
}
for (const [w, h] of SIZES) {
  const [a, b] = await Promise.all([playAll(w, h, false), playAll(w, h, true)]);
  const found = [...a.found, ...b.found], kinds = [...new Set(found.map(x => x.replace(/^[^:]*: /, '')))];
  if (w === 1024 && h === 690) {
    const t = a.tight;
    check(!!t.pics && t.pics.fits && t.pics.h >= 64, `1024x690: the weather's picture answers fit their card (${t.pics ? t.pics.n + ' boxes of ' + t.pics.w + 'x' + t.pics.h + ' px' : 'none found'})`);
    check(!!t.row && t.row.fits, `1024x690: the coldest-to-warmest row fits its card (${t.row ? t.row.w + 'x' + t.row.h + ' px' : 'not found'})`);
  }
  check(!found.length, `${w}x${h}: every screen is composed (${a.seen + b.seen} screens looked at)` + (found.length ? `: ${found.length} things wrong, ${kinds.length} kinds:\n       ` + kinds.slice(0, 12).join('\n       ') + '\n       first: ' + found[0] : ''));
}

/* 2 + 4: the first problem of each page */
const firstOf = sheet.parts.map((_, k) => sheet.items.findIndex(i => (i.part || 0) === k));
for (const [k, idx] of firstOf.entries()) {
  const { p, errors, close } = await open(idx);
  const r = await p.evaluate(() => ({
    given: document.querySelectorAll('.mr-q.on ~ * .mr-was, .mr-panel .mr-pulse').length,
    waiting: document.querySelectorAll('.mr-q:not(.on) .mr-card').length }));
  check(r.given === 0, `page ${k + 1} (${sheet.parts[k].screen}): nothing marked before the pick`);
  check(r.waiting === 0, `page ${k + 1}: a question that waits shows no answer boxes (${r.waiting})`);
  check(!errors.length, `page ${k + 1}: no page error ${errors.join(' | ')}`);
  if (k === 0) {
    const names = await p.$$eval('.mr-q.on .mr-ctext', ns => ns.map(n => n.textContent));
    check(names.includes('Testname Testlast') && !names.some(t => t.includes('{')), 'the sign-in card shows the name saved on the device: ' + names.join(', '));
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
