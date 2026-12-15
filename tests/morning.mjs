import { fixture, mockWeather } from './morning-fixture.mjs';
/* MORNING ROUTINE (sheet type morning, R0001 forms A and B, design v3.1), checked in a real browser (Playwright +
   Chromium). The class list of the test is made up (stand-in names), given after the # of the link like a teacher
   would; no real name is in this file.

     node tests/morning.mjs
     node tests/morning.mjs --base http://127.0.0.1:8765
     node tests/morning.mjs --sizes 1024x690        only these sizes

   What must be true:
   1. EVERY SCREEN IS COMPOSED. Each form is played from its first card as it is run on each of its days (form A on
      a Monday, a Friday and a Wednesday, which has no schedule page; form B on a Tuesday and a Thursday), twice
      (every answer right at once; then a wrong pick first on every problem, so the way is written at the bottom
      and Help is there). The two forms' own days at every size of an iPad in Safari: landscape with the bars
      showing (1180x740, 1080x730, 1024x690), landscape full screen (1180x820, 1366x1024), upright (820x1100); the
      other days at the smallest landscape and upright.
      On EVERY card, on the stop card between two pages and on the first practice problem:
        - nothing is off the screen and the page does not scroll,
        - no two of these overlap: each thing in the top bar, the Help button, the line at the bottom, the tiny
          created line, the picture, each question card and its badge; the tiles of the class sheet, and inside
          a tile its portrait, its name and its mark; the cards of the schedule and the times under them,
        - nothing sticks out of its card or picture, no writing is cut,
        - every answer that can be picked is at least 64 px tall and wide, the question is at least 20 px,
        - the line at the bottom stays inside its strip, two lines at most.
      And through each page:
        - THE PICTURE STAYS: it is the same picture from card to card (not drawn again), and the open card's
          place and the Next card do not move,
        - THE NEXT CARD GIVES NOTHING AWAY AND IS ONLY WORDS,
        - each question is read by the voice once (its own line, once),
        - A CHANGE OF SIZE in the middle of a question leaves the page composed, with the same picture.
   2. NO SIGN-IN: no card asks for his name. "DO IT TOGETHER" opens every page: its first card, and only that one.
   3. COLDEST TO WARMEST: a tied place is never asked. Monday (71, like Friday) stands in the row when the card
      opens; only Friday is right; after it the other days go in by themselves and the row is full.
   4. NOTHING GIVES AN ANSWER AWAY: before a pick on a scored problem nothing in the picture is marked, and a
      question that waits shows no answer boxes.
   5. THE WEEKDAY: the schedule page is the day's own (its title, its cards); a Wednesday has none.
   6. THE THERMOMETER: only 0, 50 and 100 are written on the scale; the star stands at its 10.
   7. THE NOW FLAG is not on the time line while the clock is read and while "What comes next?" is open; it lands
      with the way after a miss and stays once that question is done.
   8. ONE TILE: the page of sheets shows one Morning Routine, the form of the day (A on Monday, Wednesday and
      Friday, B on Tuesday and Thursday; A on a day with no school).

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
const { default: TYPE } = await import('../js/types/morning.js');
const MATES = [['Ana', true], ['Ben'], ['Kai'], ['Lee'], ['Max'], ['Sam'], ['Zoe', true]].map(([name, girl]) => ({ name, girl: !!girl }));      // made-up stand-ins
const LINK = '#n=Testname&c=' + MATES.map(x => x.name + (x.girl ? ':g' : '')).join(',');
const RAW = {};
for (const id of ['R0001-A', 'R0001-B']) RAW[id] = await (await fetch(base + '/content/sheets/' + id + '.json')).json();     // the sheets that are served (also with --base)
/* the sheet as it is run on that weekday with this class list (the type's own prepare) */
const sheetOn = (id, day) => TYPE.prepare(RAW[id], { ...fixture(), day, roster: MATES });
let ID = 'R0001-A', DAY = 'Mon', sheet = sheetOn(ID, DAY);
const use = (id, day) => { ID = id; DAY = day; sheet = sheetOn(id, day); };
const names = ['Testname', ...MATES.map(x => x.name)];
const askOf = it => String(it.ask).replace('{who}', it.kind === 'mark' && it.who !== 'me' ? MATES[it.who].name : '');
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };

