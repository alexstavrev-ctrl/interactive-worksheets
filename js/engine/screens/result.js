/* The end of a sheet: what was earned, told plainly.
   The big number is "right on the first try", next to the goal. The show depends on that number (the goal),
   never on having finished. A personal best under the goal gets its own line and the calm ending. The last scores of this sheet are drawn as bars with the goal line,
   so the student sees his own progress.
   The closing line is written, not said by itself (the voice rule of 2026-12-02): he can pick it to hear it. */

/* global WINFX, calm */
import { el, esc } from '../util.js';
import { history, goalRun, metGoal, localDay, scoresUnsaved } from '../store.js';
import { arm, disarmAll } from '../access.js';
import * as UI from '../ui.js';
import { celebrate } from '../runner.js';
import { hearable } from '../hear.js';
import { PHRASES } from '../phrases.js';

const $ = id => document.getElementById(id);

export function showResult(app, sheet, session, info, nav) {
  disarmAll();
  UI.show('result');
  /* the finished sessions of this sheet, this one last (it is in the list also when the device could not store it) */
  const before = history(sheet.id).filter(s => s.id !== session.id);
  const h = [...before, session];
  const bestBefore = before.reduce((m, s) => Math.max(m, s.pct), -1);
  /* "best" is said only for a score of at least half: under that, a higher number is what guessing gives now and then */
  const isBest = !info.part && before.length > 0 && session.pct > bestBefore && session.pct >= 50;
  const met = !info.part && metGoal(session), all = session.first === info.total;
  const run = goalRun(h);
  $('rname').textContent = sheet.title;

  const outs = info.marks || session.asks.map(a => a.out);          // one stamp for every score
  const marks = outs.length <= 14 ? outs.map(out =>
    '<span class="stamp ' + (out === 'first' ? 'done art' : out === 'shown' || out === 'skip' ? 'shown' : 'fixed') + '">' +
    (out === 'first' ? '<img class="ai" src="assets/star.png" alt="">' : out === 'shown' || out === 'skip' ? '<i class="mk dot"></i>' : '<i class="mk ck"></i>') + '</span>').join('') : '';

  const lastFew = h.slice(-6);
  const bars = lastFew.map((s, k) => {
    const isNow = k === lastFew.length - 1;
    return '<span class="bar' + (isNow ? ' now' : '') + (metGoal(s) ? ' met' : '') + '" style="--p:' + s.pct + '"><b>' + s.first + '</b><i>' +
      (isNow ? 'Today' : localDay(s).slice(5).replace('-', '/')) + '</i></span>';
  }).join('');

  const line = sheet.warmup ? PHRASES.warmupDone : met ? (all ? PHRASES.goalMetAll : PHRASES.goalMet) : isBest ? PHRASES.best : info.goal - session.first === 1 ? PHRASES.close : PHRASES.keep;
  const main = $('resultmain');
  main.className = 'result ' + (met ? 'met' : isBest ? 'best' : 'calm');
  main.innerHTML =
    '<div class="rstamps stamps">' + marks + '</div>' +
    '<p class="rbig"><b>' + session.first + '</b> of ' + info.total + '<span>right on the first try</span></p>' +
    '<p class="rgoal">' + (met ? '<b class="tick"></b> Goal met: ' + info.goal + ' of ' + info.total : 'Goal: ' + info.goal + ' of ' + info.total) +
      (met && run >= 2 ? ' &middot; ' + Math.min(run, 3) + ' of 3 goal sessions in a row' : '') + '</p>' +
    (session.parts && session.parts.length > 1 ? '<p class="rparts">' + session.parts.map(p => esc(p.name) + ': ' + p.first + ' of ' + p.scored).join(' &middot; ') + '</p>' : '') +
    (lastFew.length > 1 ? '<div class="rbars" style="--goal:' + (session.goalPct || 80) + '"><span class="goalline"><i>Goal</i></span>' + bars + '</div>' : '') +
    '<p class="rline">' + esc(line) + '</p>';
  if (sheet.warmup) main.innerHTML = '<p class="rbig">Warm-up complete</p><p class="rline">' + esc(line) + '</p><p class="rgoal">Guided practice · No score</p>';
  if (scoresUnsaved()) main.prepend(UI.unsavedNote());

  const kind = celebrate(session, info, isBest);
  if (kind === 'goal' && !calm) {
    try {
      let w = $('winstage'); if (!w) { w = el('div'); w.id = 'winstage'; w.setAttribute('aria-hidden', 'true'); document.body.appendChild(w); }
      WINFX.play({ stage: w, spot: [.5, .42], text: [.5, .4], bills: [], calm, mute: true });
    } catch (e) { /* the win layer is a bonus */ }
  }

  const btns = $('rbtns'); btns.innerHTML = '';
  const at = app.order.indexOf(sheet.id), nextId = app.order[at + 1];
  const add = (label, cls, fn) => { const b = btns.appendChild(el('button', 'nav ' + cls, label)); arm(b, fn); return b; };
  add('Home', '', () => nav.goHome());
  add('Do it again', '', () => nav.startSheet(sheet.id));
  if (nextId) add('Next: ' + esc(app.sheets[nextId].title), 'next', () => nav.startSheet(nextId));
  hearable(main.querySelector('.rline'), [line]);      // (every button of this page takes all its targets back when it is picked)
}
