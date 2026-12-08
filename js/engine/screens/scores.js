/* The teacher's Scores page: every scored session of every sheet, kept on this device.
   One card per sheet: a line of the first-try percent over time with the goal line, how many goal sessions in a row
   (a common mastery goal is "80% in three sessions in a row"), and the sessions as a table.
   When scores of more than one student are on the device (they came in by link), every student has his own cards.
   "Share scores" makes a link that carries the scores inside it, to open on the teacher's own device.
   "Save CSV" saves a file in the same columns as the teacher's score list. */

import { el, esc, todayISO } from '../util.js';
import { sessions, profile, toCSV, shareLink, goalRun, metGoal, localDay, scoresUnsaved, isTest, nameKey } from '../store.js';
import { arm, disarmAll } from '../access.js';
import * as UI from '../ui.js';

const $ = id => document.getElementById(id);

function chart(list, goalPct) {
  const W = 560, H = 190, L = 44, R = 26, T = 14, B = 30;
  const n = list.length, x = k => n === 1 ? (L + W - R) / 2 : L + (W - L - R) * k / (n - 1), y = p => T + (H - T - B) * (1 - p / 100);
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart" role="img" aria-label="Percent right on the first try, by session">';
  for (const p of [0, 50, 100]) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(p) + '" y2="' + y(p) + '" class="grid"/><text x="' + (L - 8) + '" y="' + (y(p) + 5) + '" class="ax" text-anchor="end">' + p + '%</text>';
  s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(goalPct) + '" y2="' + y(goalPct) + '" class="goal"/><text x="' + (W - R) + '" y="' + (y(goalPct) - 6) + '" class="gl" text-anchor="end">Goal ' + goalPct + '%</text>';
  if (n > 1) s += '<polyline class="ln" points="' + list.map((v, k) => x(k) + ',' + y(v.pct)).join(' ') + '"/>';
  list.forEach((v, k) => {
    s += '<circle cx="' + x(k) + '" cy="' + y(v.pct) + '" r="7" class="pt' + (metGoal(v) ? ' met' : '') + (v.done ? '' : ' part') + '"/>';
    if (n <= 12 || k === n - 1 || k % Math.ceil(n / 8) === 0) s += '<text x="' + x(k) + '" y="' + (H - 8) + '" class="ax" text-anchor="middle">' + localDay(v).slice(5).replace('-', '/') + '</text>';
  });
  return s + '</svg>';
}

