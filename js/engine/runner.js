/* Runs one sheet: problem after problem, with the same response rules for every sheet type.

   A sheet type only draws its problem and says what the targets are; the rules below belong to the engine, so every
   sheet, for every student, scores and rewards the same way.

   THE RULES (see docs/DESIGN.md for the research behind each one)
   1. Only the first pick on a problem is scored. Right on the first try, with no help: a gold star, the climbing
      bells, confetti and praise that names what was done right.
   2. A wrong first pick is told plainly and kindly: a soft low sound, an X on the box, "Not that one. Look again."
      The box fades, the sheet type shows the way once (a short model), and the student picks again.
      Right on this second try: a plain bell and "You fixed it." A smaller reward, never a star.
   3. A second miss: the answer is shown, and the student picks it before going on (so the last thing done on every
      problem is the right answer, done by the student). A quiet "That's it."
   4. Help is always there: the Help button shows the same model before a pick. An answer after Help is marked
      "with help" and is not a star: a plain bell and "You got it with help." A support that shows the answer
      before the pick counts the same way (spec.helped: the aide's "Count aloud" puts the running count on the bills).
   5. Looking comes first: where the sheet type has a look step (touch each bill, touch the clock), the answers open
      after it. It is an action, not a timer.
   6. Problems missed on the first try come back once at the end as practice, with the model shown first. Practice
      is not scored. Guessing makes a sheet longer, careful work makes it shorter.
   7. The celebration at the end is for the goal alone (80% right on the first try, the usual goal). A personal
      best under the goal is told plainly ("That is your best score.") with the calm ending: a score that only beat
      a lower one can come from guessing. Finishing alone gets a calm, honest ending.
   8. Guessing fast and wrong three times in a row brings one calm "Slow down. Look first." pause. Fast guesses are
      counted for the teacher (speed is measured against the student's own careful answers on this sheet).
   9. A problem has one score, also when it asks for several picks (the keys of a calculator, then the total): the
      worst of its responses. A sheet type that wants every pick scored says how many in count(item) (a grid).

   THE VOICE (the teacher's rule of 2026-12-02 for every interactive worksheet: "more minimal voice and narration")
   Every line is written on the page. What the voice says BY ITSELF is set in the Menu ("Voice by itself"):
     count    (the default, the teacher's choice) the problem is read once; where the way is shown with a count
              (after a miss, on Help, in "Do it together", in practice) the voice says that count: "5, 10, 15"
     problem  the problem is read once, nothing else
     none     nothing by itself
   A sheet type says what a line is with ctx.say(text, {role}):
     'problem'  the directions and a problem's own line: read once (not again when the problem comes back in practice)
     'count'    a number of a count that shows the way (every ctx.sayEach is one)
     'asked'    the student or the aide asked for it (a speaker button, "Count aloud"): always said
     no role    everything else (praise, "Not that one.", "Count with me.", "Press 5.", "It is $30."): written only
   An answer is never read aloud by itself before a scored pick (the teacher's rule of 2026-12-02 for every game
   and worksheet: a student who acts fast picks the first answer he hears). The question may be. A count that
   shows the way may end on the answer: it comes only after a miss, on Help, in "Do it together" and in practice
   (the teacher's answer of 2026-12-03).
   A line that is not said stays up long enough for a slow reader to read it (engine/speech.js, readTime: about
   100 words a minute), with its sounds and pictures. Two kinds of line wait only as long as saying them would
   take (sayTime), because nobody has to read them in that time: a problem's own line whose words stand on the
   page, and "Count with me.", which stays up over its count.
   WHAT CAN BE PICKED TO HEAR IT (engine/hear.js), while the student is asked to do something (a look step, the
   answers): the line at the bottom, and the writing a sheet type hands over with ctx.hear(node, lines), which is
   the problem's own writing. Every use is counted for the teacher ("read aloud used").
   Writing whose reading gives him the way to the answer (the sample grid's whole count) is handed over with a
   name for that support, ctx.hear(node, lines, {help: 'sample count heard', helpFrom: 1, hover: false}): he may
   hear it, by a click or a tap only (a pointer that rests on it never starts the reading), and a response that
   is open when a number of the count is said then counts as "with help", like the Help button, and the record
   names the support. A reading that is stopped before its first number is no help.
   WHAT CANNOT: a line that passes by itself (the praise, "Not that one. Look again.", "Let's do this one
   together.", the first line of a model), the directions after their one reading, and whatever is an answer or a
   button. So the line that teaches is never one that passes. A model ends on it and it stays while he picks
   ("Stop at $10.", "9:00 comes next.", "Where tells a place."), and after a second miss the line that tells the
   answer stays with what to do now ("It is $30. Pick it to go on."), until he picks. Two lines that stand
   together at the bottom are read as the two recorded lines they are.

   THE AIDE
   "Skip this problem" works at once, wherever the problem is (a line being said, the look step, a model, the
   answers), and covers every response the problem still has: each one is written in the record as skipped.
   "End sheet" leaves at once; what was answered stays in the scores. A sheet is finished when its last problem is
   answered: leaving in the practice round does not change that.
   While the Menu is open the sheet holds still (holdRun): no new line is said, no wait ends, no model step goes on
   and nothing can be picked, until the Menu closes. The time under the Menu is not the student's time.  */

/* global calm, burst, WINFX */
import { sleep, el, rng, shuffle, Stopped, tidy, sentences } from './util.js';
import { settings, addSession, profile, history, goalOf, metGoal } from './store.js';
import { Snd, awake } from './audio.js';
import { say as speak, sayEach as speakEach, hush, warm, forget, quick, hasClip, sayTime } from './speech.js';
import { arm, disarmAll, pickOne } from './access.js';
import { hearable, canHear } from './hear.js';
import { pointAt, ghostOff } from './ghost.js';
import * as UI from './ui.js';
import { PHRASES, next as phrase, allPhrases } from './phrases.js';
import { TYPES } from '../types/index.js';

const $ = id => document.getElementById(id);
const TOUCH_MS = 260;      // a "touch" in a look step: a short hold, not an answer
const LOOK = { short: 250, normal: 600, long: 1400 };
const PRACTICE_MAX = 4;
const PENALTY_MS = 1100;   // a wrong pick on a snappy sheet: how long the page stays gray (Count the Bugs: at least 1 s)

let run = null;
const shows = new Set();   // what the end page still has to do (the party sounds, its spoken line)
let held = false, heldAt = 0, heldSum = 0;   // the Menu is open; since when; all the time spent under it so far

export const running = () => !!(run && run.alive);

/* A bell that can be rung again and again. Everything that waits inside a run also listens to it, so "End sheet"
   and "Skip this problem" are heard at once, wherever the sheet is. */
function signal() {
  let ring, p = new Promise(f => { ring = f; });
  return { get p() { return p; }, fire() { const f = ring; p = new Promise(g => { ring = g; }); f(); } };
}

/* THE MENU IS OPEN (true) OR HAS CLOSED (false). While it is open a sheet holds still: every ctx.say, ctx.wait and
   ctx.sayEach waits here, so no new line is said, no wait ends and no model step goes on. A line that the Menu cut
   off is not said again: the sheet goes on after it. "End sheet" still ends the sheet at once. */