const browser = await chromium.launch();
async function open(item, size) {
  const ctx = await browser.newContext({ viewport: size || { width: 1366, height: 1024 }, hasTouch: true });
  const p = await ctx.newPage();
  await mockWeather(p);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/index.html?sheet=' + ID + '&date=2026-12-07&day=' + DAY + '&seed=7&test=1&hover=0&item=' + item + LINK);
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
  /* the class sheet: the tiles and the title; inside a tile the portrait, the name and the mark. The schedule: the
     cards, the times under them, the key line */
  const clear = (list, what) => { const v = list.filter(vis).map(n => ({ n, r: R(n) })); for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) if (hit(v[i].r, v[j].r)) out.push('overlap in ' + what + ': ' + name(v[i].n) + ' ' + words(v[i].n) + ' and ' + name(v[j].n) + ' ' + words(v[j].n)); };
  clear([...document.querySelectorAll('#stage .mr-att .mr-ptitle, #stage .mr-seat')], 'the class sheet');
  document.querySelectorAll('#stage .mr-seat').forEach(t => clear([...t.querySelectorAll('.mr-spic, .mr-sname, .mr-smark')], 'a tile'));
  clear([...document.querySelectorAll('#stage .mr-sched .mr-act, #stage .mr-sched .tl-lab, #stage .mr-sched .mr-key, #stage .mr-sched .tl-flag b')], 'the schedule');
  clear([...document.querySelectorAll('#stage .mr-q.on .mr-mbtn, #stage .mr-q.on .mr-head')], 'the mark card');
  clear([...document.querySelectorAll('#stage .mr-thpick')], 'the thermometers');
  document.querySelectorAll('#stage .mr-sname, #stage .mr-aname, #stage .mr-mlab, #stage .mr-smark').forEach(n => { if (vis(n) && n.scrollWidth > n.clientWidth + 2) out.push('cut: ' + name(n) + ' ' + words(n)); });
  /* (that a mark never gets a check or an X is watched the whole time by tests/roster.mjs) */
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
      if (!vis(n) || n.classList.contains('mr-n') || n.closest('.mr-thart, .tl-timeline') || n.classList.contains('mr-sme')) return;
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
const DAYNAME = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
const plain = t => ' ' + String(t).toLowerCase().replace(/[^a-z0-9:]+/g, ' ').trim() + ' ';
const holds = (text, it) => [String(it.answer == null ? '' : it.answer), DAYNAME[it.answer] || '', ...(it.kind === 'cards' && it.choices ? it.choices.map(c => String(c.text)) : []), ...(it.kind === 'mark' ? names : [])]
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
          await p.waitForFunction(g => document.querySelector('#stage').dataset.tries === '1' && document.querySelector('#stage [data-t="ok"][data-armed]') && (g || !document.querySelector('#helpbtn').hidden), !!it.guided, { timeout: 20000 });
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
        const mine = c.spoken.filter(x => x.endsWith(': ' + askOf(it))).length, due = sheet.items.slice(0, k + 1).filter(x => askOf(x) === askOf(it)).length;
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
      if (!miss && (k === 1 || it.kind === 'order' || it.count || it.flag === 'now' || /star/.test(it.ask))) {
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
const SMALL = SIZES.filter(([w, h]) => (w === 1024 && h === 690) || (w === 820 && h === 1100));
for (const [id, day, sizes] of [['R0001-A', 'Mon', SIZES], ['R0001-B', 'Tue', SIZES], ['R0001-A', 'Fri', SMALL], ['R0001-A', 'Wed', SMALL], ['R0001-B', 'Thu', SMALL]]) {
  use(id, day);
  for (const [w, h] of sizes) {
    const [a, b] = await Promise.all([playAll(w, h, false), playAll(w, h, true)]);
    const found = [...a.found, ...b.found], kinds = [...new Set(found.map(x => x.replace(/^[^:]*: /, '')))];
    if (w === 1024 && h === 690 && day === 'Mon') {
      const t = a.tight;
      check(!!t.pics && t.pics.fits && t.pics.h >= 64, `1024x690: the weather's picture answers fit their card (${t.pics ? t.pics.n + ' boxes of ' + t.pics.w + 'x' + t.pics.h + ' px' : 'none found'})`);
      check(!!t.row && t.row.fits, `1024x690: the coldest-to-warmest row fits its card (${t.row ? t.row.w + 'x' + t.row.h + ' px' : 'not found'})`);
    }
    check(!found.length, `${id} on ${day}, ${w}x${h}: every screen is composed (${a.seen + b.seen} screens looked at)` + (found.length ? `: ${found.length} things wrong, ${kinds.length} kinds:\n       ` + kinds.slice(0, 12).join('\n       ') + '\n       first: ' + found[0] : ''));
  }
}

/* 2: no sign-in; "Do it together" is the first card of every page, and only that one */
for (const [id, day] of [['R0001-A', 'Mon'], ['R0001-A', 'Fri'], ['R0001-A', 'Wed'], ['R0001-B', 'Tue'], ['R0001-B', 'Thu']]) {
  use(id, day);
  check(!sheet.items.some(i => /sign in/i.test(i.ask) || JSON.stringify(i).includes('{fullname}')), `${id} on ${day}: no sign-in card`);
  const pages = sheet.parts.map((_, k) => sheet.items.filter(i => i.part === k));
  check(pages.every(mine => mine.length && mine[0].guided && mine.filter(i => i.guided).length === 1), `${id} on ${day}: the first card of every page, and only that one, is "Do it together" (${pages.length} pages)`);
  check(sheet.parts.some(p => p.screen === 'schedule') === (day !== 'Wed'), `${id} on ${day}: ${day === 'Wed' ? 'no schedule page (the late-start times are not known)' : 'the schedule page is there'}`);
}

/* 4: the first scored problem of each page: nothing is marked before the pick */
for (const [id, day] of [['R0001-A', 'Mon'], ['R0001-B', 'Tue']]) {
  use(id, day);
  for (const [k, part] of sheet.parts.entries()) {
    if (part.screen === 'attendance') continue;                               // its scored problem needs a full sheet: tests/roster.mjs
    const idx = sheet.items.findIndex(i => i.part === k && !i.guided && i.scored !== false);
    const { p, errors, close } = await open(idx);
    const r = await p.evaluate(() => ({
      given: document.querySelectorAll('.mr-panel .mr-pulse, .mr-panel .yes, .mr-panel .show').length,
      waiting: document.querySelectorAll('.mr-q:not(.on) .mr-card').length,
      flag: document.querySelectorAll('.mr-panel .tl-flag').length,
      labels: [...document.querySelectorAll('.mr-thsvg g[data-value]')].filter(g => getComputedStyle(g).display !== 'none').map(g => g.dataset.value),
      star: (() => { const st = document.querySelector('.mr-thstar'), tick = document.querySelector('.mr-tick[data-k="tick:40"]'); if (!st || !tick) return null; const a = st.getBoundingClientRect(), b = tick.getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2); })(),
      day: (document.querySelector('.mr-keyday') || {}).textContent || '' }));
    check(r.given === 0, `${id} page ${k + 1} (${part.screen}): nothing marked before the pick`);
    check(r.waiting === 0, `${id} page ${k + 1}: a question that waits shows no answer boxes (${r.waiting})`);
    check(!errors.length, `${id} page ${k + 1}: no page error ${errors.join(' | ')}`);
    if (part.screen === 'thermometer' || part.screen === 'thermo3') check([...new Set(r.labels)].sort((a, b) => a - b).join() === '0,50,100', `${id} page ${k + 1}: only 0, 50 and 100 are written on the scale (${[...new Set(r.labels)].join(', ')})`);
    if (part.screen === 'thermometer') check(r.star != null && r.star < 2, `${id} page ${k + 1}: the star stands at the mark of 40 (${r.star == null ? 'no star' : r.star.toFixed(1) + ' px off'})`);
    if (part.screen === 'schedule') {
      /* 7: the first scored problem here is "What comes next?": no Now flag yet; it lands with the way, and stays */
      check(r.flag === 0, `${id} schedule: no Now flag while "What comes next?" is open`);
      check(r.day === sheet.morning.schedule.day, `${id} on ${day}: the schedule is the day's own ("${r.day}")`);
      await p.click('#stage [data-t="x"][data-armed]', { force: true });
      await p.waitForFunction(() => document.querySelector('#stage').dataset.tries === '1' && document.querySelector('#stage [data-t="ok"][data-armed]'), null, { timeout: 15000 });
      check(await p.$$eval('.mr-panel .tl-flag', n => n.length) === 1, `${id} schedule: the Now flag lands with the way after a miss`);
      await p.waitForTimeout(DEAF); await p.click('#stage [data-t="ok"][data-armed]', { force: true });
      await p.waitForFunction(() => /^When does/.test((document.querySelector('.mr-q.on .mr-ask') || {}).textContent || ''), null, { timeout: 15000 });
      check(await p.$$eval('.mr-panel .tl-flag', n => n.length) === 1, `${id} schedule: the Now flag stays once that question is done`);
    }
    await close();
  }
}
/* 5: the other weekdays' schedule pages are their own */
for (const [id, day, special] of [['R0001-A', 'Fri', 'Speech'], ['R0001-B', 'Thu', 'Cooking']]) {
  use(id, day);
  const { p, close } = await open(sheet.items.findIndex(i => sheet.parts[i.part].screen === 'schedule'));
  const r = await p.evaluate(() => ({ day: (document.querySelector('.mr-keyday') || {}).textContent, cards: [...document.querySelectorAll('.mr-act .mr-aname')].map(n => n.textContent), cbi: !!document.querySelector('.mr-act img[src*="cbi"]') }));
  check(r.day === sheet.morning.schedule.day && r.cards.includes(special) && r.cards.join() === sheet.morning.schedule.cards.map(c => c.name).join(), `${id} on ${day}: ${r.day}, with ${special} (${r.cards.join(', ')})`);
  if (day === 'Thu') check(r.cbi, 'the CBI card has its bus picture');
  await close();
}