function when(iso) {
  const d = new Date(iso);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/* note: one line to show at the top (what a "Share scores" link that was just opened brought) */
/* a sheet whose problems say what they practise (the morning routine): the newest session added up by kind, the
   teacher-set routine problems on a line of their own, so they do not thin out the numbers of the skills */
function kindsLine(s) {
  if (!s || !Array.isArray(s.kinds) || !s.kinds.length) return '';
  const one = p => esc(p.name) + ' <b>' + p.first + '/' + p.scored + '</b>';
  const skills = s.kinds.filter(p => !p.routine), routine = s.kinds.filter(p => p.routine);
  return '<p class="skinds">Newest session, by what the problems practise' + (s.done ? '' : ' (of the whole sheet; not finished)') + ': ' + skills.map(one).join(' &middot; ') + '</p>' +
    (routine.length ? '<p class="skinds routine">Routine problems, set by the teacher: ' + routine.map(one).join(' &middot; ') + '</p>' : '');
}

export function showScores(app, goBack, note) {
  disarmAll();
  UI.show('scores');
  const all = sessions().filter(s => s.scored > 0), who = profile();
  /* One student is one name, however it was typed ("Sam", "sam "): the same rule as the history on the home and
     the end page (store.js, nameKey), so the goal count here and there is the same. The newest spelling is shown. */
  const shownAs = new Map();
  for (const s of all) if (nameKey(s.student)) shownAs.set(nameKey(s.student), String(s.student).trim());
  const named = [...shownAs.keys()];
  const names = who.name ? [who.name] : [...shownAs.values()].slice(0, 3);   // on the teacher's device the name comes with the scores
  $('scoreswho').textContent = (names.length ? names.join(', ') + ' · ' : '') + all.length + ' session' + (all.length === 1 ? '' : 's') + ' on this device';
  const main = $('scoresmain'); main.innerHTML = '';
  /* One student (the student's own device): one card per sheet, with everything on the device in it.
     More than one name, or a name and sessions with no name: each one's sessions are kept apart, so no chart,
     table or goal count mixes two students. */
  const noName = all.some(s => !nameKey(s.student));
  const groups = named.length > 1 || (named.length === 1 && noName) ? [...named, ...(noName ? [''] : [])] : [null];
  let any = false;
  for (const student of groups) {
    const mine = student == null ? all : all.filter(s => nameKey(s.student) === student);
    for (const id of [...new Set([...app.order, ...mine.map(s => s.sheet)])]) {
      const list = mine.filter(s => s.sheet === id);
      if (!list.length) continue;
      any = true;
      const sheet = app.sheets[id], goalPct = list[list.length - 1].goalPct || 80, run = goalRun(list.filter(s => s.done && !isTest(s)));   // a test link's session is never a goal session
      const card = main.appendChild(el('section', 'scard'));
      card.appendChild(el('h3', '', (student == null ? '' : '<span class="swho">' + esc(shownAs.get(student) || 'No name') + '</span>') +
        esc(sheet ? sheet.title : list[0].title) + ' <small>' + esc(id.replace('-', ' ')) + '</small>' +
        '<span class="dots" aria-label="' + Math.min(run, 3) + ' of 3 goal sessions in a row">' + [0, 1, 2].map(k => '<i class="' + (k < run ? 'on' : '') + '"></i>').join('') +
        '<em>' + (run >= 3 ? 'Goal met 3 sessions in a row' : run + ' of 3 goal sessions in a row') + '</em></span>'));
      const grid = card.appendChild(el('div', 'sgrid'));
      grid.appendChild(el('div', 'schart', chart(list.filter(s => !isTest(s)), goalPct)));   // a test link's session is no point of his line (it stays in the table, marked "test")
      const rows = list.slice(-8).reverse().map(s =>
        '<tr class="' + (s.done ? '' : 'part') + '"><td>' + when(s.start) + '</td><td><b>' + s.first + '/' + s.scored + '</b></td><td>' + s.pct + '%</td><td>' +
        (s.helped || 0) + '</td><td>' + s.fixed + '</td><td>' + s.shown + '</td><td>' + (s.fast || 0) + '</td><td>' + Math.max(1, Math.round(s.secs / 60)) + '</td><td>' +
        (s.mode === 'hover' ? 'hover ' + (s.dwellMs / 1000) + ' s' : s.mode === 'both' ? 'hover and click' : 'click') + (s.done ? '' : ', not finished') +
        ((s.supports || []).includes('test mode') ? ', test' : '') + '</td></tr>').join('');
      grid.appendChild(el('div', 'stable', '<table><thead><tr><th>When</th><th>First try</th><th>%</th><th>With help</th><th>Fixed</th><th>Shown</th><th>Fast guesses</th><th>Min</th><th>How</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        kindsLine(list[list.length - 1]) +
        (list.length > 8 ? '<p class="more">' + (list.length - 8) + ' older sessions are in the CSV file.</p>' : '')));
    }
  }
  if (!any) main.appendChild(el('p', 'sempty', 'No scores yet. They appear here after the first sheet.'));
  main.appendChild(el('p', 'snote', 'First try = right on the first pick with no help. With help = right on the first pick after the Help button, with "Count aloud" on, or after the sample’s count was read aloud. Fixed = right on the second pick. Shown = the answer had to be shown. ' +
    'Fast guesses = wrong picks made much faster than this student’s careful answers. A row marked "test" was made with a test link: it is no score and no point on the chart. Scores stay on this device until you share or save them.'));

  const share = $('sc-share'), csv = $('sc-csv'), back = $('sc-back');
  const tell = msg => { let n = main.querySelector('.stell'); if (!n) { n = el('p', 'stell'); main.prepend(n); } n.textContent = msg; };
  if (note) tell(note);
  if (scoresUnsaved()) main.prepend(UI.unsavedNote());
  const linkReady = shareLink();                      // made ahead, so the share sheet opens right on the tap
  share.onclick = async () => {
    const { link, count, total } = await linkReady;
    const part = count < total ? 'The link has the newest ' + count + ' of ' + total + ' sessions. Save CSV has all of them.' : '';
    try {
      if (navigator.share) await navigator.share({ title: 'Worksheet scores', url: link });
      else { await navigator.clipboard.writeText(link); tell('Link copied. Open it on your own device to see these scores there. ' + part); return; }
      if (part) tell(part);
    } catch (e) {
      if (e && e.name === 'AbortError') return;       // the share sheet was closed
      const box = el('textarea', 'sharebox'); box.value = link; box.readOnly = true; main.prepend(box); box.focus(); box.select();
      tell('Copy this link and open it on your own device. ' + part);
    }
  };
  csv.onclick = async () => {
    const name = 'worksheet-scores-' + todayISO() + '.csv', data = toCSV();
    try {                                             // an iPad: the share sheet (AirDrop, Mail, Save to Files)
      const file = new File([data], name, { type: 'text/csv' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Worksheet scores' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = el('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    tell('Saved ' + name + ' to this device.');
  };
  arm(back, () => goBack());
}
