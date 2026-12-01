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
      "with help" and is not a star: a plain bell and "You got it with help."
   5. Looking comes first: where the sheet type has a look step (touch each bill, touch the clock), the answers open
      after it. It is an action, not a timer.
   6. Problems missed on the first try come back once at the end as practice, with the model shown first. Practice
      is not scored. Guessing makes a sheet longer, careful work makes it shorter.
   7. The celebration at the end is for the goal alone (80% right on the first try, the usual plan goal). A personal
      best under the goal is told plainly ("That is your best score.") with the calm ending: a score that only beat
      a lower one can come from guessing. Finishing alone gets a calm, honest ending.
   8. Guessing fast and wrong three times in a row brings one calm "Slow down. Look first." pause. Fast guesses are
      counted for the teacher (speed is measured against the student's own careful answers on this sheet).
   9. A problem has one score, also when it asks for several picks (the keys of a calculator, then the total): the
      worst of its responses. A sheet type that wants every pick scored says how many in count(item) (a grid).

   THE AIDE
   "Skip this problem" works at once, wherever the problem is (a line being said, the look step, a model, the
   answers), and covers every response the problem still has: each one is written in the record as skipped.
   "End sheet" leaves at once; what was answered stays in the scores. A sheet is finished when its last problem is
   answered: leaving in the practice round does not change that.
   While the Menu is open the sheet holds still (holdRun): no new line is said, no wait ends, no model step goes on
   and nothing can be picked, until the Menu closes. The time under the Menu is not the student's time.  */

/* global calm, burst, WINFX */
import { sleep, el, rng, shuffle, Stopped } from './util.js';
import { settings, addSession, profile, history, goalOf, metGoal } from './store.js';
import { Snd, awake } from './audio.js';
import { say as speak, sayEach as speakEach, hush, warm, forget, quick } from './speech.js';
import { arm, disarmAll, pickOne } from './access.js';
import * as UI from './ui.js';
import { PHRASES, next as phrase, allPhrases } from './phrases.js';
import { TYPES } from '../types/index.js';

const $ = id => document.getElementById(id);
const TOUCH_MS = 260;      // a "touch" in a look step: a short hold, not an answer
const LOOK = { short: 250, normal: 600, long: 1400 };
const PRACTICE_MAX = 4;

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
  hush(); disarmAll($('play')); Snd.holdStop();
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

export async function runSheet(sheet, o = {}) {
  stopRun();
  const type = TYPES[sheet.type];
  if (!type) throw new Error('No sheet type "' + sheet.type + '"');
  const st = settings();
  const seed = o.seed != null ? o.seed : (Date.now() % 2147483647);
  const r = run = { alive: true, sig: signal(), skip: null, open: false, skipping: false, n: 0,
    saidDirections: false, streak: 0, hot: 0, place: { n: 0, at: -1, run: 0 }, fastRun: 0, careful: [], responded: false, woke: false, counted: false };
  const part = (o.from || 0) > 0;                   // started in the middle (a test switch): never a finished sheet, never a goal
  const items = sheet.items.slice(o.from || 0);
  const scoredItems = items.filter(i => !i.guided);
  const counts = scoredItems.map(i => type.count ? type.count(i) : 1);
  const total = counts.reduce((a, b) => a + b, 0);
  const goalPct = sheet.goalPct || 80;
  const goal = goalOf({ scored: total, goalPct });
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
    if (st.countAloud) r.counted = true;
    if (awake()) r.woke = true;
    session.supports = r.counted ? ['count aloud on'] : [];
    if (!st.voice || !st.sounds) session.supports.push('voice off');
    else if (!r.woke) session.supports.push('no sound');                // nobody ever tapped: the sheet was done with no sound at all
    else if (st.readAloud) session.supports.push('problems read aloud');
    if (r.touched) session.supports.push('touch first');
    if (quick || st.marks) session.supports.push('test mode');           // a test link was used: the record says so
    if (part) session.supports.push('part of the sheet only');
    addSession(session);
  };

  /* one score is written: the counters, the score strip and its bump */
  function tally(out) {
    session.answered++;
    /* the sheet is finished the moment its last score is written (not after the praise for it): a page closed
       during that praise must not leave a finished sheet marked "not finished" */
    if (session.answered >= total && !part) session.done = true;
    if (out === 'first') session.first++; else if (out === 'help') session.helped++; else if (out === 'fixed') session.fixed++;
    else if (out === 'shown') session.shown++; else session.skipped++;
    marks.push(out);
    UI.scoreSet(session.first, goal, total);
    if (out === 'first') UI.scoreBump();
    /* "N in a row" counts scores, like the star counter beside it: a problem typed with five right keys is one */
    if (out === 'first') r.streak++; else r.streak = 0;
    UI.streakSet(r.streak);
  }

  /* A problem that counts once but asks several times (type the keys, then pick the total) gets its one score when
     its last response is done: the worst thing that happened in it, in the same order as its stamp. */
  const worst = list => list.includes('skip') ? 'skip' : list.includes('shown') ? 'shown' : list.includes('fixed') ? 'fixed' : list.includes('help') ? 'help' : 'first';
  function close(k) { if (!closed[k]) { closed[k] = true; tally(worst(outcomes[k])); } }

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
    if (counts[k] !== 1) tally(out); else if (!w.more) close(k);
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
    sheet, settings: st, stage, rand: rng(seed), hover: !!st.hover, practice: false, item: null, el, snd: Snd,
    phrases: PHRASES,
    /* are the problems read aloud right now? ("Read problems aloud" is on, and so are the voice and the sounds) */
    get reads() { return !!(st.readAloud && st.voice && st.sounds); },
    async wait(ms) { alive(); if (r.skipping) return; await until(sleep(quick ? Math.min(ms, 20) : ms)); },
    async say(text, opt) { alive(); if (!text) return; await hold(); if (r.skipping) return; await until(speak(text, opt)); },
    async sayEach(words, fn, gap) {
      alive(); await hold(); if (r.skipping) return;
      const n = r.n;                                 // a count that is cut off must never go on in the next problem
      await until(speakEach(words, fn, gap, async () => { await hold().catch(() => {}); return r.alive && r.n === n && !r.skipping; }));
    },
    coach: UI.coach,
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
    async touchAll(nodes, opt = {}) {
      alive();
      if (!st.hover || !st.touchFirst || ctx.item.guided || ctx.practice) return false;
      nodes = Array.from(nodes || []);
      if (!nodes.length || r.skipping) return false;                    // nothing to touch: nothing to wait for
      r.touched = true;                                                 // a support: it is written in the record
      let n = 0;
      const offs = [];
      try {
        await until(new Promise(resolve => {
          nodes.forEach((node, k) => {
            node.classList.add('touchme');
            const off = arm(node, () => {
              off(); node.classList.remove('touchme'); node.classList.add('touched'); n++;
              if (opt.onTouch) opt.onTouch(node, k, n); else Snd.found(n);
              if (n === nodes.length) resolve();
            }, { dwellMs: TOUCH_MS, tone: false, gate: false });
            offs.push(off);
          });
        }));
      } finally {
        offs.forEach(f => f());
        nodes.forEach(node => node.classList.remove('touchme'));
      }
      return n === nodes.length;
    },

    /* ONE RESPONSE. spec:
         targets   [{el, correct, label}]  the things that can be picked (label is for the teacher's record)
         say       this problem's own line, said before the answers open
         look      async fn: the look step (usually ctx.touchAll)
         model     async fn({guided, wrong}): show the way (said and shown). Used for "Do it together", after a first
                   miss, in practice, and by the Help button
         reveal    async fn(): after a second miss, show and say the answer
         praise    words for a first-try right answer (name what was done right)
         onRight   async fn(target, outcome): the sheet type's own effect when the right answer is picked
         light     true for many small responses in a row (a grid): quick feedback, no confetti, no long praise
         more      true when the same problem has another scored response after this one
         scored    false for a response that never counts
       Resolves with {out: 'first'|'help'|'fixed'|'shown'|'skip'|'guided', tries, rt}.
       While the aide's skip is on, it resolves with {out: 'skip'} at once. */
    async ask(spec) {
      alive();
      const item = ctx.item, guided = !!(item.guided || ctx.practice), scored = !guided && spec.scored !== false;
      const k = scoredItems.indexOf(item);
      const all = spec.targets || [];
      all.forEach(t => { t.el.classList.add('tgt', 'locked'); t.el.classList.remove('yes', 'no', 'soft', 'show', 'rest', 'live'); });
      if (quick || st.marks) all.forEach(t => { t.el.dataset.t = t.correct ? 'ok' : 'x'; });   // test mode (or ?marks=1, a robot at real speed) only: lets a test robot find the right and wrong answers
      const help = $('helpbtn');
      if (!r.skipping) {
        /* the sheet's directions once, then this problem's own line (not both in a row, unless the type asks for it).
           With "Read problems aloud" off these two are only shown, for him to read. All the rest is still spoken. */
        const read = st.readAloud === false ? { mute: true } : undefined;
        let said = false;
        if (!r.saidDirections) { said = true; await ctx.say(sheet.directions, read); r.saidDirections = !r.skipping; }
        if (guided) {
          if (!spec.again) await ctx.say(item.guided && !ctx.practice ? PHRASES.together : PHRASES.help);
          if (spec.say && (!said || spec.sayAlways)) await ctx.say(spec.say, read);
          if (spec.model && !r.skipping) await spec.model({ guided: true });
        } else {
          if (spec.say && (!said || spec.sayAlways)) await ctx.say(spec.say, read);
          if (spec.look && !r.skipping) await spec.look();
        }
        await ctx.wait(spec.light ? 120 : LOOK[st.look] || LOOK.normal);
      }

      let tries = 0, helped = false, shown = false, rt = 0, how = '', firstPick = null, out = '';
      const picks = [];
      let live = all.slice();
      while (true) {
        if (r.skipping || !live.length) { out = 'skip'; break; }                // the aide skipped the problem (or there is nothing that could be picked: never wait for that)
        live.forEach((t, i) => { t.el.classList.remove('locked'); t.el.classList.add('live'); t.el.style.setProperty('--i', i); });
        if (tries === 0 && !spec.light) Snd.open();
        const canHelp = !!spec.model && !shown && !guided && !helped;
        help.hidden = !canHelp;
        const set = live.map(t => ({ el: t.el, t }));
        if (canHelp) set.push({ el: help, t: 'help' });
        const tOpen = performance.now(), hOpen = heldMs();
        const got = await pickOne(set, { onCancel: f => { r.skip = f; } });
        r.skip = null; help.hidden = true;
        alive();
        all.forEach(t => t.el.classList.add('locked'));
        if (!got) { out = 'skip'; break; }                                     // the aide skipped it
        if (got.target.t === 'help') {                                          // asked for help: show the way, then go on waiting
          helped = true; UI.coach(PHRASES.help); Snd.chime();
          await spec.model({ guided: false, help: true });
          continue;
        }
        const t = got.target.t;
        tries++; picks.push(t.label != null ? t.label : '?');
        if (tries === 1) { rt = Math.round(performance.now() - tOpen - (heldMs() - hOpen)); how = got.how; firstPick = t; }
        session[got.how === 'hover' ? 'holds' : 'clicks']++;

        if (t.correct) {
          out = guided ? 'guided' : shown ? 'shown' : tries > 1 ? 'fixed' : helped ? 'help' : 'first';
          t.el.classList.add('yes');
          live.forEach(x => { if (x !== t) x.el.classList.add('rest'); });
          if (out === 'first') {
            r.hot++; r.careful.push(rt);                                 // the bells climb with every right first pick
            Snd.right(r.hot);
            if (!spec.light) UI.confettiAt(t.el, 16 + Math.min(r.hot, 5) * 6);
          } else if (out === 'guided') Snd.ding();
          else if (out === 'shown') Snd.shown();
          else Snd.fixed();
          const row = r.streak;
          if (scored) record(k, out, { rt, how, picks, what: spec.what, more: spec.more, wrong: !firstPick.correct });
          const rowUp = r.streak > row;                                  // this pick gave a star: the row of stars grew
          const fx = spec.onRight ? spec.onRight(t, out) : null;
          const words = out === 'first' ? (spec.praise || phrase('right'))
            : out === 'guided' ? (ctx.practice ? phrase('right') : (spec.praise || PHRASES.guidedDone))
              : out === 'shown' ? PHRASES.shownDone : out === 'help' ? PHRASES.helped : phrase('fixed');
          const kind = out === 'first' || out === 'guided' ? 'good' : '';
          const star = scored && !spec.more ? finishProblem(k, t.el) : null;
          await Promise.all([ctx.say(words, { kind }), fx, star]);
          if (rowUp && !spec.light && (r.streak === 3 || r.streak === 5 || r.streak === 8)) {
            Snd.streak(r.streak); await ctx.say(PHRASES['streak' + r.streak], { kind: 'good' });
          }
          if (item.guided && !ctx.practice && !spec.more) await ctx.say(PHRASES.yourTurn);
          break;
        }

        /* wrong */
        t.el.classList.add('no'); Snd.wrong();
        if (scored && tries === 1) { r.streak = 0; r.hot = 0; UI.streakSet(0); }
        const line = phrase('wrong');
        await Promise.all([ctx.say(line, { kind: 'bad' }), ctx.wait(700)]);
        t.el.classList.add('soft');
        live = live.filter(x => x !== t);
        if (r.skipping) continue;
        if (tries === 1 && live.length > 1) {
          if (spec.model) await spec.model({ guided: false, wrong: t });
        } else {
          shown = true; Snd.reveal();
          if (spec.reveal) await spec.reveal(); else await ctx.say(PHRASES.reveal);
          live = all.filter(x => x.correct);
          if (r.skipping) continue;
          live.forEach(x => { x.el.classList.remove('soft', 'no'); x.el.classList.add('show'); });
          UI.coach(PHRASES.pickIt);
        }
      }
      all.forEach(t => t.el.classList.add('locked'));

      if (out === 'skip' && scored) {
        record(k, 'skip', { rt, how, picks, what: spec.what, more: spec.more, wrong: !!firstPick });
        if (!spec.more) await finishProblem(k, null);
      }

      /* guessing fast and wrong, several times in a row: one calm pause */
      if (scored && firstPick) {
        const fast = !firstPick.correct && isFast(rt, how);
        if (fast) { session.fast++; r.fastRun++; } else r.fastRun = 0;
        if (r.fastRun >= 3) { r.fastRun = 0; if (!r.skipping) await slowDown(); }
      }
      return { out, tries, rt };
    }
  };

  function isFast(rt, how) {
    const base = r.careful.length >= 3 ? r.careful.slice().sort((a, b) => a - b)[Math.floor(r.careful.length / 2)] : 0;
    const floor = how === 'hover' ? st.dwellMs + 300 : 650;
    return base ? rt < Math.max(floor, base * .4) : rt < floor;
  }

  async function slowDown() {
    session.slowDowns++;
    const box = $('slow'); box.hidden = false; Snd.slow();
    box.classList.remove('go'); void box.offsetWidth; box.classList.add('go');
    try { await Promise.all([ctx.say(PHRASES.slow), ctx.wait(4200)]); } finally { box.hidden = true; }
    UI.coach(PHRASES.slowBack);
  }

  /* have the voice clips of a problem ready before they are needed */
  const warmFor = item => {
    if (!item) return;
    try { if (type.lines) warm(type.lines(item)); } catch (e) { /* the voice is a bonus */ }
    try { JSON.stringify(item, (k, v) => { if (k === 'picture' && typeof v === 'string' && /^[\w-]+$/.test(v)) new Image().src = 'assets/pictures/' + v + '.png'; return v; }); } catch (e) { /* so are the pictures */ }
  };

  async function oneProblem(item, k) {
    ctx.item = item;
    r.n++; r.open = true; r.skipping = false;
    warmFor(item); if (!ctx.practice) warmFor(items[k + 1]);
    UI.together(!!item.guided || ctx.practice, ctx.practice ? 'Practice' : 'Do it together');
    const sk = scoredItems.indexOf(item);
    if (!ctx.practice) UI.stampNow(sk);
    stage.replaceChildren(); stage.className = 'stage t-' + sheet.type;
    void stage.offsetWidth; stage.classList.add('enter');
    UI.coach('');
    if (k > 0 || ctx.practice) Snd.next();
    await type.run(ctx, item);
    alive();
    if (sk >= 0 && !ctx.practice) settle(sk);
    r.open = false; r.skipping = false;
    await ctx.wait(450);
  }

  /* ---------- go ---------- */
  forget(); warm([sheet.directions, ...allPhrases()]);
  UI.show('play');
  /* the tiny line at the very bottom: "Created 2026-11-19 | M0121 G | Interactive 2026-12-01" */
  const src = sheet.source || {};
  UI.setTop(sheet.title, sheet.strand || '', [src.created ? 'Created ' + src.created : '', (sheet.code || sheet.id) + (sheet.form ? ' ' + sheet.form : ''),
    src.interactive ? 'Interactive ' + src.interactive : ''].filter(Boolean).join(' | '));
  UI.stampsInit(scoredItems.length);
  UI.scoreSet(0, goal, total); UI.streakSet(0); UI.coach('');
  $('helpbtn').hidden = true;
  try {
    for (let k = 0; k < items.length; k++) await oneProblem(items[k], k);
    /* every problem has been answered: the sheet is finished, whatever happens in the practice round */
    if (!part) session.done = true;
    save();

    /* the ones missed on the first try come back once, with the way shown first */
    if (type.practice !== false && !o.noPractice) {
      const again = scoredItems.filter((it, k) => outcomes[k].some(x => x !== 'first')).slice(0, PRACTICE_MAX);
      if (again.length) {
        ctx.practice = true;
        stage.replaceChildren(); UI.together(true, 'Practice');
        await ctx.say(again.length === 1 ? PHRASES.practice1 : PHRASES.practice);
        for (let k = 0; k < again.length; k++) await oneProblem(again[k], k);
        session.practiced = again.length;
        save();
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
