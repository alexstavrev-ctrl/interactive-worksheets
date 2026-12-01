/* The end of a sheet: what was earned, said plainly.
   The big number is "right on the first try", next to the goal. The show depends on that number (the goal, or a
   personal best), never on having finished. The last scores of this sheet are drawn as bars with the goal line,
   so the student sees his own progress. */

/* global WINFX, calm */
import { el, esc } from '../util.js';
import { history, streakAtGoal } from '../store.js';
import { arm, disarmAll } from '../access.js';
import * as UI from '../ui.js';
import { celebrate } from '../runner.js';
import { say } from '../speech.js';
import { live } from '../audio.js';
import { PHRASES } from '../phrases.js';

const $ = id => document.getElementById(id);

export function showResult(app, sheet, session, info, nav) {
  disarmAll();
  UI.show('result');
  const h = history(sheet.id);
  const before = h.slice(0, -1);
  const bestBefore = before.reduce((m, s) => Math.max(m, s.pct), -1);
  const isBest = before.length > 0 && session.pct > bestBefore;
  const met = session.first >= info.goal, all = session.first === info.total;
  const run = streakAtGoal(sheet.id);
  $('rname').textContent = sheet.title;

  const marks = session.asks.length <= 14 ? session.asks.map(a =>
    '<span class="stamp ' + (a.out === 'first' ? 'done art' : a.out === 'shown' || a.out === 'skip' ? 'shown' : 'fixed') + '">' +
    (a.out === 'first' ? '<img class="ai" src="assets/star.png" alt="">' : a.out === 'shown' || a.out === 'skip' ? '<i class="mk dot"></i>' : '<i class="mk ck"></i>') + '</span>').join('') : '';

  const lastFew = h.slice(-6);
  const bars = lastFew.map((s, k) => {
    const isNow = k === lastFew.length - 1;
    return '<span class="bar' + (isNow ? ' now' : '') + (s.pct >= (s.goalPct || 80) ? ' met' : '') + '" style="--p:' + s.pct + '"><b>' + s.first + '</b><i>' +
      (isNow ? 'Today' : s.start.slice(5, 10).replace('-', '/')) + '</i></span>';
  }).join('');

  const line = met ? (all ? PHRASES.goalMetAll : PHRASES.goalMet) : isBest ? PHRASES.best : info.goal - session.first === 1 ? PHRASES.close : PHRASES.keep;
  const main = $('resultmain');
  main.className = 'result ' + (met ? 'met' : isBest ? 'best' : 'calm');
  main.innerHTML =
    '<div class="rstamps stamps">' + marks + '</div>' +
    '<p class="rbig"><b>' + session.first + '</b> of ' + info.total + '<span>right on the first try</span></p>' +
    '<p class="rgoal">' + (met ? '<b class="tick"></b> Goal met: ' + info.goal + ' of ' + info.total : 'Goal: ' + info.goal + ' of ' + info.total) +
      (met && run >= 2 ? ' &middot; ' + Math.min(run, 3) + ' of 3 goal days in a row' : '') + '</p>' +
    (lastFew.length > 1 ? '<div class="rbars" style="--goal:' + (session.goalPct || 80) + '"><span class="goalline"><i>Goal</i></span>' + bars + '</div>' : '') +
    '<p class="rline">' + esc(line) + '</p>';

  const kind = celebrate(session, info, isBest);
  if (kind === 'goal' && !calm) {
    try {
      let w = $('winstage'); if (!w) { w = el('div'); w.id = 'winstage'; w.setAttribute('aria-hidden', 'true'); document.body.appendChild(w); }
      WINFX.play({ stage: w, spot: [.5, .42], text: [.5, .4], bills: [], calm, mute: true });
    } catch (e) { /* the win layer is a bonus */ }
  }
  setTimeout(() => say(line, { caption: false }), kind === 'goal' ? 1500 : 500);

  const btns = $('rbtns'); btns.innerHTML = '';
  const at = app.order.indexOf(sheet.id), nextId = app.order[at + 1];
  const add = (label, cls, fn) => { const b = btns.appendChild(el('button', 'nav ' + cls, label)); arm(b, fn); return b; };
  add('Home', '', () => nav.goHome());
  add('Do it again', '', () => nav.startSheet(sheet.id));
  if (nextId) add('Next: ' + esc(app.sheets[nextId].title), 'next', () => nav.startSheet(nextId));
}
