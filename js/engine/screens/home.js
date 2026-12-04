/* Home: the sheets of the packet as big tiles. Holding the pointer on a tile (or a click) opens it.
   Each tile shows the last score, so the student sees what is done and what the next goal is. */

import { el, esc, todayISO } from '../util.js';
import { history, profile, streakAtGoal, metGoal, localDay, scoresUnsaved } from '../store.js';
import { arm, disarmAll } from '../access.js';
import * as UI from '../ui.js';
import { Snd } from '../audio.js';
import { TYPES } from '../../types/index.js';

const $ = id => document.getElementById(id);

export function showHome(app, startSheet) {
  disarmAll();
  UI.show('home');
  const who = profile(), today = todayISO();
  $('who').textContent = who.name ? who.name + "'s Worksheets" : 'My Worksheets';
  $('homesub').textContent = app.packet.title || '';
  const box = $('tiles'); box.innerHTML = '';
  let doneToday = 0;
  app.order.forEach((id, k) => {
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
      (s.icon ? '<span class="ticon art"><img src="assets/' + esc(s.icon) + '.png" alt=""></span>' : '') +
      '<span class="ttitle">' + esc(s.title) + '</span>' +
      '<span class="tsub">' + esc(s.strand || '') + '</span>' +
      (last
        ? '<span class="tlast' + (met ? ' met' : '') + '"><img class="ai" src="assets/star.png" alt=""><b>' + last.first + '</b> of ' + last.scored +
          (isToday ? ' today' : '') + (run >= 2 ? ' <i>' + Math.min(run, 3) + ' of 3 goal sessions</i>' : '') + '</span>'
        : '<span class="tlast new">Not done yet</span>');
    t.setAttribute('aria-label', s.title + (last ? ', last score ' + last.first + ' of ' + last.scored : ', not done yet'));
    box.appendChild(t);
    arm(t, () => { Snd.whoosh(); startSheet(id); });
  });
  if (scoresUnsaved()) box.prepend(UI.unsavedNote());
  $('homeline').textContent = doneToday ? doneToday + ' of ' + app.order.length + ' done today' : 'Pick a sheet';
}