/* 3: coldest to warmest, a tied place is never asked */
use('R0001-A', 'Mon');
{
  const { p, close } = await open(sheet.items.findIndex(i => i.kind === 'order'));
  const m0 = await marks(p);
  const row0 = await p.$$eval('.mr-q.on .mr-order .mr-mslot', ns => ns.map(n => n.textContent));
  check(row0.join() === 'Mon,?,?,?,?', 'the row opens with Monday in its first place (Monday and Friday are both 71): ' + row0.join(' '));
  check(m0['day:Fri'] === 'ok' && ['Mon', 'Tue', 'Wed', 'Thu'].every(d => m0['day:' + d] === 'x'), 'only Friday is right (Monday is in the row already) ' + JSON.stringify(m0));
  /* the order card is the last of its page: read the row and the line as soon as the row is full, before the page goes on */
  await p.click('#play button[data-k="day:Fri"]', { force: true });
  const got = await p.waitForFunction(() => {
    const row = [...document.querySelectorAll('.mr-q .mr-order .mr-mslot')].map(n => n.textContent).join();
    const line = document.querySelector('#coachtext').textContent;
    return row === 'Mon,Fri,Tue,Wed,Thu' && /The days are in order\./.test(line) ? { row, line } : null;
  }, null, { timeout: 6000, polling: 50 }).then(h => h.jsonValue()).catch(() => null);
  const seen = got || await p.evaluate(() => ({ row: [...document.querySelectorAll('.mr-q .mr-order .mr-mslot')].map(n => n.textContent).join(), line: document.querySelector('#coachtext').textContent }));
  check(seen.row === 'Mon,Fri,Tue,Wed,Thu', 'after Friday the other days go in by themselves: ' + seen.row);
  check(/The days are in order\./.test(seen.line), 'the line says "The days are in order." (' + seen.line + ')');
  await close();
}