const gate = signal();
export function holdRun(on) {
  on = !!on;
  if (on === held) return;
  held = on;
  if (on) heldAt = performance.now(); else { heldSum += performance.now() - heldAt; gate.fire(); }
}
const heldMs = () => heldSum + (held ? performance.now() - heldAt : 0);

/* the end page does this a little later, unless the page has been left by then */
export function later(fn, ms) {
  const t = setTimeout(() => { shows.delete(t); fn(); }, ms);
  shows.add(t);
}
function endShow() {
  for (const t of shows) clearTimeout(t);
  shows.clear();
  hush();                    // a line of the end page that he picked to hear stops with the page
  try { const w = $('winstage'); if (w) WINFX.stop(w); } catch (e) { /* the win layer is a bonus */ }
}

/* leave the sheet in the middle (the aide's "End sheet"): what was answered so far stays in the scores, marked not
   finished. It also ends the end page's show, so nothing of an old sheet is seen or heard in the next one. */
export function stopRun() {
  endShow();
  if (!run) return;
  const r = run; run = null; r.alive = false;
  if (r.skip) r.skip();
  r.sig.fire();
  hush(); disarmAll($('play')); Snd.holdStop(); ghostOff();
  $('slow').hidden = true;
}

/* the aide's "Skip this problem". It may be called again and again: once a problem is being skipped, more calls
   change nothing, and between two problems there is nothing to skip. */
export function skipNow() {
  const r = run;
  if (!r || !r.alive || !r.open) return;
  if (!r.skipping) { r.skipping = true; hush(); }
  if (r.skip) r.skip();
  r.sig.fire();
}

/* what is open right now: { sheet, item } (the Teacher menu asks: "Fix a mark" is there on the class sheet only) */
export const nowOpen = () => run && run.alive ? { sheet: run.sheet, item: run.item } : null;

/* The response that is open is to be MADE AGAIN from new facts (an adult changed a mark while the count of the
   marks was open): its ctx.ask ends at once with {out: 'redo'} and nothing is written; the sheet type draws the
   card again and asks again (spec.resume). Between two responses there is nothing to make again. */
export function redoNow() {
  const r = run;
  if (!r || !r.alive || !r.open) return false;
  r.redo = true; if (r.skip) r.skip();
  return true;
}

