/* Home (Alex 12/11/2026: "over 11 different windows ... you should have probably 3"): three big group tiles,
   Morning Routine, Working on Goals, Unique Learning, plus a smaller button for adults that opens every score.
   A group with one sheet (the Morning Routine: one form a day) opens that sheet at once; a group with more opens a
   page of its sheets as big tiles, as before. Holding the pointer on a tile (or a click) opens it.
   Each sheet tile shows the last score, so the student sees what is done and what the next goal is.
   Which group a sheet is in: its own "group" field, else its code (R = morning, N = News2you/Unique, the rest
   = the goal sheets). Home from a sheet comes back to the group it was opened from. */

import { el, esc, todayISO } from '../util.js';
import { history, profile, streakAtGoal, metGoal, localDay, scoresUnsaved } from '../store.js';
import { arm, disarmAll } from '../access.js';
import * as UI from '../ui.js';
import { Snd } from '../audio.js';
import { warm } from '../speech.js';
import { TYPES } from '../../types/index.js';

const $ = id => document.getElementById(id);

export const GROUPS = [
  { key: 'morning', title: 'Morning Routine', pic: 'pictures/weather-sunny' },
  { key: 'goals', title: 'Working on Goals', pic: 'home/group-goals' },
  { key: 'unique', title: 'Unique Learning', pic: 'home/group-unique' }
];
export function groupOf(s) {
  if (s.group && GROUPS.some(g => g.key === s.group)) return s.group;
  const c = String(s.id || '').charAt(0).toUpperCase();
  return c === 'R' ? 'morning' : c === 'N' ? 'unique' : 'goals';
}

let openGroup = null;                     // the group page that is showing (null = the three groups)
const PLAIN = new Set(['clockface', 'stop']);
const base = icon => String(icon).split("/").pop();

function doneOn(id, today) { const h = history(id), last = h[h.length - 1]; return !!last && localDay(last) === today; }
function iconImg(s) {
  return '<img src="assets/tiles/' + esc(String(s.icon).split('/').pop()) + '.png" data-full="assets/' + esc(s.icon) + '.png" alt="">';
}
function fallback(node) {
  node.querySelectorAll('img[data-full]').forEach(im => { im.onerror = () => { im.onerror = null; im.src = im.dataset.full; }; });
}