/* 8: one tile on the page of sheets, the form of the day */
for (const [day, date] of [['Mon', 7], ['Tue', 8], ['Wed', 9], ['Thu', 10], ['Fri', 11], ['Sat', 14]]) {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 740 }, hasTouch: true }), p = await ctx.newPage();
  const requested = day === 'Sat' ? 12 : date;
  await mockWeather(p, '2026-12-' + String(requested).padStart(2, '0'));
  await p.goto(base + '/index.html?test=1&hover=0&seed=7&date=2026-12-' + String(requested).padStart(2, '0') + '#n=Testname');
  await p.waitForSelector('#startbtn[data-armed]'); await p.click('#startbtn');
  await p.waitForSelector('#home:not([hidden]) #tiles .choice[data-armed]', { timeout: 15000 });
  const tiles = await p.$$eval('#tiles .choice .ttitle', ns => ns.map(n => n.textContent).filter(t => t === 'Morning Routine').length);
  await p.waitForTimeout(DEAF);
  await p.click('#tiles .choice:has(.ttitle:text-is("Morning Routine"))');
  const q = await p.waitForSelector('#play .mr-q.on .mr-ask', { timeout: 15000 }).then(n => n.textContent()).catch(() => '(the sheet did not open)');
  check(tiles === 1 && new RegExp('^Today is December ' + date + '\\.').test(q), `on a ${day} the page of sheets has one Morning Routine tile, and it opens form ${['Tue','Thu'].includes(day) ? 'B' : 'A'} (${tiles} tile${tiles === 1 ? '' : 's'}; "${q}")`);
  await ctx.close();
}

await browser.close(); if (srv) srv.close();
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nALL MORNING CHECKS PASSED');
process.exit(fails.length ? 1 : 0);
