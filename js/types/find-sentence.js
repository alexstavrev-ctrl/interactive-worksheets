/* SHEET TYPE: find-sentence. "Read. Find the answer. Pick one sentence."
   A short story of six lines and one question (Where ...? or When ...?). The student answers by picking the line
   of the story that answers the question. The picked line is then written into the answer box under the
   question, the way the printed sheet has him type one sentence.

   item: { who: 'Owen', sentences: [six lines], question: 'Where does Owen work?', wh: 'where' | 'when', answer: 3 }
         (answer = the number of the line, counting from 1)

   The page, in the order of the printed sheet: the story as six rows, then the question in a white card with the
   empty answer box under it.
   Each row has one big button at its left end, and only that button picks the row. The words are not a target,
   so the pointer can follow a line while it is read without picking it. The row shows what its button shows:
   held, right, wrong, shown.

   The right line is never marked or hinted at before an answer. While the story is read aloud every line lights
   in its turn, all six the same way, and nothing more.

   Read aloud ("Read problems aloud" in the Menu, with the voice on). A reading goal has the student read the story
   himself, with text-to-speech there when he wants it. So in a scored problem the question is said and the story
   is NOT read to him: each row has a speaker button at its right end that reads that one line. It works while its
   row can be picked, with a shorter hold than an answer, and every use is counted for the teacher ("read aloud
   used"). The whole story is read aloud, line by line, only where the way is shown: in "Do it together" and in
   practice.
   A sheet for a listening goal says "storyAloud": "first" in its data. Then every problem reads the question, the
   six lines and the question again before the buttons open.
   With read aloud off there are no speaker buttons and nothing is read: he reads by himself.

   Model (Do it together, after a first miss, Help, practice): what the question word asks for ("Where tells a
   place." / "When tells a time."), then the question again. It never points at a line. In "Do it together" and
   in practice the story is read first.
   After a second miss the answer line is read out, and the engine shows its row for him to pick. */

import { el, esc } from '../engine/util.js';
import { arm } from '../engine/access.js';

/* what each question word asks for, and the praise that names what he found */
const CUE = { where: 'Where tells a place.', when: 'When tells a time.', who: 'Who tells a person.', other: 'Find the line that answers the question.' };
const PRAISE = { where: 'You found the place.', when: 'You found the time.', who: 'You found the person.', other: 'You found the answer.' };

const HEAR_PART = .6;      // the hold on a speaker button, as a part of the hold on an answer (the hold time in the Menu)
const HEAR_MIN = 500;      // and never shorter than this (ms)
const TYPE_MS = 1000;      // about how long the answer takes to write itself into the box
const SEE_MS = 1100;       // the finished answer stays in the box this long before the page goes on
/* the states of a row's button that the row copies, so the whole row shows what its button shows */
const MIRROR = ['dwelling', 'yes', 'no', 'soft', 'show'];
const SPEAKER = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 19h8.500l10.500-8.500v27L14.500 29H6z" fill="currentColor"/>' +
  '<path d="M31 17.500c3.200 3.600 3.200 9.400 0 13M36.500 12c6 6.800 6 17.200 0 24" fill="none" stroke="currentColor" stroke-width="3.800" stroke-linecap="round"/></svg>';