export async function runSheet(sheet, o = {}) {
  stopRun();
  const type = TYPES[sheet.type];
  if (!type) throw new Error('No sheet type "' + sheet.type + '"');
  const st = settings();
  const seed = o.seed != null ? o.seed : (Date.now() % 2147483647);
  const r = run = { alive: true, sig: signal(), skip: null, open: false, skipping: false, n: 0,
    saidDirections: false, streak: 0, hot: 0, place: { n: 0, at: -1, run: 0 }, fastRun: 0, careful: [], responded: false, woke: false, counted: false,
    readAloud: false, hears: [], helpHeard: null, helps: [], sheet, item: null, redo: false };
  const part = (o.from || 0) > 0;                   // started in the middle (a test switch): never a finished sheet, never a goal
  const items = sheet.items.slice(o.from || 0);
  /* a problem = an item that is scored: not "Do it together" (guided) and not an item that never counts
     (scored: false: an attendance mark of the morning routine). Only problems have a stamp and a score. */
  const scoredItems = items.filter(i => !i.guided && i.scored !== false);
  const counts = scoredItems.map(i => type.count ? type.count(i) : 1);
  let total = counts.reduce((a, b) => a + b, 0);
  const goalPct = sheet.goalPct || 80;
  let goal = goalOf({ scored: total, goalPct });
  /* A SHEET IN PARTS WITH A STOP BETWEEN THEM (sheet.stopBetweenParts: Fill In the Grid, the 5s and then the 10s;
     Alex's card of 12/04/2026 "Yes, add the stop"). Each part has its own score and its own goal: the score at the
     top counts the part that is open, and after the last problem of a part a calm card shows that part's score with
     "Stop here" and "Go on: <next part>". Stop here ends the sheet there: a finished session of the parts done.
     Never on a start in the middle (a test switch). */
  const partOf = it => it.part || 0;
  const byPart = !part && !!sheet.stopBetweenParts && Array.isArray(sheet.parts) && sheet.parts.length > 1;
  const partList = byPart ? sheet.parts.map((p, ix) => {
    const scored = scoredItems.reduce((a, it, k) => a + (partOf(it) === ix ? counts[k] : 0), 0);
    return { name: p.short || p.name || p.label, scored, first: 0, goal: goalOf({ scored, goalPct }) };
  }) : [];
  /* sheet.kinds (the morning routine): what each problem practises (item.practises), so the scores can be added up
     by kind, with the teacher-set routine problems (kind.routine) on a line of their own */
  const kindList = Array.isArray(sheet.kinds) ? sheet.kinds.map(kd => ({ id: kd.id, name: kd.name, routine: !!kd.routine, first: 0,
    scored: scoredItems.reduce((a, it, k) => a + (it.practises === kd.id ? counts[k] : 0), 0) })).filter(kd => kd.scored) : [];
  const stripSet = k => {
    if (!byPart) return UI.scoreSet(session.first, goal, total);
    const p = partList[k >= 0 ? partOf(scoredItems[k]) : r.partNow];
    UI.scoreSet(p.first, p.goal, p.scored);
  };
  /* sheet.stampsByPart (the morning routine): the stamps at the top are the open part's problems only, numbered
     from 1 like the questions of its page; in the practice round, all of the sheet's again */
  const stampsOf = p => {
    if (!byPart || !sheet.stampsByPart) return;
    const ks = scoredItems.map((it, k) => partOf(it) === p ? k : -1).filter(k => k >= 0);
    if (ks.length) UI.stampsShow(ks[0], ks.length);
  };
  r.partNow = 0; r.stoppedAfter = '';
  const session = r.session = {
    v: 1, id: Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36),
    sheet: sheet.id, title: sheet.title, type: sheet.type, packet: profile().packet || '', student: profile().name || '',
    start: new Date().toISOString(), end: null, secs: 0, done: false,
    mode: st.hover ? 'hover' : 'click', dwellMs: st.dwellMs, supports: [], goalPct,
    scored: total, answered: 0, first: 0, helped: 0, fixed: 0, shown: 0, skipped: 0, pct: 0,
    fast: 0, slowDowns: 0, tts: 0, clicks: 0, holds: 0, missed: [], asks: [], seed
  };
  const t0 = performance.now(), h0 = heldMs();
  const stage = $('stage');
  const outcomes = scoredItems.map(() => []);      // per scored problem: the outcome of each of its scored responses
  const closed = scoredItems.map(() => false);     // a problem with one score: that score has been written
  const stamped = scoredItems.map(() => false);    // the problem has its stamp
  const marks = [];                                // every score in order: the stamps of the end page

  const alive = () => { if (!r.alive) throw new Stopped(); };
  /* the Menu is open: stay here until it closes */
  const hold = async () => { while (held && r.alive) await Promise.race([gate.p, r.sig.p]); alive(); };

  /* Wait for p, but never past "End sheet" (Stopped is thrown through the sheet type at once) or "Skip this
     problem" (the wait ends at once, and so does every wait after it until the problem is over). A wait that ends
     while the Menu is open goes on until the Menu closes. */
  const until = async p => {
    alive();
    let over = false;
    const q = Promise.resolve(p).then(v => { over = true; return v; });
    q.catch(() => { over = true; });
    while (!over && r.alive && !r.skipping) await Promise.race([q, r.sig.p]).catch(() => {});
    await hold();
    if (over) return q;
  };

  /* WHAT THE VOICE SAYS BY ITSELF (see THE VOICE at the top). Asked every time, so a change in the Menu in the
     middle of a sheet works from the next line on. */
  const level = () => st.narration === 'none' || st.narration === 'problem' ? st.narration : 'count';
  const aloud = role => role === 'asked' || (role === 'problem' && level() !== 'none' && !ctx.practice) || (role === 'count' && level() === 'count');
  const voiced = opt => aloud(opt && opt.role) ? opt : Object.assign({}, opt, { mute: true });

  /* WRITING HE CAN PICK TO HEAR, while he is asked to do something (a look step, the answers): the coach line
     (whatever it shows) and the writing the sheet type handed over for this problem. Something that is a target
     of its own right now (a price tag that is to be touched) is left alone. Returns the function that takes it back. */
  const heard = () => { session.tts++; save(); };
  /* the line at the bottom as the voice has it recorded: the whole line, or, where two lines stand together
     ("It is $30. Pick it to go on."), one sentence after the other */
  const recorded = text => { const parts = sentences(text); return hasClip(text) || parts.length < 2 || !parts.every(hasClip) ? [text] : parts; };
  function hearOn() {
    if (!canHear()) return () => {};
    const offs = [];
    const line = $('coachtext');
    if (line) {
      // A generated way has no clip, even when its numbers happen to match an older recording.
      const deviceWay = () => r.item && r.item.wayVoice === 'device' && line.textContent === r.item.way;
      offs.push(hearable(line, () => deviceWay() ? [line.textContent] : recorded(line.textContent), { onHeard: heard, hover: !deviceWay(), get device() { return deviceWay(); } }));
    }
    for (const h of r.hears) {
      if (!h.node.isConnected || h.node.hasAttribute('data-armed')) continue;
      /* writing that gives the way to the answer when it is read (h.help names that support): the response that
         is open now will count as "with help", from the moment the reading reaches the line that gives the way
         (h.helpFrom: the first number of a count, not the words before it). A reading that is cut off before
         that line has given nothing away, and is only counted as a use of the voice. */
      const each = h.help ? k => { if (k >= (h.helpFrom || 0)) r.helpHeard = h.help; if (h.each) h.each(k); } : h.each;
      offs.push(hearable(h.node, h.lines, { onHeard: heard, each, end: h.end, hover: h.hover, device: h.device }));
    }
    return () => offs.forEach(f => f());
  }
  /* do these words stand on this problem's page? (the sheet type handed that writing over with ctx.hear, so he can
     pick it to hear it while the voice is on) */
  const onPage = text => {
    const t = tidy(text);
    return r.hears.some(h => h.node.isConnected && Array.isArray(h.lines) && tidy(h.lines.join(' ')) === t);
  };

  /* The record is written after every response. A sheet that was opened and left with no answer picked leaves no
     record: that is not a session. How the answers were picked and which supports were on are worked out here,
     so a change made in the Menu in the middle of a sheet is in the record. */
  const save = () => {
    if (!r.responded) return;
    session.secs = Math.round((performance.now() - t0 - (heldMs() - h0)) / 1000);
    session.pct = total ? Math.round(session.first / total * 100) : 0;
    if (session.done) session.end = new Date().toISOString();
    session.mode = session.holds && session.clicks ? 'both' : session.holds ? 'hover' : session.clicks ? 'click' : st.hover ? 'hover' : 'click';
    session.dwellMs = st.dwellMs;
    if (awake()) r.woke = true;
    session.supports = r.counted ? ['count aloud on'] : [];              // what happened, not what the switch says now: "Count aloud" gave him a count
    session.supports.push(...r.helps);                                   // writing he picked to hear that gave him the way ("sample count heard")
    if (r.readAloud) session.supports.push('problems read aloud');       // what happened, not what the switch says now: a problem was read to him
    else if (!st.voice || !st.sounds) session.supports.push('voice off');
    else if (!r.woke) session.supports.push('no sound');                // nobody ever tapped: the sheet was done with no sound at all
    if (r.touched) session.supports.push('touch first');
    if (quick || st.marks) session.supports.push('test mode');           // a test link was used: the record says so
    if (part) session.supports.push('part of the sheet only');
    if (r.stoppedAfter) session.supports.push('stopped after ' + r.stoppedAfter);
    if (byPart) session.parts = partList.slice(0, r.partNow + 1).map(p => ({ name: p.name, scored: p.scored, first: p.first, goal: p.goal }));
    if (kindList.length) session.kinds = kindList.map(kd => ({ name: kd.name, scored: kd.scored, first: kd.first, routine: kd.routine }));
    addSession(session);
  };

  /* one score is written: the counters, the score strip and its bump */
  function tally(out, k) {
    session.answered++;
    if (byPart && out === 'first') partList[partOf(scoredItems[k])].first++;
    if (out === 'first') { const kd = kindList.find(x => x.id === scoredItems[k].practises); if (kd) kd.first++; }
    /* the sheet is finished the moment its last score is written (not after the praise for it): a page closed
       during that praise must not leave a finished sheet marked "not finished" */
    if (session.answered >= total && !part) session.done = true;
    if (out === 'first') session.first++; else if (out === 'help') session.helped++; else if (out === 'fixed') session.fixed++;
    else if (out === 'shown') session.shown++; else session.skipped++;
    marks.push(out);
    /* "N in a row" counts scores, like the star counter beside it: a problem typed with five right keys is one */
    if (out === 'first') r.streak++; else r.streak = 0;
    if (run !== r) return;                           // the sheet was left ("End sheet" wrote a last score): the strip belongs to the next one
    stripSet(k);
    if (out === 'first') UI.scoreBump();
    UI.streakSet(r.streak);
  }

  /* A problem that counts once but asks several times (type the keys, then pick the total) gets its one score when
     its last response is done: the worst thing that happened in it, in the same order as its stamp. */
  const worst = list => list.includes('skip') ? 'skip' : list.includes('shown') ? 'shown' : list.includes('fixed') ? 'fixed' : list.includes('help') ? 'help' : 'first';
  function close(k) { if (!closed[k]) { closed[k] = true; tally(worst(outcomes[k]), k); } }

  /* One scored response is over: it goes into the record. w = {rt, how, picks, what, more, wrong}.
     A problem with several scores (a grid: one for each blank) is scored response by response. */
  function record(k, out, w = {}) {
    const item = scoredItems[k], picks = w.picks || [];
    outcomes[k].push(out);
    if (picks.length) r.responded = true;
    if (out !== 'first') r.hot = 0;
    /* "missed" lists the responses whose first pick was wrong, with what was picked */
    if (w.wrong) session.missed.push((item.label || item.id) + (w.what ? ' ' + w.what : '') + ': picked ' + picks.join(', then '));
    session.asks.push({ i: item.id, out, rt: w.rt || 0, how: w.how || '', picks: picks.slice() });
    if (counts[k] !== 1) tally(out, k); else if (!w.more) close(k);
    save();
  }

  /* the stamp for a finished problem: the worst thing that happened in it decides */
  function finishProblem(k, fromEl) {
    if (stamped[k]) return Promise.resolve();
    stamped[k] = true;
    const list = outcomes[k];
    const state = list.includes('skip') || list.includes('shown') ? 'shown' : list.includes('fixed') ? 'fixed' : list.includes('help') ? 'help' : 'star';
    if (state === 'star') return UI.flyStar(fromEl, k).then(() => { if (run === r) UI.stampSet(k, 'star'); });
    UI.stampSet(k, state);
    return Promise.resolve();
  }

  /* A problem is over. If it was skipped, every score it still has is written as skipped, also when its sheet type
     asked for no more responses. Every problem that was answered or skipped has its stamp. */
  function settle(k) {
    const list = outcomes[k];
    if (r.skipping) {
      if (counts[k] !== 1) while (list.length < counts[k]) record(k, 'skip');
      else if (!closed[k]) { if (list.includes('skip')) { close(k); save(); } else record(k, 'skip'); }
    } else if (counts[k] === 1 && list.length && !closed[k]) { close(k); save(); }
    if (list.length) finishProblem(k, null);
  }

  const ctx = {
    sheet, settings: st, stage, rand: rng(seed), practice: false, item: null, el, snd: Snd,
    phrases: PHRASES,
    /* is hover picking on right now? (asked every time: the aide may change it in the Menu in the middle of a sheet) */
    get hover() { return !!st.hover; },
    /* can the voice read anything right now? (the voice and the sounds are on in the Menu) */
    get reads() { return canHear(); },
    /* the pointer that shows the way glides to this element and taps it: in "Do it together" and in practice only
       (engine/ghost.js). A sheet type calls it for each thing its count names, as it is counted. */
    point(node) { if (ctx.item && (ctx.item.guided || ctx.practice)) pointAt(node); },
    async wait(ms) { alive(); if (r.skipping) return; await until(sleep(quick ? Math.min(ms, 20) : ms)); },
    /* one line: always written (the coach line); said aloud only when its role is one the voice says by itself.
       A line that is not said waits a reader's time, because it passes. Two kinds of line do not have to be read
       in the time they take, and wait only as long as saying them would take: a problem's own line whose words
       stand on the page (the sheet type handed that writing over with ctx.hear: he reads it, or picks it to hear
       it, while the answers are open), and a line that stays up over what follows it (opt.stays: "Count with
       me." over its count). */
    async say(text, opt) {
      alive(); if (!text) return; await hold(); if (r.skipping) return;
      const o = Object.assign({}, voiced(opt));
      if (!o.mute && o.role === 'problem' && canHear() && awake()) r.readAloud = true;
      if (o.silentMs == null && (o.stays || onPage(text))) o.silentMs = sayTime(text);
      await until(speak(text, o));
    },
    /* a count ("5, 10, 15") that shows the way, number by number. opt.role 'count' (the default) or 'text' (only shown) */
    async sayEach(words, fn, gap, opt) {
      alive(); await hold(); if (r.skipping) return;
      const n = r.n;                                 // a count that is cut off must never go on in the next problem
      const role = (opt && opt.role) || 'count', o = aloud(role) ? { role } : { mute: true };
      await until(speakEach(words, fn, gap, async () => { await hold().catch(() => {}); return r.alive && r.n === n && !r.skipping; }, o));
    },
    /* writing of this problem's page that he can pick to hear (see engine/hear.js). lines: the recorded lines to
       read (a list, or a function). opt.each(k) runs as line k starts, opt.end() when the reading is over.
       opt.hover false: only a click or a tap reads it. Never hand over something that is an answer.
       opt.help: a short name for the teacher's record, for writing whose reading gives him the way to the answer
       (a whole count that has the missing number in it). He may still hear it; a scored response that is open
       when he does then counts as "with help", never as a star, and the record carries the name.
       opt.helpFrom: the first line of the reading that gives the way (default 0, the whole reading): a reading
       that is cut off before it is no help. Hand such writing over with hover false, so that a pointer that
       only rests on it never starts the reading by itself: he asks for it with a click or a tap. */
    hear(node, lines, opt = {}) { if (node) r.hears.push({ node, lines, each: opt.each, end: opt.end, hover: opt.hover, help: opt.help, helpFrom: opt.helpFrom, device: opt.device }); },
    coach: UI.coach,
    /* the response that is open is made again from new facts (see redoNow) */
    redo: () => redoNow(),
    confetti: UI.confettiAt,
    warm,
    /* The printed order, or a new order for this session (so "the second box" is not something to remember).
       right: the right one of the list, or a test for it. With it the right answer is never in the same place more
       than twice in a row, so picking a place by habit cannot pay several times running (DESIGN.md, "Where the
       right answer sits"). */
    order(list, keep, right) {
      if (keep || sheet.fixedOrder) return list.slice();
      const out = shuffle(list, ctx.rand);
      if (right === undefined || out.length < 2) return out;
      let at = out.findIndex(typeof right === 'function' ? right : v => v === right);
      if (at < 0) return out;
      const p = r.place, same = p.n === out.length;
      if (same && p.at === at && p.run >= 2) {                           // a third time in the same place: one of the other places, each as likely
        const to = (at + 1 + Math.floor(ctx.rand() * (out.length - 1))) % out.length;
        [out[at], out[to]] = [out[to], out[at]];
        at = to;
      }
      r.place = { n: out.length, at, run: same && p.at === at ? p.run + 1 : 1 };
      return out;
    },
    note(key, by) { session[key] = (session[key] || 0) + (by || 1); },

    /* LOOK STEP: every one of these things must be touched once before the lesson goes on (hover: a short hold on
       each; a click counts too). Click-only students are not asked for the extra clicks: the step is skipped.
       Resolves with true when every one was touched. */
    async openQuestion(node, line) {
      alive();
      node.classList.add('touchme');
      node.setAttribute('role', 'button'); node.tabIndex = 0;
      let off = () => {}, done = false;
      const opened = new Promise(resolve => {
        off = arm(node, () => { done = true; off(); resolve(); }, { dwellMs: st.dwellMs || 1500, tone: false, gate: false });
      });
      try {
        while (!done && !r.skipping) await until(Promise.race([opened, gate.p]));
        if (!r.skipping) ctx.say(line, { role: 'problem', caption: false }).catch(() => {});
      } finally { off(); node.classList.remove('touchme'); node.removeAttribute('role'); node.removeAttribute('tabindex'); }
    },

    async touchAll(nodes, opt = {}) {
      alive();
      if (!st.hover || !st.touchFirst || ctx.item.guided || ctx.practice) return false;
      nodes = Array.from(nodes || []);
      if (!nodes.length || r.skipping) return false;                    // nothing to touch: nothing to wait for
      r.touched = true;                                                 // a support: it is written in the record
      let n = 0;
      const offs = [];
      try {
        const all = new Promise(resolve => {
          nodes.forEach((node, k) => {
            node.classList.add('touchme');
            const off = arm(node, () => {
              off(); node.classList.remove('touchme'); node.classList.add('touched'); n++;
              if (opt.onTouch) opt.onTouch(node, k, n); else Snd.found(n);
              if (n === nodes.length) resolve();
            }, { dwellMs: TOUCH_MS, tone: false, gate: false });
            offs.push(off);
          });
          offs.push(hearOn());                                          // the line that says what to touch can be picked to hear it
        });
        /* The aide may switch the look step off in the Menu while it waits ("Touch first" off, "Click only"):
           then it is over at once (the Menu closing rings the gate, and the switches are asked again). */
        while (n < nodes.length && !r.skipping && st.hover && st.touchFirst) await until(Promise.race([all, gate.p]));
      } finally {
        offs.forEach(f => f());
        nodes.forEach(node => node.classList.remove('touchme'));
      }
      return n === nodes.length;
    },

    /* ONE RESPONSE. spec:
         targets   [{el, correct, label}]  the things that can be picked (label is for the teacher's record)
         say       this problem's own line, read before the answers open (sayRole: 'text' = only written).
                   Right after the directions it is left out, unless sayAlways (said there too) or writeAlways
                   (written there, not said)
         onPage    true when the page itself shows the line large (a question card): it is still said, but not
                   written a second time at the bottom, and the line at the bottom is emptied for it
         look      async fn: the look step (usually ctx.touchAll)
         model     async fn({guided, wrong}): show the way (a count in it is said while it is shown). Used for
                   "Do it together", after a first miss, in practice, and by the Help button
         helped    fn(): true when the look step has shown him the answer (a support): the response then counts
                   as "with help", never as a star. The same holds when he picks writing to hear that was
                   handed over with ctx.hear(..., {help}) while this response is open
         reveal    async fn(): after a second miss, show the way to the answer
         praise    words for a first-try right answer (name what was done right)
         onRight   async fn(target, outcome): the sheet type's own effect when the right answer is picked
         light     true for many small responses in a row (a grid): quick feedback, no confetti, no long praise
         more      true when the same problem has another scored response after this one
         scored    false for a response that never counts
         pickIt    this sheet type's own words for "Pick it to go on." after a second miss, where "it" would
                   name nothing on the page ("Pick Pay to go on.")
         neutral   true for a pick that has NO right or wrong (an attendance mark: he marks what he sees in the
                   room, the iPad cannot know it). Whatever is picked is taken: no check, no X, no star, no
                   confetti, no sound of right or wrong (a soft tick), nothing in the record. after(target) gives
                   the line that is written then. Help shows the model and counts for nothing. In "Do it
                   together" the model's pick is still shown (target.correct), but it gets no check either
         sayDevice true when the problem's line holds a name from this device's class list: it is read by the
                   device's own voice only (engine/speech.js), once, like every problem
         before    a line said before the problem's own line (a card's one recorded line that names nobody)
         opened    fn(): called when the answers open for the first time
         resume    {picks, tries}: the same response asked again after ctx.ask gave {out: 'redo'} (redoNow): its
                   lines are not said again, and what was picked before still counts (a miss stays a miss)
       A target may also carry point: the element the pointer of "Do it together" rests on (the picture of an
       answer, so the word under it stays readable).
       A RESPONSE IN STEPS (a payment: he touches each bill, then picks Pay). A target may carry:
         step      fn(how): picking this target is a STEP, not an answer: no try, no score, nothing is said. The
                   sheet type marks what was touched, at once (the engine does not wait for it), and the same
                   answers stay open: they do not fade, the sound of the answers opening is not played again,
                   and the response time keeps running. A step is counted with the picks (holds, clicks)
         state     fn(): asked every time the answers open and after every step: 'open' (it can be picked),
                   'wait' (it looks like the others but cannot be picked now) or 'locked' (faded: Pay, while no
                   bill is touched). A target without it is open
         again     true for an answer that stays after a wrong pick (there is one Pay card: it has to be picked
                   again). Its wrong mark goes when the answers open again. A wrong answer without it leaves
         once      true while a pointer that is resting on the target must not pick it by a hold (it has to
                   leave the target first): the bill that was just touched, the bill that was just put back
         mark      fn(): test links only: 'ok', 'x' or '' for the robot, asked like state
         correct, label   may change with the steps (getters): both are read once, at the moment of the pick.
                   What the FIRST pick was (right or wrong) is kept from that moment; the record, "End sheet"
                   and the fast-guess check use what was kept, never the target's "correct" of a later moment
       Resolves with {out: 'first'|'help'|'fixed'|'shown'|'skip'|'guided', tries, rt}.
       While the aide's skip is on, it resolves with {out: 'skip'} at once. */
    async ask(spec) {
      alive();
      const item = ctx.item, guided = !!(item.guided || ctx.practice), scored = !guided && spec.scored !== false && item.scored !== false;
      const neutral = !!spec.neutral, resume = spec.resume || null;
      const snappy = !!(spec.snappy || sheet.snappy);
      const k = scoredItems.indexOf(item);
      const all = spec.targets || [];
      all.forEach(t => { t.el.classList.add('tgt', 'locked'); t.el.classList.remove('yes', 'no', 'soft', 'show', 'rest', 'live'); });
      /* test mode (or ?marks=1, a robot at real speed) only: lets a test robot find the right and wrong answers */
      const marked = quick || st.marks;
      const setMark = t => { const m = t.mark ? t.mark() : (t.correct ? 'ok' : 'x'); if (m) t.el.dataset.t = m; else delete t.el.dataset.t; };
      if (marked) { all.forEach(setMark); delete stage.dataset.tries; delete stage.dataset.steps; }
      const help = $('helpbtn');
      r.helpHeard = null;                                                      // what he hears from here on belongs to this response
      if (!r.skipping && !resume) {
        /* the sheet's directions once, then this problem's own line (not both in a row: at the first problem the
           directions say what its own line says. A type whose line is not in the directions, a story problem or a
           question, asks for both with sayAlways. A type whose line names something the directions do not, a
           price, has it written there without the voice: writeAlways).
           These two are "the problem": the voice reads them once. Every other line here is only written. */
        const own = { role: spec.sayRole || 'problem' };
        if (spec.sayDevice) own.device = true;
        /* spec.onPage (the morning routine, Alex 12/07/2026: "the question is overlapping ..."): the question is
           written on the page itself, large, and can be picked there to hear it, so it is not written a second
           time at the bottom. The voice reads it once all the same. The line at the bottom is emptied for it. */
        if (spec.onPage) own.caption = false;
        let said = false;
        /* a snappy sheet that opens with a "Do it together" still says its directions and the cue once (Alex 12/04) */
        if (snappy && !(guided && item.guided && !ctx.practice && !spec.again && !r.saidDirections)) {
          /* SNAPPY (the teacher, 12/11/2026, word bank sheets): nothing waits at the start of a question. The
             directions are written at the bottom, and the problem is read when he taps it (the sheet type gates
             the answers on that tap). No timed look. */
          if (!r.saidDirections) { UI.coach(sheet.directions); r.saidDirections = true; }
        } else {
        if (!r.saidDirections) { said = true; await ctx.say(sheet.directions, { role: 'problem' }); r.saidDirections = !r.skipping; }
        const ownLine = async () => {
          if (spec.before) await ctx.say(spec.before, { role: 'problem' });
          if (!spec.say) return;
          if (!said || spec.sayAlways) { if (spec.onPage) UI.coach('', '', true); await ctx.say(spec.say, own); }
          else if (spec.writeAlways) await ctx.say(spec.say, Object.assign({}, own, { mute: true }));
        };
        if (guided) {
          /* "Do it together" (Alex, 12/04/2026): right after the directions the voice says the cue, once, as part of
             the problem, and the example starts at once: with the voice off for it, it waits only as long as saying
             it would take, never a reader's time, so he is not left trying to pick while nothing can be picked */
          if (!spec.again) {
            if (item.guided && !ctx.practice) await ctx.say(PHRASES.together, { role: 'problem', silentMs: sayTime(PHRASES.together) });
            else await ctx.say(PHRASES.help);
          }
          await ownLine();
          if (spec.model && !r.skipping) await spec.model({ guided: true });
        } else {
          await ownLine();
          if (spec.look && !r.skipping) await spec.look();
        }
        await ctx.wait(spec.light ? 120 : LOOK[st.look] || LOOK.normal);
        }
      }

      let tries = resume ? resume.tries || 0 : 0, helped = !!((resume && resume.helped) || (!guided && spec.helped && spec.helped())),
        shown = !!(resume && resume.shown), rt = resume ? resume.rt || 0 : 0, how = resume ? resume.how || '' : '',
        firstPick = resume ? resume.firstPick || null : null, out = '';
      if (helped && !(resume && resume.helped)) r.counted = true;                                            // "Count aloud" gave him the count: a support that was really used, so it is in the record
      let written = false;                                                     // this response is in the record
      const picks = resume ? (resume.picks || []).slice() : [];
      let live = shown ? all.filter(t => t.correct) : all.slice();
      if (shown) live.forEach(t => t.el.classList.add('show'));
      /* a response in steps: was the last pick a step; the steps since the answers opened, by hold and by click;
         all steps (for a test robot); when the answers opened and how long the Menu had been open by then; what
         the first pick was at its own moment (right or wrong), and how many holds and clicks it took in all */
      let stepped = false, sinceH = 0, sinceC = 0, steps = 0, tOpen = 0, hOpen = 0,
        firstRight = !!(resume && resume.firstRight), firstH = resume ? resume.firstH || 0 : 0, firstC = resume ? resume.firstC || 0 : 0;
      let sinceDwell = 0;                                                     // the hold time used for each step, before a Menu change can replace it
      try {
      while (true) {
        if (r.skipping || !live.length) { out = 'skip'; break; }                // the aide skipped the problem (or there is nothing that could be picked: never wait for that)
        const open = [];
        live.forEach((t, i) => {
          const s = t.state ? t.state() : 'open';
          if (t.again) t.el.classList.remove('no', 'soft');                     // an answer that stays after a wrong pick: its mark goes as the answers open again
          t.el.classList.toggle('locked', s === 'locked');
          if (s !== 'locked') t.el.classList.add('live');
          t.el.style.setProperty('--i', i);
          if (s === 'open') open.push(t);
          if (marked && t.mark) setMark(t);
        });
        /* "Do it together" and practice: the right next pick blinks, the pointer rests on it, the other targets
           that are open go pale, until he picks it (Alex's card of 12/04/2026). The right next pick is what a
           test robot is told is right (t.mark), or else the right answer. Its t.hint, if any, is written at the
           bottom ("Press 1."). */
        if (guided) {
          const isNext = t => (t.mark ? t.mark() === 'ok' : !!t.correct);
          const next = open.find(isNext);
          live.forEach(t => { t.el.classList.toggle('guide', t === next); t.el.classList.toggle('pale', !!next && t !== next && !t.el.classList.contains('locked')); });
          if (next) { pointAt(next.point || next.el); if (next.hint) UI.coach(next.hint); } else ghostOff();
        }
        if (tries === 0 && !spec.light && !stepped && !resume) Snd.open();
        if (tries === 0 && !stepped && spec.opened) spec.opened();                // the answers open for the first time: the sheet type's own moment (a look-first line goes)
        const canHelp = !!spec.model && !shown && !guided && !helped;
        help.hidden = !canHelp;
        if (!open.length && !canHelp) { out = 'skip'; break; }                  // nothing can be picked and nothing can open it: never wait for that
        const set = open.map(t => ({ el: t.el, t, once: !!t.once }));
        if (canHelp) set.push({ el: help, t: 'help' });
        /* after a step the response time keeps running: the clock and the Menu's time are both kept from the
           moment the answers opened, so the time under the Menu is taken off whichever touch it fell in */
        if (!stepped) { tOpen = performance.now(); hOpen = heldMs(); sinceH = 0; sinceC = 0; sinceDwell = 0; }
        stepped = false;
        const picking = pickOne(set, { onCancel: f => { r.skip = f; } });
        if (r.redo) r.skip(); // A fix made during speech/model waits is consumed before a pick can be accepted.
        const offHear = hearOn();                                               // the writing can be picked to hear it, for as long as the answers are open
        let got;
        try { got = await picking; } finally { offHear(); all.forEach(t => t.el.classList.remove('guide', 'pale')); }
        r.skip = null; help.hidden = true;
        alive();
        if (got && got.target.t !== 'help' && got.target.t.step) {              // a step (a bill is touched): no answer, no try. The same answers stay open
          session[got.how === 'hover' ? 'holds' : 'clicks']++;
          got.target.t.step(got.how);
          stepped = true; steps++;
          if (got.how === 'hover') { sinceH++; sinceDwell += st.dwellMs; } else sinceC++;
          if (marked) stage.dataset.steps = String(steps);
          continue;
        }
        all.forEach(t => t.el.classList.add('locked'));
        if (!got && r.redo && !r.skipping) { r.redo = false; return { out: 'redo', tries, picks: picks.slice(), helped, shown, rt, how, firstPick, firstRight, firstH, firstC }; }   // made again from new facts (redoNow): nothing is written
        r.redo = false;
        if (!got) { out = 'skip'; break; }                                     // the aide skipped it
        if (r.helpHeard) {                                                      // he picked writing to hear that gave him the way (the sample's count): "with help", and the record says which support
          if (!guided) { helped = true; if (!r.helps.includes(r.helpHeard)) r.helps.push(r.helpHeard); }
          r.helpHeard = null;
        }
        if (got.target.t === 'help' && neutral) {                               // Help where nothing is right or wrong: the way is said again, and it counts for nothing
          Snd.chime(); await spec.model({ guided: false, help: true });
          continue;
        }
        if (got.target.t === 'help') {                                          // asked for help: show the way, then go on waiting
          helped = true; UI.coach(PHRASES.help); Snd.chime();
          await spec.model({ guided: false, help: true });
          continue;
        }
        const t = got.target.t;
        const right = !!t.correct;                                              // read once, now: where touches decide what is right, it is not the same a moment later
        tries++; picks.push(t.label != null ? t.label : '?');
        if (tries === 1) {
          rt = Math.round(performance.now() - tOpen - (heldMs() - hOpen)); how = got.how; firstPick = t; firstRight = right;
          firstH = sinceH + (how === 'hover' ? 1 : 0); firstC = sinceC + (how === 'hover' ? 0 : 1);
          /* Keep the speed of this answer too, even if End sheet comes during its correction. */
          if (scored) {
            const fast = !firstRight && isFast(rt, firstH, firstC, sinceDwell + (how === 'hover' ? st.dwellMs : 0));
            if (fast) { session.fast++; r.fastRun++; } else r.fastRun = 0;
          }
        }
        session[got.how === 'hover' ? 'holds' : 'clicks']++;
        if (marked) stage.dataset.tries = String(tries);

        if (right && neutral && !guided) {
          /* a pick with no right or wrong: it is taken as it is. No check, no star, no praise, nothing written
             in the record; the line says what was marked, in writing only */
          out = 'marked';
          live.forEach(x => { if (x !== t) x.el.classList.add('rest'); });
          Snd.tick();
          const fx = spec.onRight ? spec.onRight(t, out) : null;
          const line = spec.after ? spec.after(t) : null;
          if (line && line.written) UI.coach(line.text);                           // written only: an answer is never read aloud
          await Promise.all([line && line.text && !line.written ? ctx.say(line.text, { role: line.role, kind: line.kind || '', device: !!line.device }) : ctx.wait(line && line.written ? 900 : 500), fx]);
          break;
        }
        if (right) {
          out = guided ? 'guided' : shown ? 'shown' : tries > 1 ? 'fixed' : helped ? 'help' : 'first';
          if (!neutral) t.el.classList.add('yes');
          live.forEach(x => { if (x !== t) x.el.classList.add('rest'); });
          if (out === 'first') {
            r.hot++; r.careful.push(rt);                                 // the bells climb with every right first pick
            Snd.right(r.hot);
            if (!spec.light) UI.confettiAt(t.el, 16 + Math.min(r.hot, 5) * 6);
          } else if (out === 'guided') Snd.ding();
          else if (out === 'shown') Snd.shown();
          else Snd.fixed();
          const row = r.streak;
          if (scored) { written = true; record(k, out, { rt, how, picks, what: spec.what, more: spec.more, wrong: !firstRight }); }
          const rowUp = r.streak > row;                                  // this pick gave a star: the row of stars grew
          const fx = spec.onRight ? spec.onRight(t, out) : null;
          const words = out === 'first' ? (spec.praise || phrase('right'))
            : out === 'guided' ? (ctx.practice ? phrase('right') : (spec.praise || PHRASES.guidedDone))
              : out === 'shown' ? PHRASES.shownDone : out === 'help' ? PHRASES.helped : phrase('fixed');
          const kind = out === 'first' || out === 'guided' ? 'good' : '';
          const star = scored && !spec.more ? finishProblem(k, t.el) : null;
          if (snappy) {
            /* right is instant: the line is written at the same moment and never holds the page */
            UI.coach(words, kind);
            if (rowUp && (r.streak === 3 || r.streak === 5 || r.streak === 8)) Snd.streak(r.streak);
            if (star) star.catch(() => {});                         // the star flies on its own; the next question does not wait for it
            await fx;
            break;
          }
          await Promise.all([ctx.say(words, { kind }), fx, star]);
          if (rowUp && !spec.light && (r.streak === 3 || r.streak === 5 || r.streak === 8)) {
            Snd.streak(r.streak); await ctx.say(PHRASES['streak' + r.streak], { kind: 'good' });
          }
          if (item.guided && !ctx.practice && !spec.more) await ctx.say(PHRASES.yourTurn);
          break;
        }

        if (neutral) {
          /* the modelled mark (his own row in Do it together) and he picked the other one: no X, no wrong sound,
             no "try again". The way is shown again and the same two answers stay open */
          Snd.tick();
          if (spec.model) await spec.model({ guided, wrong: t });
          continue;
        }
        /* wrong */
        t.el.classList.add('no'); Snd.wrong();
        if (scored && tries === 1) { r.streak = 0; r.hot = 0; UI.streakSet(0); }
        const line = phrase('wrong');
        if (snappy) await penalty(line);
        else await Promise.all([ctx.say(line, { kind: 'bad' }), ctx.wait(700)]);
        t.el.classList.add('soft');
        if (!t.again) live = live.filter(x => x !== t);                         // a wrong answer leaves, unless it is the one card that has to be picked again (Pay)
        if (r.skipping) continue;
        if (tries === 1 && live.length > 1) {
          if (spec.model) await spec.model({ guided: false, wrong: t });
        } else {
          shown = true; Snd.reveal();
          if (spec.reveal) await spec.reveal(); else await ctx.say(PHRASES.reveal);
          live = all.filter(x => x.correct);
          if (r.skipping) continue;
          live.forEach(x => { x.el.classList.remove('soft', 'no'); x.el.classList.add('show'); });
          /* the line that tells the answer stays, with what to do now, until he picks: he reads it in his own
             time, and can pick it to hear it ("It is $30. Pick it to go on.") */
          const told = tidy(($('coachtext') || {}).textContent || ''), pickIt = spec.pickIt || PHRASES.pickIt;
          UI.coach(told && told !== pickIt ? told + ' ' + pickIt : pickIt);
        }
      }
      } catch (e) {
        /* "End sheet" in the middle of a response whose first pick was wrong: that pick must not be lost. It goes
           into the record with what was picked, as a response that was not finished (skipped). */
        if (e instanceof Stopped && scored && firstPick && !firstRight && !written) {
          written = true;
          record(k, 'skip', { rt, how, picks, what: spec.what, more: spec.more, wrong: true });
        }
        throw e;
      }
      all.forEach(t => t.el.classList.add('locked'));

      if (out === 'skip' && scored) {
        written = true;
        record(k, 'skip', { rt, how, picks, what: spec.what, more: spec.more, wrong: !!firstPick });
        if (!spec.more) await finishProblem(k, null);
      }

      /* guessing fast and wrong, several times in a row: one calm pause */
      if (scored && firstPick && r.fastRun >= 3) { r.fastRun = 0; if (!r.skipping) await slowDown(); }
      return { out, tries, rt };
    }
  };

  /* holds, clicks: how the response was made. One pick on every sheet but a response in steps, where every touch
     and the answer count: a response of several picks cannot be faster than one pick, so its floor is the sum of
     every pick's own floor (a hold: the hold time and 300 ms; a click or a tap: 650 ms). dwell: the hold times of
     its holds added up, each as it was set when that hold was made (the aide may change it in the Menu in the
     middle of a response). */
  function isFast(rt, holds, clicks, dwell) {
    const base = r.careful.length >= 3 ? r.careful.slice().sort((a, b) => a - b)[Math.floor(r.careful.length / 2)] : 0;
    const floor = dwell + holds * 300 + clicks * 650;
    return base ? rt < Math.max(floor, base * .4) : rt < floor;
  }

  /* THE PENALTY OF A WRONG PICK (the teacher, 12/11/2026, like the Count the Bugs game): only a wrong pick pauses the
     page. The page goes gray under a film, the soft "uh-oh", the line in gray; for PENALTY_MS nothing can be picked,
     and a tap on the film gets a dull thud, so he feels he cannot get in. Then the colour comes back. */
  async function penalty(line) {
    const film = el('div', 'penalty-film');
    const thud = e => { e.preventDefault(); e.stopPropagation(); Snd.thud(); film.classList.remove('bump'); void film.offsetWidth; film.classList.add('bump'); };
    film.addEventListener('pointerdown', thud);
    stage.classList.add('penalty'); stage.appendChild(film);
    UI.coach(line, 'bad');
    try { await ctx.wait(PENALTY_MS); }
    finally { film.remove(); stage.classList.remove('penalty'); }
  }

  async function slowDown() {
    session.slowDowns++;
    const box = $('slow'); box.hidden = false; Snd.slow();
    box.classList.remove('go'); void box.offsetWidth; box.classList.add('go');
    try { await Promise.all([ctx.say(PHRASES.slow), ctx.wait(4200)]); } finally { box.hidden = true; }
    UI.coach(PHRASES.slowBack);
  }

  /* have the voice clips of a problem ready before they are needed */
  const warmFor = (item, soon) => {
    if (!item) return;
    try { if (type.lines) warm(type.lines(item), soon); } catch (e) { /* the voice is a bonus */ }
    try { JSON.stringify(item, (k, v) => { if (k === 'picture' && typeof v === 'string' && /^[\w-]+$/.test(v)) new Image().src = 'assets/pictures/' + v + '.png'; return v; }); } catch (e) { /* so are the pictures */ }
  };

  async function oneProblem(item, k) {
    ctx.item = item; r.item = item;
    r.n++; r.open = true; r.skipping = false; r.redo = false;
    /* sheet.stampsByPart (the morning routine): "N in a row" counts the scored problems of the open page, and
       shows only right after a right pick: it goes as the next card opens */
    if (sheet.stampsByPart && !ctx.practice) { if (k > 0 && partOf(items[k - 1]) !== partOf(item)) r.streak = 0; UI.streakHide(); }
    warmFor(item, true); if (!ctx.practice) warmFor(items[k + 1]);
    UI.together(!!item.guided || ctx.practice, ctx.practice ? 'Practice' : 'Do it together');
    const sk = scoredItems.indexOf(item);
    if (!ctx.practice) UI.stampNow(sk);
    stage.replaceChildren(); stage.className = 'stage t-' + sheet.type;
    r.hears = [];                                     // the writing of the last problem's page is gone
    void stage.offsetWidth; stage.classList.add('enter');
    UI.coach('');
    if (k > 0 || ctx.practice) Snd.next();
    await type.run(ctx, item);
    ghostOff();
    alive();
    if (sk >= 0 && !ctx.practice) settle(sk);
    r.open = false; r.skipping = false;
    await ctx.wait(sheet.snappy ? 120 : 450);
  }

  /* the card between two parts: resolves true for "Go on", false for "Stop here". Nothing is said (the voice rule):
     the card is writing and two buttons, and the buttons are never read aloud. */
  async function partStop(p) {
    const now = partList[p], then = partList[p + 1], met = now.first >= now.goal;
    UI.together(false); UI.coach(''); $('helpbtn').hidden = true;
    stage.replaceChildren(); stage.className = 'stage t-' + sheet.type + ' t-partstop';
    const card = stage.appendChild(el('div', 'partstop' + (met ? ' met' : '')));
    card.appendChild(el('p', 'ps-title', now.name + ': done'));
    const sc = card.appendChild(el('p', 'ps-score'));
    sc.innerHTML = '<img class="ai" src="assets/star.png" alt="">';
    sc.appendChild(document.createTextNode(now.first + ' of ' + now.scored + ' on the first try'));
    card.appendChild(el('p', 'ps-goal', 'Goal ' + now.goal + '.' + (met ? ' You met the goal.' : '')));
    const btns = card.appendChild(el('div', 'ps-btns'));
    const stop = btns.appendChild(el('button', 'nav ps-stop', 'Stop here'));
    const go = btns.appendChild(el('button', 'nav next ps-go', 'Go on: ' + then.name));
    if (quick || st.marks) go.dataset.t = 'ok';              // a test robot goes on, so it plays the whole sheet
    Snd.chime();
    try {
      const got = await until(pickOne([{ el: stop }, { el: go }]));
      alive();
      return !!got && got.target.el === go;
    } finally { disarmAll(card); if (!r.alive) card.remove(); }
  }

  /* ---------- go ---------- */
  forget(); warm([sheet.directions, ...allPhrases()]);
  UI.show('play');
  /* the tiny line at the very bottom: "Created 2026-11-19 | M0121 G | Interactive 2026-12-01" */
  const src = sheet.source || {};
  UI.setTop(sheet.title, sheet.strand || '', [src.created ? 'Created ' + src.created : '', (sheet.code || sheet.id) + (sheet.form ? ' ' + sheet.form : ''),
    src.interactive ? 'Interactive ' + src.interactive : ''].filter(Boolean).join(' | '));
  UI.stampsInit(scoredItems.length); stampsOf(0);
  stripSet(-1); UI.streakSet(0); UI.coach('');
  $('helpbtn').hidden = true;
  try {
    for (let k = 0; k < items.length; k++) {
      await oneProblem(items[k], k);
      const p = partOf(items[k]);
      if (!byPart || !items[k + 1] || partOf(items[k + 1]) === p) continue;
      if (await partStop(p)) { r.partNow = p + 1; stampsOf(p + 1); stripSet(-1); stage.replaceChildren(); continue; }
      /* Stop here: the sheet is the parts done so far, each with its own score */
      r.stoppedAfter = partList[p].name;
      total = session.scored = partList.slice(0, p + 1).reduce((a, x) => a + x.scored, 0);
      goal = goalOf({ scored: total, goalPct });
      break;
    }
    /* every problem has been answered: the sheet is finished, whatever happens in the practice round */
    if (!part) session.done = true;
    save();

    /* the ones missed on the first try come back once, with the way shown first */
    if (type.practice !== false && !o.noPractice) {
      const again = scoredItems.filter((it, k) => outcomes[k].some(x => x !== 'first')).slice(0, PRACTICE_MAX);
      if (again.length) {
        ctx.practice = true;
        stage.replaceChildren(); UI.together(true, 'Practice');
        if (byPart && sheet.stampsByPart) UI.stampsShow(0, scoredItems.length);
        await ctx.say(again.length === 1 ? PHRASES.practice1 : PHRASES.practice);
        for (let k = 0; k < again.length; k++) { await oneProblem(again[k], k); session.practiced = k + 1; save(); }
      }
    }
    const r0 = run; run = null; r0.alive = false;
    UI.together(false);
    if (o.onDone) o.onDone(session, { goal, total, marks, part });
  } catch (e) {
    if (!(e instanceof Stopped)) { console.error(e); throw e; }
    save();
  }
}

/* the end-of-sheet show, sized to what was earned (rule 7) */
export function celebrate(session, info, best) {
  if (metGoal(session) && !info.part) {
    Snd.goal();
    later(() => {
      Snd.party();
      if (!calm) [.15, .35, .5, .65, .85].forEach((f, k) => later(() => { try { burst(innerWidth * f, innerHeight * .6, 60); } catch (e) { /* no canvas */ } }, k * 220));
    }, 500);
    return 'goal';
  }
  /* under the goal: the calm ending, also for a personal best (its line says so). The party is for the goal alone */
  Snd.done();
  return best ? 'best' : 'calm';
}

export { history };
