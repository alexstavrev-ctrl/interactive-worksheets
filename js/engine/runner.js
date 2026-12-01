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
      "with help" and is not a star.
   5. Looking comes first: where the sheet type has a look step (touch each bill, touch the clock), the answers open
      after it. It is an action, not a timer.
   6. Problems missed on the first try come back once at the end as practice, with the model shown first. Practice
      is not scored. Guessing makes a sheet longer, careful work makes it shorter.
   7. The celebration at the end is for the goal (80% right on the first try, the usual plan goal) or for a personal
      best. Finishing alone gets a calm, honest ending.
   8. Guessing fast and wrong three times in a row brings one calm "Slow down. Look first." pause. Fast guesses are
      counted for the teacher (speed is measured against the student's own careful answers on this sheet).  */

/* global calm, burst */
import { sleep, el, rng, shuffle, Stopped } from './util.js';
import { settings, addSession, profile, history } from './store.js';
import { Snd } from './audio.js';
import { say as speak, sayEach as speakEach, hush, warm, quick } from './speech.js';
import { arm, disarmAll, pickOne } from './access.js';
import * as UI from './ui.js';
import { PHRASES, next as phrase } from './phrases.js';
import { TYPES } from '../types/index.js';

const $ = id => document.getElementById(id);
const TOUCH_MS = 260;      // a "touch" in a look step: a short hold, not an answer
const LOOK = { short: 250, normal: 600, long: 1400 };
const PRACTICE_MAX = 4;

let run = null;

export const running = () => !!(run && run.alive);

/* leave the sheet in the middle (the aide's "End sheet"): what was answered so far stays in the scores, marked not finished */
export function stopRun() {
  if (!run) return;
  const r = run; run = null; r.alive = false;
  r.cancels.splice(0).forEach(f => { try { f(); } catch (e) { /* already gone */ } });
  hush(); disarmAll($('play')); Snd.holdStop();
  $('slow').hidden = true;
}

/* the aide's "Skip this problem" */
export function skipNow() { if (run && run.skip) run.skip(); }

export async function runSheet(sheet, o = {}) {
  stopRun();
  const type = TYPES[sheet.type];
  if (!type) throw new Error('No sheet type "' + sheet.type + '"');
  const st = settings();
  const seed = o.seed != null ? o.seed : (Date.now() % 2147483647);
  const r = run = { alive: true, cancels: [], skip: null, saidDirections: false, streak: 0, fastRun: 0, careful: [] };
  const items = sheet.items.slice(o.from || 0);
  const scoredItems = items.filter(i => !i.guided);
  const counts = scoredItems.map(i => type.count ? type.count(i) : 1);
  const total = counts.reduce((a, b) => a + b, 0);
  const goalPct = sheet.goalPct || 80;
  const goal = Math.ceil(total * goalPct / 100 - 1e-9);
  const supports = [];
  if (st.countAloud) supports.push('count aloud on');
  if (!st.voice || !st.sounds) supports.push('voice off'); else if (st.readAloud) supports.push('problems read aloud');
  const session = r.session = {
    v: 1, id: Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36),
    sheet: sheet.id, title: sheet.title, type: sheet.type, packet: profile().packet || '', student: profile().name || '',
    start: new Date().toISOString(), end: null, secs: 0, done: false,
    mode: st.hover ? 'hover' : 'click', dwellMs: st.dwellMs, supports, goalPct,
    scored: total, answered: 0, first: 0, helped: 0, fixed: 0, shown: 0, skipped: 0, pct: 0,
    fast: 0, slowDowns: 0, tts: 0, clicks: 0, holds: 0, missed: [], asks: [], seed
  };
  const t0 = performance.now();
  const stage = $('stage');
  const outcomes = scoredItems.map(() => []);      // per scored problem: its asks' outcomes

  const alive = () => { if (!r.alive) throw new Stopped(); };
  const save = () => { session.secs = Math.round((performance.now() - t0) / 1000); session.pct = total ? Math.round(session.first / total * 100) : 0; addSession(session); };

  const ctx = {
    sheet, settings: st, stage, rand: rng(seed), hover: !!st.hover, practice: false, item: null, el, snd: Snd,
    phrases: PHRASES,
    async wait(ms) { await sleep(quick ? Math.min(ms, 20) : ms); alive(); },
    async say(text, opt) { if (!text) return; await speak(text, opt); alive(); },
    async sayEach(words, fn, gap) { await speakEach(words, fn, gap, () => r.alive); alive(); },
    coach: UI.coach,
    confetti: UI.confettiAt,
    warm,
    /* the printed order, or a new order for this session (so "the second box" is not something to remember) */
    order(list, keep) { return keep || sheet.fixedOrder ? list.slice() : shuffle(list, ctx.rand); },
    note(key, by) { session[key] = (session[key] || 0) + (by || 1); },

    /* LOOK STEP: every one of these things must be touched once before the lesson goes on (hover: a short hold on
       each; a click counts too). Click-only students are not asked for the extra clicks: the step is skipped. */
    async touchAll(nodes, opt = {}) {
      if (!st.hover || !st.touchFirst || ctx.item.guided || ctx.practice) return false;
      let n = 0;
      await new Promise(resolve => {
        r.cancels.push(resolve);
        nodes.forEach((node, k) => {
          node.classList.add('touchme');
          const off = arm(node, () => {
            off(); node.classList.remove('touchme'); node.classList.add('touched'); n++;
            if (opt.onTouch) opt.onTouch(node, k, n); else Snd.found(n);
            if (n === nodes.length) resolve();
          }, { dwellMs: TOUCH_MS, tone: false, gate: false });
          r.cancels.push(off);
        });
      });
      alive();
      return true;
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
       Resolves with {out: 'first'|'help'|'fixed'|'shown'|'skip'|'guided', tries, rt}. */
    async ask(spec) {
      const item = ctx.item, guided = !!(item.guided || ctx.practice), scored = !guided && spec.scored !== false;
      const all = spec.targets;
      all.forEach(t => { t.el.classList.add('tgt', 'locked'); t.el.classList.remove('yes', 'no', 'soft', 'show', 'rest', 'live'); });
      if (quick) all.forEach(t => { t.el.dataset.t = t.correct ? 'ok' : 'x'; });   // test mode only: lets a test robot find the right and wrong answers
      const help = $('helpbtn');
      /* the sheet's directions once, then this problem's own line (not both in a row, unless the type asks for it) */
      let said = false;
      if (!r.saidDirections) { r.saidDirections = true; said = true; await ctx.say(sheet.directions); }
      if (guided) {
        if (!spec.again) await ctx.say(item.guided && !ctx.practice ? PHRASES.together : PHRASES.help);
        if (spec.say && (!said || spec.sayAlways)) await ctx.say(spec.say);
        if (spec.model) await spec.model({ guided: true });
      } else {
        if (spec.say && (!said || spec.sayAlways)) await ctx.say(spec.say);
        if (spec.look) await spec.look();
      }
      await ctx.wait(spec.light ? 120 : LOOK[st.look] || LOOK.normal);

      let tries = 0, helped = false, shown = false, rt = 0, how = '', firstPick = null, out = '';
      const picks = [];
      let live = all.slice();
      while (true) {
        live.forEach((t, k) => { t.el.classList.remove('locked'); t.el.classList.add('live'); t.el.style.setProperty('--i', k); });
        if (tries === 0 && !spec.light) Snd.open();
        const canHelp = !!spec.model && !shown && !guided && !helped;
        help.hidden = !canHelp;
        const set = live.map(t => ({ el: t.el, t }));
        if (canHelp) set.push({ el: help, t: 'help' });
        const tOpen = performance.now();
        const got = await new Promise(resolve => {
          let offCancel = null;
          pickOne(set, { onCancel: f => { offCancel = f; } }).then(resolve);
          r.skip = () => { if (offCancel) offCancel(); };
          r.cancels.push(() => { if (offCancel) offCancel(); });
        });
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
        if (tries === 1) { rt = Math.round(performance.now() - tOpen); how = got.how; firstPick = t; }
        session[got.how === 'hover' ? 'holds' : 'clicks']++;

        if (t.correct) {
          out = guided ? 'guided' : shown ? 'shown' : tries > 1 ? 'fixed' : helped ? 'help' : 'first';
          t.el.classList.add('yes');
          live.forEach(x => { if (x !== t) x.el.classList.add('rest'); });
          if (out === 'first') {
            r.streak++; r.careful.push(rt);
            Snd.right(r.streak);
            if (!spec.light) UI.confettiAt(t.el, 16 + Math.min(r.streak, 5) * 6);
          } else if (out === 'guided') Snd.ding();
          else if (out === 'shown') Snd.shown();
          else Snd.fixed();
          if (scored) record();
          const fx = spec.onRight ? spec.onRight(t, out) : null;
          const words = out === 'first' ? (spec.praise || phrase('right'))
            : out === 'guided' ? (ctx.practice ? phrase('right') : (spec.praise || PHRASES.guidedDone))
              : out === 'shown' ? PHRASES.shownDone : phrase('fixed');
          const kind = out === 'first' || out === 'guided' ? 'good' : '';
          const star = scored && !spec.more ? finishProblem(t.el) : null;
          await Promise.all([ctx.say(words, { kind }), fx, star]);
          if (out === 'first' && !spec.light && (r.streak === 3 || r.streak === 5 || r.streak === 8)) {
            Snd.streak(r.streak); await ctx.say(PHRASES['streak' + r.streak], { kind: 'good' });
          }
          if (item.guided && !ctx.practice && !spec.more) await ctx.say(PHRASES.yourTurn);
          break;
        }

        /* wrong */
        t.el.classList.add('no'); Snd.wrong();
        if (scored && tries === 1) { r.streak = 0; UI.streakSet(0); }
        const line = phrase('wrong');
        await Promise.all([ctx.say(line, { kind: 'bad' }), ctx.wait(700)]);
        t.el.classList.add('soft');
        live = live.filter(x => x !== t);
        if (tries === 1 && live.length > 1) {
          if (spec.model) await spec.model({ guided: false, wrong: t });
        } else {
          shown = true; Snd.reveal();
          if (spec.reveal) await spec.reveal(); else await ctx.say(PHRASES.reveal);
          live = all.filter(x => x.correct);
          live.forEach(x => { x.el.classList.remove('soft', 'no'); x.el.classList.add('show'); });
          UI.coach(PHRASES.pickIt);
        }
      }
      all.forEach(t => t.el.classList.add('locked'));

      if (out === 'skip' && scored) { record(); if (!spec.more) await finishProblem(null); }

      /* guessing fast and wrong, several times in a row: one calm pause */
      if (scored && firstPick) {
        const fast = !firstPick.correct && isFast(rt, how);
        if (fast) { session.fast++; r.fastRun++; } else r.fastRun = 0;
        if (r.fastRun >= 3) { r.fastRun = 0; await slowDown(); }
      }
      return { out, tries, rt };

      function record() {
        const k = scoredItems.indexOf(item);
        outcomes[k].push(out);
        session.answered++;
        if (out === 'first') session.first++; else if (out === 'help') session.helped++; else if (out === 'fixed') session.fixed++;
        else if (out === 'shown') session.shown++; else session.skipped++;
        if (out !== 'first') session.missed.push((item.label || item.id) + (spec.what ? ' ' + spec.what : '') + ': picked ' + picks.join(', then '));
        session.asks.push({ i: item.id, out, rt, how, picks: picks.slice() });
        UI.scoreSet(session.first, goal, total);
        if (out === 'first') { UI.scoreBump(); UI.streakSet(r.streak); }
        save();
      }
    }
  };

  /* the stamp for a finished problem: the worst thing that happened in it decides */
  function finishProblem(fromEl) {
    const k = scoredItems.indexOf(ctx.item), o = outcomes[k];
    const state = o.includes('skip') || o.includes('shown') ? 'shown' : o.includes('fixed') ? 'fixed' : o.includes('help') ? 'help' : 'star';
    if (state === 'star') return UI.flyStar(fromEl, k).then(() => UI.stampSet(k, 'star'));
    UI.stampSet(k, state);
    return Promise.resolve();
  }

  function isFast(rt, how) {
    const base = r.careful.length >= 3 ? r.careful.slice().sort((a, b) => a - b)[Math.floor(r.careful.length / 2)] : 0;
    const floor = how === 'hover' ? st.dwellMs + 300 : 650;
    return base ? rt < Math.max(floor, base * .4) : rt < floor;
  }

  async function slowDown() {
    session.slowDowns++;
    const box = $('slow'); box.hidden = false; Snd.slow();
    box.classList.remove('go'); void box.offsetWidth; box.classList.add('go');
    await Promise.all([ctx.say(PHRASES.slow), ctx.wait(4200)]);
    box.hidden = true;
    UI.coach(PHRASES.slowBack);
  }

  async function oneProblem(item, k) {
    ctx.item = item;
    UI.together(!!item.guided || ctx.practice, ctx.practice ? 'Practice' : 'Do it together');
    const sk = scoredItems.indexOf(item);
    if (!ctx.practice) UI.stampNow(sk);
    stage.replaceChildren(); stage.className = 'stage t-' + sheet.type;
    void stage.offsetWidth; stage.classList.add('enter');
    UI.coach('');
    if (k > 0 || ctx.practice) Snd.next();
    await type.run(ctx, item);
    await ctx.wait(450);
  }

  /* ---------- go ---------- */
  UI.show('play');
  UI.setTop(sheet.title, sheet.strand || '');
  UI.stampsInit(scoredItems.length);
  UI.scoreSet(0, goal, total); UI.streakSet(0); UI.coach('');
  $('helpbtn').hidden = true;
  try {
    for (let k = 0; k < items.length; k++) await oneProblem(items[k], k);

    /* the ones missed on the first try come back once, with the way shown first */
    if (type.practice !== false && !o.noPractice) {
      const again = scoredItems.filter((it, k) => outcomes[k].some(x => x !== 'first')).slice(0, PRACTICE_MAX);
      if (again.length) {
        ctx.practice = true;
        stage.replaceChildren(); UI.together(true, 'Practice');
        await ctx.say(again.length === 1 ? PHRASES.practice1 : PHRASES.practice);
        for (let k = 0; k < again.length; k++) await oneProblem(again[k], k);
        session.practiced = again.length;
      }
    }
    session.done = true; session.end = new Date().toISOString(); save();
    const r0 = run; run = null; r0.alive = false;
    UI.together(false);
    if (o.onDone) o.onDone(session, { goal, total });
  } catch (e) {
    if (!(e instanceof Stopped)) { console.error(e); throw e; }
    save();
  }
}

/* the end-of-sheet show, sized to what was earned (rule 7) */
export function celebrate(session, info, best) {
  const met = session.first >= info.goal;
  if (met) {
    Snd.goal();
    setTimeout(() => {
      Snd.party();
      if (!calm) [.15, .35, .5, .65, .85].forEach((f, k) => setTimeout(() => { try { burst(innerWidth * f, innerHeight * .6, 60); } catch (e) { /* no canvas */ } }, k * 220));
    }, 500);
    return 'goal';
  }
  if (best) { Snd.win(); return 'best'; }
  Snd.done();
  return 'calm';
}

export { history };