export function showHome(app, startSheet, openScores) {
  disarmAll();
  UI.show('home');
  const who = profile(), today = todayISO();
  $('who').textContent = who.name ? who.name + "'s Worksheets" : 'My Worksheets';
  const box = $('tiles'); box.innerHTML = '';
  const back = $('groupback');
  const ids = g => app.order.filter(id => groupOf(app.sheets[id]) === g);
  if (openGroup && !ids(openGroup).length) openGroup = null;
  /* warm the first lines of every sheet now, while he picks: a tapped sheet starts reading at once */
  app.order.forEach(id => {
    const s = app.sheets[id], type = TYPES[s.type], first = (s.items || [])[0];
    try { warm([s.directions].concat(type && type.lines && first ? type.lines(first) : [])); } catch (e) { /* the voice is a bonus */ }
  });
  const open = id => { Snd.whoosh(); startSheet(id); };

  if (!openGroup) {
    $('homesub').textContent = '';
    back.hidden = true;
    box.className = 'tiles groups';
    let k = 0;
    for (const g of GROUPS) {
      const list = ids(g.key);
      if (!list.length) continue;
      const done = list.filter(id => doneOn(id, today)).length;
      const t = el('button', 'choice gbtn g-' + g.key + (done === list.length ? ' alldone' : ''));
      t.style.setProperty('--i', k++);
      t.innerHTML =
        '<span class="gbadge"><img src="assets/' + esc(g.pic) + '.png" alt=""></span>' +
        '<span class="gtext"><span class="ttitle">' + esc(g.title) + '</span>' +
        '<span class="gstat">' + (list.length === 1
          ? (done ? '<img class="ai" src="assets/star.png" alt="">Done today' : 'Ready')
          : (done ? '<img class="ai" src="assets/star.png" alt=""><b>' + done + '</b>&nbsp;of ' + list.length + ' done' : list.length + ' sheets')) + '</span></span>';
      t.setAttribute('aria-label', g.title + ', ' + done + ' of ' + list.length + ' done today');
      fallback(t);
      box.appendChild(t);
      arm(t, () => {
        if (list.length === 1) return open(list[0]);
        Snd.whoosh(); openGroup = g.key; showHome(app, startSheet, openScores);
      });
    }
    $('adultbtn').hidden = false;
    if (scoresUnsaved()) box.prepend(UI.unsavedNote());
    const doneAll = app.order.filter(id => doneOn(id, today)).length;
    $('homeline').textContent = doneAll ? doneAll + ' of ' + app.order.length + ' done today' : 'Pick one';
    return;
  }

  const g = GROUPS.find(x => x.key === openGroup), order = ids(openGroup);
  $('homesub').textContent = g.title;
  back.hidden = false;
  $('adultbtn').hidden = true;
  box.className = 'tiles' + (order.length <= 4 ? ' few' : '');
  let doneToday = 0;
  order.forEach((id, k) => {
    const s = app.sheets[id], type = TYPES[s.type];
    const h = history(id), last = h[h.length - 1];
    const isToday = !!last && localDay(last) === today;           // the day by this device's own clock
    if (isToday) doneToday++;
    const t = el('button', 'choice tile' + (isToday ? ' today' : ''));
    t.style.setProperty('--i', k);
    const met = metGoal(last);
    const run = streakAtGoal(id);
    t.innerHTML =
      '<span class="tnum">' + (k + 1) + '</span>' +
      (s.icon ? '<span class="ticon art"><img src="assets/tiles/' + esc(String(s.icon).split('/').pop()) + '.png" data-full="assets/' + esc(s.icon) + '.png" alt=""></span>' : '') +
      '<span class="ttitle">' + esc(s.title) + '</span>' +
      '<span class="tsub">' + esc(s.strand || '') + '</span>' +
      (last
        ? '<span class="tlast' + (met ? ' met' : '') + '"><img class="ai" src="assets/star.png" alt=""><b>' + last.first + '</b> of ' + last.scored +
          (isToday ? ' today' : '') + (run >= 2 ? ' <i>' + Math.min(run, 3) + ' of 3 goal sessions</i>' : '') + '</span>'
        : '<span class="tlast new">Not done yet</span>');
    t.setAttribute('aria-label', s.title + (last ? ', last score ' + last.first + ' of ' + last.scored : ', not done yet'));
    /* the tile shows the picture's small trimmed copy from the art library (images/tiles, 12/07/2026: the full
       pictures were 3.6 MB on this one page, and their white margins kept them small); a sheet whose picture
       has no tile copy yet shows the full picture */
    const im = t.querySelector('.ticon img');
    if (im) im.onerror = () => { im.onerror = null; im.src = im.dataset.full; };
    box.appendChild(t);
    arm(t, () => open(id));
  });
  if (scoresUnsaved()) box.prepend(UI.unsavedNote());
  $('homeline').textContent = doneToday ? doneToday + ' of ' + order.length + ' done today' : 'Pick a sheet';
}

/* the Back button on a group page: to the three groups */
export function initHome(app, startSheet, openScores) {
  /* for adults: every score of every sheet (the Scores page), in the top bar beside Teacher, out of the student's
     choices (Astra's design check 12/11: a fourth raised button drew the eye like a student choice) */
  arm($('adultbtn'), () => { if (openScores) openScores(); }, { keep: true, gate: false });
  arm($('groupback'), () => { Snd.whoosh(); openGroup = null; showHome(app, startSheet, openScores); }, { keep: true, gate: false });
}