export default {
  id: 'find-sentence',
  name: 'Read a story, pick the sentence that answers the question',

  /* every line this type can say for an item (the voice tool records them) */
  lines(item) {
    return [...item.sentences, item.question, CUE[item.wh] || CUE.other, PRAISE[item.wh] || PRAISE.other];
  },

  async run(ctx, item) {
    const st = ctx.settings;
    const reads = !!(st.readAloud && st.voice && st.sounds);        // the voice may read to him: speaker buttons, and the story where the way is shown
    const first = reads && ctx.sheet.storyAloud === 'first';        // a listening sheet: the story is read before every question
    const right = item.answer - 1, answer = item.sentences[right];
    const cue = CUE[item.wh] || CUE.other, praise = PRAISE[item.wh] || PRAISE.other;

    /* ---------- the page ---------- */
    const page = el('div', 'fs-page');
    const story = page.appendChild(el('div', 'fs-story'));          // the story first, then the question, as printed
    const card = page.appendChild(el('div', 'fs-q'));
    const m = /^(\S+)(.*)$/.exec(item.question) || [0, '', item.question];
    card.appendChild(el('h2', 'ask fs-ask', '<b>' + esc(m[1]) + '</b>' + esc(m[2])));
    const box = card.appendChild(el('div', 'fs-ans', '<span class="fs-ans-text"></span><i class="fs-caret"></i>'));
    box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'Answer box, empty');
    const rows = [], picks = [], hears = [];
    item.sentences.forEach((s, k) => {
      const row = story.appendChild(el('div', 'fs-row'));
      const b = row.appendChild(el('button', 'fs-pickbtn', '<i class="fs-ring"></i>'));
      b.setAttribute('aria-label', 'Pick line ' + (k + 1) + ': ' + s);
      row.appendChild(el('span', 'fs-text', esc(s)));
      if (reads) {
        const h = row.appendChild(el('button', 'fs-hear', SPEAKER));
        h.setAttribute('aria-label', 'Hear line ' + (k + 1) + ' again');
        hears.push(h);
      }
      rows.push(row); picks.push(b);
    });

    /* one letter size for every story of the sheet: a hidden row holds the sheet's lines, and the letters shrink
       just enough for its widest line to fit a row */
    const probe = story.appendChild(el('div', 'fs-row fs-probe', '<span class="fs-pickbtn"></span><span class="fs-text"></span>' + (reads ? '<span class="fs-hear"></span>' : '')));
    probe.setAttribute('aria-hidden', 'true');
    const probeText = probe.querySelector('.fs-text');
    probeText.innerHTML = ctx.sheet.items.flatMap(it => it.sentences || []).map(esc).join('<br>');
    const fit = () => {
      if (!page.isConnected) return;
      page.style.setProperty('--fs-k', '1');
      for (let n = 0; n < 3; n++) {
        const need = probeText.scrollWidth, have = probeText.clientWidth;
        if (!have || need <= have) break;
        const k = parseFloat(page.style.getPropertyValue('--fs-k')) || 1;
        page.style.setProperty('--fs-k', Math.max(.5, k * have / need * .985).toFixed(3));
      }
    };
    ctx.stage.append(page);
    fit();
    const fonts = document.fonts && document.fonts.addEventListener ? document.fonts : null;      // letters that load late change the widths
    addEventListener('resize', fit);
    if (fonts) { fonts.addEventListener('loadingdone', fit); if (fonts.ready) fonts.ready.then(fit); }

    /* ---------- reading ---------- */
    let reading = 0;          // every reading of a line has a number; only the last one may put a row's light out
    let heard = 0;            // the number of a reading he asked for with a speaker button, while it is going on
    const dark = () => rows.forEach(r => r.classList.remove('fs-reading'));
    const readLine = async (k, opt) => {
      const my = ++reading;
      dark();
      rows[k].classList.add('fs-reading');
      try { await ctx.say(item.sentences[k], opt); } finally {
        if (my === reading) rows[k].classList.remove('fs-reading');
        if (heard === my) heard = 0;
      }
    };
    const readStory = async () => {
      for (let k = 0; k < rows.length; k++) { await readLine(k, { caption: false }); await ctx.wait(140); }
    };

    /* a row's speaker button works while that row can be picked (while the engine waits for a pick on it).
       The hold on a speaker is shorter than the hold on an answer: it only reads a line again. */
    const hearMs = Math.max(HEAR_MIN, Math.round((st.dwellMs || 1500) * HEAR_PART));
    const offs = hears.map(() => null);
    const hearOn = (k, on) => {
      if (!hears[k] || on === !!offs[k]) return;
      if (on) {
        offs[k] = arm(hears[k], () => {
          ctx.note('tts');
          heard = reading + 1;
          readLine(k, { caption: false }).catch(() => { /* the sheet was left */ });
        }, { dwellMs: hearMs, tone: false, gate: false });
      } else { offs[k](); offs[k] = null; }
    };
    /* each row copies its button's state; the page knows when the answer is shown and when it is picked */
    const sync = () => {
      let waiting = false, shown = false, over = false;
      picks.forEach((b, k) => {
        const s = MIRROR.filter(c => b.classList.contains(c)).join(' ');
        if (rows[k].dataset.s !== s) rows[k].dataset.s = s;
        const canPick = b.hasAttribute('data-armed');
        hearOn(k, canPick);
        if (canPick) waiting = true;
        if (b.classList.contains('show')) shown = true;
        if (b.classList.contains('yes')) over = true;
      });
      page.classList.toggle('fs-shown', shown && !over);
      page.classList.toggle('fs-over', over);
      if (!waiting && heard) { heard = 0; reading++; dark(); }      // he picked while a line was read again: its light goes out
    };
    const watch = new MutationObserver(sync);
    picks.forEach(b => watch.observe(b, { attributes: true, attributeFilter: ['class', 'data-armed'] }));

    /* the picked sentence writes itself into the answer box, and stays there for a moment */
    const typeAnswer = async () => {
      const out = box.firstChild;
      box.classList.add('fs-typing');
      const per = Math.max(12, Math.min(40, TYPE_MS / answer.length));
      for (let k = 1; k <= answer.length; k++) {
        out.textContent = answer.slice(0, k);
        if (answer[k - 1] !== ' ') ctx.snd.type();
        await ctx.wait(per);
      }
      box.classList.remove('fs-typing'); box.classList.add('fs-typed');
      box.setAttribute('aria-label', 'Answer: ' + answer);
      await ctx.wait(SEE_MS);
    };

    try {
      await ctx.ask({
        targets: picks.map((b, k) => ({ el: b, correct: k === right, label: 'line ' + (k + 1) })),
        say: item.question,
        sayAlways: true,
        look: async () => { if (first) { await readStory(); await ctx.say(item.question); } },
        model: async o => {
          if (o && o.guided && reads) await readStory();
          await ctx.say(cue);
          await ctx.say(item.question);
        },
        reveal: async () => { await ctx.say(ctx.phrases.reveal); await readLine(right); },
        praise,
        onRight: () => typeAnswer()
      });
    } finally {
      watch.disconnect();
      hears.forEach((h, k) => hearOn(k, false));
      removeEventListener('resize', fit);
      if (fonts) fonts.removeEventListener('loadingdone', fit);
    }
  }
};
