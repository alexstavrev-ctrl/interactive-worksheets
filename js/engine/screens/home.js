/* Home: the sheets of the packet as big tiles. Holding the pointer on a tile (or a click) opens it.
   Each tile shows the last score, so the student sees what is done and what the next goal is. */

import { el, esc, todayISO } from '../util.js';
import { history, profile, streakAtGoal, metGoal, localDay, scoresUnsaved } from '../store.js';
import { arm, disarmAll } from '../access.js';
import * as UI from '../ui.js';
import { Snd } from '../audio.js';
import { warm } from '../speech.js';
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
    arm(t, () => { Snd.whoosh(); startSheet(id); });
  });
  /* the first lines of every sheet download now, while he picks: a tapped sheet starts reading at once */
  app.order.forEach(id => {
    const s = app.sheets[id], type = TYPES[s.type], first = (s.items || [])[0];
    try { warm([s.directions].concat(type && type.lines && first ? type.lines(first) : [])); } catch (e) { /* the voice is a bonus */ }
  });
  if (scoresUnsaved()) box.prepend(UI.unsavedNote());
  $('homeline').textContent = doneToday ? doneToday + ' of ' + app.order.length + ' done today' : 'Pick a sheet';
}
