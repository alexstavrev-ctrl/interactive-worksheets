/* THE CLASS SHEET OF THE MORNING ROUTINE: the class list, the marks, the count, "Fix a mark".
   Every name in this file is made up (the stand-in class of the tests). A real name is never in this repository.

     node tests/roster.mjs                 starts its own web server on a free port
     node tests/roster.mjs --root <dir>    tests the copy of the site in <dir> (for a copy broken on purpose)

   1. THE RULES IN SMALL: what a name may be, what a link's list may be, when the count opens, what it offers.
   2. THE CLASS LIST COMES ONLY FROM THE PART OF THE LINK AFTER THE # (a browser never sends that part to a
      server) or from the Teacher menu. A list in the query or in the path is not read. The page for an address
      that is not there (404.html) never carries a list on.
   3. A LIST THAT DOES NOT FIT IS REFUSED, NEVER CUT, and then no name of it is kept at all.
   4. WHERE THE NAMES LIVE: in their own place on the device (iw1.roster). Not in his profile, not in the score
      record, not in the scores file, not in the scores link, and not in any file of the content.
   5. WITH NO CLASS LIST THE ATTENDANCE PAGE IS LEFT OUT.
   6. A MARK IS NOT SCORED: no check, no X, no star, no stamp, nothing in the score record. Either answer is taken.
   7. THE DEVICE'S OWN VOICE reads each "Is (name) here today?" once. What he marked is never read aloud, and no
      recorded line has a name in it.
   8. THE MARKS ARE KEPT FOR THE PAGE in the tab (a reload does not lose them, and nobody is asked twice).
   9. THE COUNT is made from his marks, on a full sheet only; it is the page's one scored problem.
  10. "FIX A MARK" (Teacher menu): a dialog for a tap or a click only; every button 64 px tall or more; two columns
      of four in landscape, one column upright; a change shows at once; an open count is made again; once the count
      is answered the score stands.
  11. "MY CLASS" (Teacher menu): the list can be typed there; a name that does not fit is not kept. */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const root = path.resolve(arg('root', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')));
const at = f => pathToFileURL(path.join(root, f)).href;
const S = await import(at('js/engine/store.js'));
const M = await import(at('js/types/morning.js'));

const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const NAMES = ['Ana', 'Ben', 'Kai', 'Lee', 'Max', 'Sam T.', 'Zoe'];           // made-up stand-ins
const C = 'Zoe:g,Ben,Kai,Lee,Max,Sam T.,Ana:g';                                // not in A-to-Z order on purpose
const holds = (text, list) => list.filter(n => new RegExp('(^|[^A-Za-z])' + n.replace('.', '\\.') + '($|[^A-Za-z])').test(String(text)));

/* ---------- 1: the rules in small ---------- */
check(S.goodName('Sam T.') && S.goodName('Abcdefghij') && S.goodName("D'Ana") && S.goodName('Ana-Lee'), 'a first name of up to 10 letters is good, also with a last initial ("Sam T.")');
check(!S.goodName('Abcdefghijk') && !S.goodName('Sam Tester') && !S.goodName('Samantha T.') && !S.goodName('') && !S.goodName('Sam2') && !S.goodName('<b>'), 'a name of 11 characters, a whole last name, a digit or a sign is not a good name');
{
  const r = S.parseRoster(C);
  check(r.mates && r.mates.map(x => x.name).join() === NAMES.join() && r.mates.filter(x => x.girl).map(x => x.name).join() === 'Ana,Zoe', 'a list of seven is taken A to Z, the girls marked');
  check(S.parseRoster('Ana,Ben,Kai,Lee,Max,Sam,Sam').refused === 'same' && S.parseRoster('Ana,Ben,Kai,Lee,Max,Sam,sam').refused === 'same', 'two people with the same name: the list is refused');
  check(S.parseRoster('Ana,Ben,Kai,Lee,Max,Sam,Abcdefghijkl').refused === 'long', 'a name that is too long: the whole list is refused, nothing is cut');
  check(S.parseRoster('Ana,Ben,Kai,Lee,Max,Sam').refused === 'count' && S.parseRoster('').refused === 'count' && S.parseRoster('A,B,C,D,E,F,G,H').refused === 'count', 'a link with six, none or eight classmates: refused');
}
{
  const full = new Map(['me', '0', '1', '2', '3', '4', '5', '6'].map(k => [k, 'present'])), part = new Map(full); part.delete('4');
  check(M.countOpens(full, 8) === true && M.countOpens(part, 8) === false && M.countOpens(new Map(), 8) === false, 'the count opens on a full sheet only');
  check(M.countAfterFix(full, 8, false) === 'make the count again' && M.countAfterFix(full, 8, true) === 'keep the score' && M.countAfterFix(part, 8, false) === 'not open', 'a mark fixed before the count is answered: the count is made again; after it: the score stands');
  let ok = true;
  for (let n = 0; n <= 8; n++) { const c = M.countChoices(n, 8 - n, 8); if (c.length !== 3 || new Set(c).size !== 3 || !c.includes(n) || c.some(x => x < 0 || x > 8) || c.join() !== c.slice().sort((a, b) => a - b).join()) ok = false; }
  check(ok, 'the count offers three different numbers in counting order, the answer among them, for every sheet there can be');
}

/* ---------- 4 (a): no name in the content, and no recorded line with a name ---------- */
{
  const files = [];
  (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.json$/.test(f.name)) files.push(p); } })(path.join(root, 'content'));
  files.push(path.join(root, 'voice', 'lines.json'));
  const bad = [];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    for (const n of ['Ana', 'Ben', 'Kai', 'Lee', 'Max', 'Sam', 'Zoe']) if (holds(text, [n]).length) bad.push(path.basename(f) + ' holds ' + n);
    if (/"(mates|girls|classmates|names)"\s*:/.test(text)) bad.push(path.basename(f) + ' holds a list of people');
  }
  check(!bad.length, 'no file of the content and no recorded line holds a name or a class list ' + bad.join('; '));
  const lines = fs.readFileSync(path.join(root, 'voice', 'lines.json'), 'utf8');
  check(!/\{who\}/.test(lines) && !/is marked (Present|Absent)/.test(lines), 'no recorded line asks about a person or says a mark');
  let named = 0;
  for (const id of ['R0001-A', 'R0001-B']) for (const it of JSON.parse(fs.readFileSync(path.join(root, 'content/sheets', id + '.json'), 'utf8')).items) if (M.default.lines(it).some(l => /\{who\}/.test(l))) named++;
  check(named === 0, 'the sheet type gives no line with a person in it to be recorded');
}

