/* The teacher's Scores page: every scored session of every sheet, kept on this device.
   One card per sheet: a line of the first-try percent over time with the goal line, how many goal days in a row
   (a plan goal is usually "80% in three sessions in a row"), and the sessions as a table.
   "Share scores" makes a link that carries the scores inside it, to open on the teacher's own device.
   "Save CSV" saves a file in the same columns as the teacher's score list. */

import { el, esc } from '../util.js';
import { sessions, profile, toCSV, shareLink, streakAtGoal } from '../store.js';
import { arm, disarmAll } from '../access.js';
import * as UI from '../ui.js';

const $ = id => document.getElementById(id);

function chart(list, goalPct) {
  const W = 560, H = 190, L = 44, R = 14, T = 14, B = 30;
  const n = list.length, x = k => n === 1 ? (L + W - R) / 2 : L + (W - L - R) * k / (n - 1), y = p => T + (H - T - B) * (1 - p / 100);
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="Percent right on the first try, by session">';
  for (const p of [0, 50, 100]) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(p) + '" y2="' + y(p) + '" class="grid"/><text x="' + (L - 8) + '" y="' + (y(p) + 5) + '" class="ax" text-anchor="end">' + p + '%</text>';
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(goalPct) + '" y2="' + y(goalPct) + '" class="goal"/><text x="' + (W - R) + '" y="' + (y(goalPct) - 6) + '" class="gl" text-anchor="end">Goal ' + goalPct + '%</text>';
  if (n > 1) s += '<polyline class="ln" points="' + list.map((v, k) => x(k) + ',' + y(v.pct)).join(' ') + '"/>';
  list.forEach((v, k) => {
    s += '<circle cx="' + x(k) + '" cy="' + y(v.pct) + '" r="7" class="pt' + (v.pct >= goalPct ? ' met' : '') + (v.done ? '' : ' part') + '"/>';
    if (n <= 12 || k === n - 1 || k % Math.ceil(n / 8) === 0) s += '<text x="' + x(k) + '" y="' + (H - 8) + '" class="ax" text-anchor="middle">' + v.start.slice(5, 10).replace('-', '/') + '</text>';
  });
  return s + '</svg>';
}

function when(iso) {
  const d = new Date(iso);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function showScores(app, goBack) {
  disarmAll();
  UI.show('scores');
  const all = sessions().filter(s => s.scored > 0), who = profile();
  $('scoreswho').textContent = (who.name ? who.name + ' · ' : '') + all.length + ' session' + (all.length === 1 ? '' : 's') + ' on this device';
  const main = $('scoresmain'); main.innerHTML = '';
  const ids = [...new Set([...app.order, ...all.map(s => s.sheet)])];
  let any = false;
  for (const id of ids) {
    const list = all.filter(s => s.sheet === id);
    if (!list.length) continue;
    any = true;
    const sheet = app.sheets[id], goalPct = list[list.length - 1].goalPct || 80, run = streakAtGoal(id);
    const card = main.appendChild(el('section', 'scard'));
    card.appendChild(el('h3', '', esc(sheet ? sheet.title : list[0].title) + ' <small>' + esc(id.replace('-', ' ')) + '</small>' +
      '<span class="dots" aria-label="' + Math.min(run, 3) + ' of 3 goal sessions in a row">' + [0, 1, 2].map(k => '<i class="' + (k < run ? 'on' : '') + '"></i>').join('') +
      '<em>' + (run >= 3 ? 'Goal met 3 sessions in a row' : run + ' of 3 goal sessions in a row') + '</em></span>'));
    const grid = card.appendChild(el('div', 'sgrid'));
    grid.appendChild(el('div', 'schart', chart(list, goalPct)));
    const rows = list.slice(-8).reverse().map(s =>
      '<tr class="' + (s.done ? '' : 'part') + '"><td>' + when(s.start) + '</td><td><b>' + s.first + '/' + s.scored + '</b></td><td>' + s.pct + '%</td><td>' +
      (s.helped || 0) + '</td><td>' + s.fixed + '</td><td>' + s.shown + '</td><td>' + (s.fast || 0) + '</td><td>' + Math.max(1, Math.round(s.secs / 60)) + '</td><td>' +
      (s.mode === 'hover' ? 'hover ' + (s.dwellMs / 1000) + ' s' : 'click') + (s.done ? '' : ', not finished') + '</td></tr>').join('');
    grid.appendChild(el('div', 'stable', '<table><thead><tr><th>When</th><th>First try</th><th>%</th><th>With help</th><th>Fixed</th><th>Shown</th><th>Fast guesses</th><th>Min</th><th>How</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (list.length > 8 ? '<p class="more">' + (list.length - 8) + ' older sessions are in the CSV file.</p>' : '')));
  }
  if (!any) main.appendChild(el('p', 'sempty', 'No scores yet. They appear here after the first sheet.'));
  main.appendChild(el('p', 'snote', 'First try = right on the first pick with no help. With help = right after the Help button. Fixed = right on the second pick. Shown = the answer had to be shown. ' +
    'Fast guesses = wrong picks made much faster than this student’s careful answers. Scores stay on this device until you share or save them.'));

  const share = $('sc-share'), csv = $('sc-csv'), back = $('sc-back');
  share.onclick = async () => {
    const link = shareLink();
    try {
      if (navigator.share) { await navigator.share({ title: 'Worksheet scores', url: link }); return; }
      await navigator.clipboard.writeText(link); share.textContent = 'Link copied';
    } catch (e) {
      const box = el('textarea', 'sharebox'); box.value = link; main.prepend(box); box.focus(); box.select();
    }
    setTimeout(() => { share.textContent = 'Share scores'; }, 2500);
  };
  csv.onclick = () => {
    const a = el('a'); a.href = URL.createObjectURL(new Blob([toCSV()], { type: 'text/csv' }));
    a.download = 'worksheet-scores-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
  };
  arm(back, () => goBack());
}