/* ---------- the site, served as it is published: under /interactive-worksheets/, with 404.html ---------- */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const asked = [];                                                              // every address the server was asked for
const srv = await new Promise(res => {
  const s = http.createServer((req, r) => {
    asked.push(req.url);
    let p = decodeURIComponent(req.url.split('?')[0]);
    const B = '/interactive-worksheets';
    const miss = () => fs.readFile(path.join(root, '404.html'), (e, d) => { r.writeHead(404, { 'Content-Type': 'text/html' }); r.end(d || 'not found'); });
    if (!p.startsWith(B + '/')) return miss();
    p = p.slice(B.length); if (p.endsWith('/')) p += 'index.html';
    const file = path.join(root, path.normalize(p));
    if (!file.startsWith(root)) return miss();
    fs.readFile(file, (err, data) => { if (err) return miss(); r.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(data); });
  });
  s.listen(0, '127.0.0.1', () => res(s));
});
const base = 'http://127.0.0.1:' + srv.address().port + '/interactive-worksheets/';
const browser = await chromium.launch();
const DEAF = 750;
const Q = 'sheet=R0001-A&day=Mon&seed=7&test=1&hover=0';
async function tab() {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 740 }, hasTouch: true });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  /* watch the whole time: does a mark answer or a tile ever get the look of right ("yes") or wrong ("no")? */
  await p.addInitScript(() => {
    window.__judged = [];
    new MutationObserver(list => { for (const m of list) { const n = m.target; if (n.classList && (n.classList.contains('yes') || n.classList.contains('no')) && n.closest && n.closest('.mr-mbtn, .mr-seat')) window.__judged.push(n.className); } })
      .observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  return { p, errors, close: () => ctx.close() };
}
const start = async p => { await p.waitForSelector('#startbtn[data-armed]'); await p.click('#startbtn'); await p.waitForSelector('#open', { state: 'hidden' }); await p.waitForSelector('#play [data-t="ok"][data-armed]', { timeout: 15000 }); await p.waitForTimeout(DEAF); };
const stored = p => p.evaluate(() => ({ roster: localStorage.getItem('iw1.roster'), profile: localStorage.getItem('iw1.profile'), all: Object.fromEntries(Object.entries(localStorage)), tab: Object.fromEntries(Object.entries(sessionStorage)) }));
const mates = async p => { const r = JSON.parse((await stored(p)).roster || 'null'); return r && Array.isArray(r.mates) ? r.mates : []; };
const seats = p => p.$$eval('.mr-seat', ns => ns.map(n => ({ name: (n.querySelector('.mr-sname') || {}).textContent, mark: n.classList.contains('mr-spresent') ? 'present' : n.classList.contains('mr-sabsent') ? 'absent' : '' })));
const ask = p => p.$eval('.mr-q.on .mr-ask', n => n.textContent).catch(() => '');
const waitAsk = (p, re) => p.waitForFunction(src => new RegExp(src).test((document.querySelector('.mr-q.on .mr-ask') || {}).textContent || '') && document.querySelector('#play .mr-q.on [data-t="ok"][data-armed]'), re.source, { timeout: 15000 });
/* mark the person whose card is open; gives back who it was */
async function mark(p, what) {
  const who = /^Is (.+) here today\?$/.exec(await ask(p))[1];
  await p.waitForTimeout(DEAF);
  await p.click('#play .mr-q.on [data-k="mark:' + what + '"][data-armed]');
  await p.waitForFunction(w => !new RegExp('^Is ' + w.replace('.', '\\.') + ' here').test((document.querySelector('.mr-q.on .mr-ask') || {}).textContent || '') && document.querySelector('#play .mr-q.on [data-t="ok"][data-armed]'), who, { timeout: 15000 });
  return who;
}
const openMenu = async p => { await p.waitForTimeout(DEAF); await p.click('#menubtn'); await p.waitForSelector('#menu:not([hidden])', { timeout: 5000 }); };

/* ---------- 2, 3: where a class list is read from ---------- */
{
  const { p, close } = await tab();
  await p.goto(base + 'index.html?' + Q + '#n=Testname&c=' + C);
  await p.waitForSelector('#startbtn[data-armed]');
  const m = await mates(p);
  check(m.map(x => x.name).join() === NAMES.join() && m.filter(x => x.girl).map(x => x.name).join() === 'Ana,Zoe', 'a class list after the # is taken (A to Z, the girls marked): ' + m.map(x => x.name).join(', '));
  check(!asked.some(u => /Ana|Zoe|Sam|c=/.test(decodeURIComponent(u))), 'the server was never asked for an address with the list or a name in it');
  await close();
}
for (const [what, url] of [
  ['in the query (before the #)', 'index.html?' + Q + '&c=' + C],
  ['in the query, with a # that has none', 'index.html?' + Q + '&c=' + C + '#n=Testname'],
  ['in the query, with his name there too', 'index.html?' + Q + '&n=Testname&c=' + C]
]) {
  const { p, close } = await tab();
  await p.goto(base + url); await p.waitForSelector('#startbtn[data-armed], #home:not([hidden])');
  const m = await mates(p), st = await stored(p);
  check(m.length === 0 && !holds(JSON.stringify(st.all), NAMES).length, 'a class list ' + what + ' is not read');
  await close();
}
for (const [what, url] of [
  ['in the path', 'c=' + C + '/'],
  ['in the path, as a file', 'c=Ana,Ben,Kai,Lee,Max,Sam,Zoe'],
  ['in the query of a short link (the page for an address that is not there)', 'test-name?c=' + C],
  ['after the # of a short link', 'test-name#c=' + C]
]) {
  const { p, close } = await tab();
  await p.goto(base + url); await p.waitForTimeout(1500);
  const m = await mates(p), st = await stored(p);
  check(m.length === 0 && !holds(JSON.stringify(st.all), NAMES).length && !/[?&#]c=/.test(p.url().replace(base + url, '')) , 'a class list ' + what + ' is not read and not carried on (' + p.url().replace(base, '') .slice(0, 40) + ')');
  await close();
}
for (const [what, c, why] of [
  ['a name that is too long', 'Ana,Ben,Kai,Lee,Max,Sam,Abcdefghijkl', 'long'],
  ['two people with the same name', 'Ana,Ben,Kai,Lee,Max,Sam,Sam', 'same'],
  ['only six classmates', 'Ana,Ben,Kai,Lee,Max,Sam', 'count']
]) {
  const { p, close } = await tab();
  await p.goto(base + 'index.html?' + Q + '#n=Testname&c=' + c); await p.waitForSelector('#startbtn[data-armed]');
  const st = await stored(p), r = JSON.parse(st.roster || '{}');
  check((r.mates || []).length === 0 && r.refused === why && !holds(st.roster, ['Ana', 'Ben', 'Kai', 'Lee', 'Max', 'Sam', 'Abcdefghijkl', 'Abcdefghij']).length, 'a link with ' + what + ': the whole list is refused, nothing is cut, and no name of it is kept (' + st.roster + ')');
  await start(p);
  check(!(await p.$('.mr-att')) && /^Today is/.test(await ask(p)), 'and then the sheet has no attendance page (it opens on the calendar)');
  await openMenu(p);
  check(/not set/.test(await p.$eval('.mclass-state', n => n.textContent)), 'and the Teacher menu says that the class list is not set: "' + await p.$eval('.mclass-state', n => n.textContent) + '"');
  await close();
}

/* ---------- 5: no class list, no attendance page ---------- */
{
  const { p, errors, close } = await tab();
  await p.goto(base + 'index.html?' + Q + '#n=Testname'); await start(p);
  const r = await p.evaluate(() => ({ att: !!document.querySelector('.mr-att'), marks: document.querySelectorAll('.mr-mbtn').length, together: !document.querySelector('#together').hidden }));
  check(!r.att && !r.marks && /^Today is/.test(await ask(p)) && r.together, 'with no class list the attendance page is left out: the sheet opens on the calendar, with its Do it together');
  check(!errors.length, 'no page error ' + errors.join(' | '));
  await close();
}

/* ---------- 6 to 10: the page, played ---------- */
{
  const { p, errors, close } = await tab();
  await p.goto(base + 'index.html?' + Q + '#n=Testname&c=' + C); await start(p);
  const first = await seats(p);
  check(first.map(s => s.name).join() === ['Testname', ...NAMES].join(), 'the class sheet shows him and the seven of the list, A to Z: ' + first.map(s => s.name).join(', '));
  check(!first.some(s => s.name !== (s.name || '').trim() || /…|\.\.\./.test(s.name)), 'no name is cut');
  check(await ask(p) === 'Are you here today?' && await p.$eval('#together', n => !n.hidden), 'his own row comes first, as Do it together');
  /* his own row: the other answer is not an X, and it is not taken */
  await p.click('#play .mr-q.on [data-k="mark:absent"][data-armed]');
  await p.waitForTimeout(1200);
  check(await ask(p) === 'Are you here today?' && !(await p.evaluate(() => window.__judged.length)) && (await seats(p))[0].mark === '', 'on his own row Absent is not taken, and gets no X');
  await p.waitForSelector('#play .mr-q.on [data-k="mark:present"][data-armed]'); await p.waitForTimeout(DEAF);
  await p.click('#play .mr-q.on [data-k="mark:present"][data-armed]');
  await waitAsk(p, /^Is Ana here today\?$/);
  check((await seats(p))[0].mark === 'present', 'his own row is marked Present');

  /* 6: a mark is not scored. Both answers of a classmate's card are taken */
  const both = await p.$$eval('#play .mr-q.on .mr-mbtn', ns => ns.map(n => n.dataset.t).join());
  check(both === 'ok,ok', 'both answers of a classmate\'s card are taken: nothing is right or wrong (' + both + ')');
  const plan = { Ana: 'present', Ben: 'absent', Kai: 'present' };
  const before = await p.evaluate(() => ({ score: document.querySelector('#scorenum').textContent, done: document.querySelectorAll('#stamps .stamp.done, #stamps .stamp.first, #stamps .stamp.ok').length, stamps: document.querySelectorAll('#stamps .stamp').length }));
  let marksLook = true;
  for (const n of ['Ana', 'Ben', 'Kai']) {
    const who = await mark(p, plan[n]);
    if (who !== n) marksLook = false;
    if (await p.$('.mr-mbtn.yes, .mr-mbtn.no, .mr-seat .yes, .mr-seat .no')) marksLook = false;
  }
  const mid = await p.evaluate(() => ({ score: document.querySelector('#scorenum').textContent, stamps: document.querySelectorAll('#stamps .stamp').length, streak: document.querySelector('#streak').hidden, record: localStorage.getItem('iw1.sessions') || '' }));
  const judged = await p.evaluate(() => window.__judged);
  check(marksLook && !judged.length, 'the classmates come A to Z, and a mark is never shown as a check or an X ' + judged.slice(0, 2).join(' | '));
  check(mid.score === '0' && mid.stamps === before.stamps && before.stamps === 1 && mid.streak, 'a mark gives no star and no stamp, and the "in a row" pill stays away (the page has one stamp: the count)');
  const rec0 = JSON.parse(mid.record || '[]');
  check(!rec0.length || rec0.every(s => !s.answered && !s.first && !s.done), 'after four marks nothing is written in the score record ' + mid.record.slice(0, 120));
  const s3 = await seats(p);
  check(s3.slice(1, 4).map(s => s.mark).join() === 'present,absent,present' && s3.slice(4).every(s => s.mark === ''), 'the sheet shows what he marked: ' + s3.map(s => s.name + ' ' + (s.mark || '?')).join(', '));

  /* 8: a reload in the middle of the page */
  const kept = (await stored(p)).tab['iw1.roll.R0001-A'] || '';
  check(/"0":"present"/.test(kept) && /"1":"absent"/.test(kept) && !holds(kept, NAMES).length, 'the marks are kept in the tab, by place on the list, with no name: ' + kept);
  await p.reload(); await start(p);
  const s4 = await seats(p);
  check(s4.slice(0, 4).map(s => s.mark).join() === 'present,present,absent,present' && /^Is Lee here today\?$/.test(await ask(p)), 'after a reload the marks are there and the next person is asked, nobody twice (' + await ask(p) + ')');
  for (const n of ['Lee', 'Max', 'Sam T.', 'Zoe']) await mark(p, n === 'Max' ? 'absent' : 'present');

  /* 9: the count */
  await waitAsk(p, /^How many people are (here|absent) today\?$/);
  const q = await ask(p), want = /absent/.test(q) ? 2 : 6;
  const picks = async () => p.$$eval('#play .mr-q.on .choice', ns => ns.map(n => n.textContent.trim() + (n.dataset.t === 'ok' ? '*' : '')));
  const c1 = await picks(), wanted = M.countChoices(want, 8 - want, 8).map(n => n + (n === want ? '*' : '')).join();
  check(c1.join() === wanted, 'the count is made from his marks (6 Present, 2 Absent): "' + q + '" offers ' + c1.join(', ') + ' (wanted ' + wanted + ')');
  check(await p.$eval('#together', n => n.hidden) && await p.$$eval('#stamps .stamp', n => n.length) === 1, 'the count is a scored problem of its own');

  /* 7: what the voices said up to here (this tab: after the reload) and on the whole */
  const v = await p.evaluate(() => ({ device: window.__device || [], spoken: window.__spoken || [], said: JSON.stringify(window.__said || {}) }));
  check(v.device.join('|') === ['Lee', 'Max', 'Sam T.', 'Zoe'].map(n => 'Is ' + n + ' here today?').join('|'), 'the device\'s own voice read each classmate\'s question once, and nothing else: ' + v.device.join(' | '));
  check(!v.spoken.concat(v.device).some(l => /is marked|Present\.|Absent\./.test(l)), 'what he marked is never read aloud');
  check(!holds(v.said, NAMES).length, 'no recorded line with a name in it was played');

  /* 10: Fix a mark, while the count is open */
  await openMenu(p);
  const tool = await p.$('#menu .mtool');
  check(!!tool && /Fix a mark/.test(await tool.textContent()), 'the Teacher menu offers "Fix a mark" on the class sheet');
  await p.waitForTimeout(DEAF); await tool.click();
  await p.waitForSelector('#fixm', { timeout: 8000 });
  const dlg = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#fixm .fixm-row')].map(r => r.querySelector('.fixm-name').textContent + ':' + r.querySelector('.fixm-mark').textContent.trim()), armed: document.querySelectorAll('#fixm [data-armed]').length, btns: document.querySelectorAll('#fixm button.fixm-btn').length, under: document.querySelectorAll('#stage [data-armed]').length }));
  check(dlg.rows.length === 8 && dlg.btns === 8, 'the dialog has a row and a Change button for each of the eight: ' + dlg.rows.join(', '));
  check(dlg.armed === 0, 'nothing in the dialog can be picked by holding the pointer still (a tap or a click only)');
  /* the dialog as it is drawn: every button 64 px tall or more; two columns of four in landscape (down the left,
     then the right), one column upright; his own row has the "Me" tab; nothing off the screen */
  const shape = () => p.evaluate(() => {
    const R = n => n.getBoundingClientRect(), rows = [...document.querySelectorAll('#fixm .fixm-row')].map(R), box = R(document.querySelector('#fixm .fixm-box'));
    const btns = [...document.querySelectorAll('#fixm button.fixm-btn')].map(R), done = R(document.querySelector('#fixm .fixm-done'));
    return { cols: new Set(rows.map(r => Math.round(r.left))).size, order: rows.map(r => Math.round(r.left) + ':' + Math.round(r.top)), minH: Math.min(...btns.map(b => b.height)), minW: Math.min(...btns.map(b => b.width)), done: [done.height, done.width],
      inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && rows.concat(btns, [done]).every(r => r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom),
      over: rows.some((a, i) => rows.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)),
      me: [...document.querySelectorAll('#fixm .fixm-row')].map(r => !!r.querySelector('.fixm-me')).join(), cut: [...document.querySelectorAll('#fixm .fixm-name, #fixm .fixm-mark')].some(n => n.scrollWidth > n.clientWidth + 2) };
  });
  for (const [w, h, cols] of [[1180, 740, 2], [1024, 690, 2], [820, 1100, 1]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
    const d = await shape(), xs = [...new Set(d.order.map(o => +o.split(':')[0]))];
    const downFirst = cols === 1 || (d.order.slice(0, 4).every(o => +o.split(':')[0] === xs[0]) && d.order.slice(4).every(o => +o.split(':')[0] === xs[1]) && xs[0] < xs[1]);
    check(d.minH >= 64 && d.minW >= 116 && d.done[0] >= 64 && d.done[1] >= 150, `${w}x${h}: every Change button is 64 px tall and 116 px wide or more, Done 64 x 150 or more (Change ${Math.round(d.minW)} x ${Math.round(d.minH)}, Done ${Math.round(d.done[1])} x ${Math.round(d.done[0])})`);
    check(d.cols === cols && downFirst && d.inside && !d.over && !d.cut, `${w}x${h}: the list is ${cols === 2 ? 'two columns of four, down the left and then the right' : 'one column'}, inside the screen, nothing over anything, no writing cut`);
    check(d.me === 'true,false,false,false,false,false,false,false', `${w}x${h}: his own row has the "Me" tab`);
  }
  await p.setViewportSize({ width: 1180, height: 740 }); await p.waitForTimeout(250);
  await p.click('#fixm button[aria-label="Change the mark of Ben"]');
  check((await seats(p))[2].mark === 'present', 'a changed mark shows on the sheet at once (Ben is now Present)');
  await p.click('#fixm .fixm-done'); await p.waitForSelector('#fixm', { state: 'detached' });
  await p.waitForSelector('#play .mr-q.on [data-t="ok"][data-armed]'); await p.waitForTimeout(DEAF);
  const want2 = /absent/.test(q) ? 1 : 7, c2 = await picks(), wanted2 = M.countChoices(want2, 8 - want2, 8).map(n => n + (n === want2 ? '*' : '')).join();
  check(await ask(p) === q && c2.join() === wanted2, 'the open count is made again from the marks as they stand now: ' + c2.join(', ') + ' (wanted ' + wanted2 + ')');
  const rec1 = JSON.parse(await p.evaluate(() => localStorage.getItem('iw1.sessions') || '[]'));
  check(!rec1.length || rec1.every(s => !s.answered && !s.first), 'fixing a mark writes nothing in the score record');
  await p.click('#play .mr-q.on [data-t="ok"][data-armed]');
  await p.waitForFunction(() => document.querySelector('#scorenum').textContent === '1', null, { timeout: 15000 });
  check(true, 'the count is answered right: one star, the first of the sheet');
  const done = (await stored(p)).tab['iw1.roll.R0001-A'] || '';
  check(/"done":true/.test(done) && /"marks":\{\}/.test(done), 'once the count is answered the marks are not kept any longer: ' + done);

  /* 10: Fix a mark after the count is answered: the score stands. (The stop card of the page is open now.) */
  await p.waitForTimeout(1500);
  await openMenu(p);
  const tool2 = await p.$('#menu .mtool');
  if (tool2) {
    await p.waitForTimeout(DEAF); await tool2.click(); await p.waitForSelector('#fixm', { timeout: 8000 });
    await p.click('#fixm button[aria-label="Change the mark of Kai"]');
    await p.click('#fixm .fixm-done'); await p.waitForSelector('#fixm', { state: 'detached' });
    await p.waitForTimeout(800);
    check(await p.$eval('#scorenum', n => n.textContent) === '1' && !/^How many/.test(await ask(p)), 'a mark fixed after the count was answered: the score stands and the count is not asked again');
  } else {
    await p.click('#menu .next');
    check(await p.$eval('#scorenum', n => n.textContent) === '1', 'after the count the page is over: the score stands (the menu has no "Fix a mark" any more)');
  }

  /* 4 (b): where the names are, and where they are not */
  const st = await stored(p);
  const out = await p.evaluate(async () => { const S = await import('./js/engine/store.js'); const list = S.sessions(); return { csv: S.toCSV(list), link: await S.shareLink(list).catch(() => ''), n: list.length }; });
  check(holds(st.roster, NAMES).length === 7, 'the names are kept in their own place on the device (iw1.roster)');
  const others = Object.entries(st.all).filter(([k]) => k !== 'iw1.roster').map(([k, v]) => k + '=' + v).join('\n');
  check(!holds(others, NAMES).length, 'no classmate\'s name is in his profile, the settings or the score record ' + holds(others, NAMES).join());
  check(out.n >= 1 && !holds(out.csv, NAMES).length && !/present|absent/i.test(out.csv.replace(/How many people are (here|absent) today\?/g, '')), 'the scores file has no classmate\'s name and no mark in it');
  check(!holds(decodeURIComponent(out.link), NAMES).length, 'the scores link has no classmate\'s name in it');
  const rec2 = JSON.parse(st.all['iw1.sessions'] || '[]'), last = rec2[rec2.length - 1] || {};
  check(last.first === 1 && last.answered === 1 && !holds(JSON.stringify(last), NAMES).length, 'the score record holds one answer so far, the count (' + last.answered + ' written, ' + last.first + ' right at once)');
  /* the scores by what the problems practise: the count is a routine problem, on a line of its own */
  const rt = (last.kinds || []).filter(k => k.routine), sk = (last.kinds || []).filter(k => !k.routine);
  check(rt.length === 1 && rt[0].first === 1 && rt[0].scored >= 1 && sk.length === 3 && sk.every(k => k.first === 0 && k.scored > 0) && (last.kinds || []).reduce((n, k) => n + k.scored, 0) === last.scored,
    'the record adds the scores up by what the problems practise, the routine problems apart: ' + (last.kinds || []).map(k => k.name + (k.routine ? ' (routine)' : '') + ' ' + k.first + '/' + k.scored).join(', '));
  check(/by kind \(of the whole sheet\): Questions 0\/\d+, Count by 10s 0\/\d+, Schedule 0\/\d+, Routine \(routine, teacher-set\) 1\/\d+/.test(out.csv), 'and the scores file says so');
  check(!errors.length, 'no page error ' + errors.join(' | '));
  await close();
}

/* ---------- 11: My class, in the Teacher menu ---------- */
{
  const { p, close } = await tab();
  await p.goto(base + 'index.html?test=1&hover=0#n=Testname'); await p.waitForSelector('#startbtn[data-armed]'); await p.click('#startbtn'); await p.waitForSelector('#menubtn1'); await p.waitForTimeout(DEAF);
  await p.click('#menubtn1'); await p.waitForSelector('#menu:not([hidden])');
  const boxes = await p.$$('#menu .mclass-name');
  check(boxes.length === 7, 'My class has seven boxes for first names');
  await boxes[0].fill('Zoe'); await boxes[1].fill('Sam T.');
  await p.click('#menu .mclass-row:nth-child(1) .mclass-girl');
  let m = await mates(p);
  check(m.map(x => x.name + (x.girl ? ':g' : '')).join() === 'Sam T.,Zoe:g', 'names typed there are kept, A to Z, with the portrait picked: ' + m.map(x => x.name + (x.girl ? ':g' : '')).join());
  await boxes[2].fill('Abcdefghijkl');
  m = await mates(p);
  check(m.length === 2 && await boxes[2].evaluate(n => n.classList.contains('bad')) && /10 letters/.test(await p.$eval('.mclass-note', n => n.textContent)), 'a name that is too long is marked and not kept (and not cut): the list stays as it was');
  await boxes[2].fill('zoe');
  check((await mates(p)).length === 2 && /same name/.test(await p.$eval('.mclass-note', n => n.textContent)), 'the same name twice is not kept');
  await boxes[2].fill('');
  check(await p.$$eval('#menu .mclass [data-armed]', n => n.length) >= 0 && await p.$$eval('#menu .mclass-girl[data-armed]', n => n.length) === 0, 'the portrait switch is for a tap or a click only');
  await close();
}

await browser.close(); srv.close();
console.log(fails.length ? `\nFAIL (${fails.length})` : '\nALL CLASS SHEET CHECKS PASSED');
process.exit(fails.length ? 1 : 0);
