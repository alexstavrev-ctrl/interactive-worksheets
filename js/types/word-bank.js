/* SHEET TYPE: word-bank. "Pick a word from the Word Bank." One picture, one line with one blank, and the part's
   Word Bank. He picks one word; the blank fills; the finished sentence stays for a moment. It is the "finish the
   answer sentence" step of Where and When? made a type of its own. Made by tools/n2y_to_wordbank.mjs from the
   N2Y / Unique packets of a chapter: a Words sheet (the VOCAB packet: "What is this?" / "This is the ___.", the
   picture in color, a bank of words) and a Sentences sheet (the SENTENCE FRAMES WITH WORD BANK packet: the printed
   row drawing, the printed line with its small symbols, a bank of picture + word cards). docs/CONTENT.md has the
   data and the converter ("N2Y packets").

   sheet: { praise, studyLine, study: "hear" | "silent" | "off", cue?: "look",
            parts: [{label, name, bank: [words, printed order], bankShows: "word" | "picture+word"}],
            words: {word: {picture}}, items: [...] }
   item (a question): { id, label, part, guided?, picture, ask?, frame: "Javan lives in the ___.", syms?: {word: picture},
                        answer, cue?: "look" }
   item (Look first):  { id, kind: "study", label, part, scored: false }

   THE BANK. Every word of the part's bank is a choice on every problem of the part: a word that was used stays
   (so the last problem is as real as the first: 1 in 5 or 1 in 4 by guessing, every time). The bank gets a new order
   each session (ctx.order) and keeps it for the whole part, the practice round and the part's Look first screen,
   so a word keeps its place while he scans the bank again and again.

   THE VOICE (runner.js, THE VOICE). By itself the voice reads the problem's own line once: the question ("What is
   this?") or the line with the word "blank" ("Javan lives in the blank."). The question and the line can be picked
   to hear them. A bank card is NEVER read aloud and never handed to ctx.hear: not by itself, not on a hold, not on a
   pick, not when it is shown. The finished sentence is not read aloud. The cue at the bottom is written only, and
   can be picked to hear it while it stays.
   LOOK FIRST (the printed study page; sheet.study): the part's words, each over its picture, and "Go on". Nothing is
   asked there, so a card is not an answer: with study "hear" a card reads its own word ONLY when he taps it or holds
   the pointer still on it (engine/hear.js: the full hold, once per visit of the pointer). With "silent" the cards
   are shown and never read. Not scored, no stamp, no Help.

   THE WAY (Do it together, after a first miss, Help, practice): the picture gets a yellow frame and the first letter
   of the answer stands in the blank with a line after it ("a ____": never the bare letter, which could read as a
   word), and one line stays at the bottom: "The word starts with g." ("The answer starts with a." for an answer of
   two words). When two words of a bank share a first letter the letter would not tell them apart: the item (or the
   whole sheet) has cue "look", nothing is shown in the blank and the line is "Look at the picture. Read each word."
   In Do it together the pointer taps the picture, then the blank, then rests beside the right card. A blank at the
   start of a line gets a capital when it is filled. */

import { el, esc } from '../engine/util.js';

const STUDY = 'Look first. Read each word.';
const LOOK = 'Look at the picture. Read each word.';
const SEE_MS = 600;            // the finished sentence shows this long, in green, before the next question (the teacher, 12/11: right must feel instant)
const STEP_MS = 900;           // the pointer's taps in Do it together
const SPEAKER = '<svg class="wb-spk" viewBox="0 0 48 48" aria-hidden="true"><path d="M6 19h8.500l10.500-8.500v27L14.500 29H6z" fill="currentColor"/>' +
  '<path d="M31 17.500c3.200 3.600 3.200 9.400 0 13M36.500 12c6 6.800 6 17.200 0 24" fill="none" stroke="currentColor" stroke-width="3.800" stroke-linecap="round"/></svg>';

/* the bank's order of each part, for one run of a sheet (a new session or "Do it again" is a new ctx: a new order) */
const orders = new WeakMap();

const spokenLine = frame => frame.replace('___', 'blank');
const startsLine = frame => /^\s*___/.test(frame);
const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
/* the word as it goes into the blank: with a capital when the blank starts the line (the bank card keeps its own) */
export const fillOf = (frame, answer) => startsLine(frame) ? cap(answer) : answer;
const cueKind = (item, sheet) => (item.cue === 'look' || (sheet && sheet.cue === 'look')) ? 'look' : 'letter';
const cueLine = (item, sheet) => cueKind(item, sheet) === 'look' ? LOOK
  : 'The ' + (/\s/.test(item.answer.trim()) ? 'answer' : 'word') + ' starts with ' + item.answer.trim()[0].toLowerCase() + '.';
const partOf = (sheet, item) => ((sheet && sheet.parts) || [])[item.part || 0] || { bank: [] };

function bankOrder(ctx, item) {
  let m = orders.get(ctx);
  if (!m) orders.set(ctx, m = new Map());
  const k = item.part || 0;
  if (!m.has(k)) m.set(k, ctx.order(partOf(ctx.sheet, item).bank));
  return m.get(k);
}

/* the line, word by word; each word may carry its small picture under it (the first match from the left); the
   blank and the mark after it stay together, so a full stop never stands alone on a line */
function buildFrame(item, sheet, opt = {}) {
  const frame = el('div', 'wb-frame' + (opt.probe ? ' wb-probeline' : ''));
  const syms = Object.assign({}, item.syms || {});
  let blank = null;
  for (const tok of item.frame.split(/\s+/).filter(Boolean)) {
    if (tok.includes('___')) {
      const [before, after] = tok.split('___');
      const w = frame.appendChild(el('span', 'wb-w wb-b'));
      if (before) w.append(document.createTextNode(before));
      blank = w.appendChild(el('span', 'wb-blank'));
      /* the blank is as wide as the widest word of the sheet's banks, in every state: empty, the cue, filled. So
         the line never changes its line breaks when the word goes in */
      const sizer = blank.appendChild(el('span', 'wb-sizer'));
      sizer.setAttribute('aria-hidden', 'true');
      for (const word of new Set(((sheet && sheet.parts) || []).flatMap(p => p.bank))) sizer.appendChild(el('span', '', esc(startsLine(item.frame) ? cap(word) : word)));
      blank.appendChild(el('span', 'wb-in'));
      if (after) w.append(document.createTextNode(after));
      continue;
    }
    const w = frame.appendChild(el('span', 'wb-w'));
    w.appendChild(el('span', 'wb-t', esc(tok)));
    const key = tok.toLowerCase().replace(/’/g, "'").replace(/[.,?!]+$/g, '');
    if (syms[key]) {
      const im = w.appendChild(el('img'));
      im.src = 'assets/pictures/' + syms[key] + '.png'; im.alt = '';
      delete syms[key];
    }
  }
  return { frame, blank };
}

export default {
  id: 'word-bank',
  name: 'Pick a word from the Word Bank to finish the line',

  /* every line this type can say for an item. The sheet is handed over by the voice tool and the content check;
     without it only the item's own lines are known */
  lines(item, sheet) {
    if (item.kind === 'study') {
      const words = sheet && sheet.study === 'hear' ? partOf(sheet, item).bank : [];
      return [(sheet && sheet.studyLine) || STUDY, ...words];
    }
    return [...(item.ask ? [item.ask, item.ask + ' ' + spokenLine(item.frame)] : []), spokenLine(item.frame), cueLine(item, sheet), ...(sheet && sheet.praise ? [sheet.praise] : [])];
  },

  async run(ctx, item) {
    const sheet = ctx.sheet;
    ctx.warm(this.lines(item, sheet));
    if (item.kind === 'study') return study(ctx, item);
    const part = partOf(sheet, item);
    const bank = bankOrder(ctx, item);
    const pics = part.bankShows === 'picture+word';
    const fill = fillOf(item.frame, item.answer);
    const cue = cueLine(item, sheet), letter = cueKind(item, sheet) === 'letter';

    /* ---------- the page: the picture and the line, then the Word Bank ---------- */
    const page = el('div', 'wb-page');
    const top = page.appendChild(el('div', 'wb-top'));
    const pic = top.appendChild(el('div', 'wb-pic'));
    const im = pic.appendChild(el('img'));
    im.src = 'assets/pictures/' + item.picture + '.png'; im.alt = '';
    const q = top.appendChild(el('div', 'wb-q'));
    if (part.label) q.appendChild(el('span', 'wb-part', esc(part.label)));
    let ask = null;
    if (item.ask) {
      const m = /^(\S+)(.*)$/.exec(item.ask) || [0, '', item.ask];
      ask = q.appendChild(el('h2', 'ask wb-ask', '<b>' + esc(m[1]) + '</b>' + esc(m[2])));
      ctx.hear(ask, [item.ask]);
    }
    const { frame, blank } = buildFrame(item, sheet);
    q.appendChild(frame);
    blank.dataset.fill = fill;
    const inn = blank.querySelector('.wb-in');
    /* TAP THE SENTENCE FIRST (the teacher, 12/11/2026): the line pulses; his tap or hold on it reads it aloud and
       opens the Word Bank. Nothing is read by itself and nothing waits on a timer. A later tap reads it again. */
    let read = false;
    frame.classList.add('wb-tapme');
    const readIt = () => {
      if (!read) ctx.hear(frame, [spokenLine(item.frame)]);    // from now on the line is heard like any writing: tap it again to hear it again
      read = true; frame.classList.remove('wb-tapme');
      targets.forEach(t => t.el.classList.remove('wb-wait'));
      ctx.say((item.ask ? item.ask + ' ' : '') + spokenLine(item.frame), { role: 'asked' }).catch(() => {});   // the Words sheet: "What is this? This is the blank."
    };

    const box = page.appendChild(el('div', 'wb-bankbox'));
    box.appendChild(el('span', 'wb-banklabel', 'Word Bank'));
    const row = box.appendChild(el('div', 'wb-bank' + (pics ? ' wb-pics' : '')));
    row.style.setProperty('--n', bank.length);
    row.style.setProperty('--np', bank.length === 4 ? 2 : 3);
    const targets = bank.map(w => {
      const b = row.appendChild(el('button', 'choice wb-word'));
      const at = b.appendChild(el('i', 'wb-at'));
      if (pics && sheet.words && sheet.words[w]) {
        const ci = b.appendChild(el('img'));
        ci.src = 'assets/pictures/' + sheet.words[w].picture + '.png'; ci.alt = '';
      }
      b.appendChild(el('span', '', esc(w)));
      b.setAttribute('aria-label', w);
      b.classList.add('wb-wait');
      b.addEventListener('pointerdown', () => { if (!read) { frame.classList.remove('bump'); void frame.offsetWidth; frame.classList.add('bump'); } });
      return { el: b, correct: w === item.answer, label: w, point: at, state: () => read ? 'open' : 'wait' };
    });
    const lineTarget = { el: frame, label: 'the sentence', step: () => readIt(), state: () => read ? 'wait' : 'open', point: frame, mark: () => read ? '' : 'ok' };

    /* one letter size for every line of the sheet: hidden lines hold the sheet's frames, and the letters shrink just
       enough for the widest to fit the card on one line (where it cannot, it wraps the same way in every state) */
    const probe = q.appendChild(el('div', 'wb-probe'));
    probe.setAttribute('aria-hidden', 'true');
    for (const it of sheet.items) if (it.frame) probe.appendChild(buildFrame(it, sheet, { probe: true }).frame);
    const fit = () => {
      if (!page.isConnected) return;
      page.style.setProperty('--wb-k', '1');
      const have = q.clientWidth - parseFloat(getComputedStyle(q).paddingLeft) - parseFloat(getComputedStyle(q).paddingRight);
      for (let n = 0; n < 3; n++) {
        const need = Math.max(...[...probe.children].map(c => c.scrollWidth));
        if (!have || need <= have) break;
        const k = parseFloat(page.style.getPropertyValue('--wb-k')) || 1;
        page.style.setProperty('--wb-k', Math.max(.62, k * have / need * .985).toFixed(3));
      }
    };
    ctx.stage.append(page);
    fit();
    const fonts = document.fonts && document.fonts.addEventListener ? document.fonts : null;
    addEventListener('resize', fit);
    if (fonts) { fonts.addEventListener('loadingdone', fit); if (fonts.ready) fonts.ready.then(fit); }
    im.addEventListener('load', fit);

    const showCue = () => {
      pic.classList.add('wb-look');
      if (!letter || blank.classList.contains('wb-fill')) return;
      inn.innerHTML = '<span class="wb-letter">' + esc(fill[0]) + '</span><i class="wb-rule"></i>';
      blank.classList.add('wb-cue');
    };
    try {
      await ctx.ask({
        targets: [lineTarget, ...targets],
        snappy: true,
        onPage: true,
        model: async ({ guided } = {}) => {
          if (guided) {
            pic.classList.add('wb-look');
            ctx.point(pic); await ctx.wait(STEP_MS);
            ctx.point(blank); showCue(); await ctx.wait(STEP_MS);
          } else showCue();
          ctx.coach(cue);                                       // written only; it stays at the bottom while he picks
        },
        reveal: async () => { await ctx.say(ctx.phrases.reveal); },
        praise: item.guided ? undefined : sheet.praise,
        onRight: async () => {
          blank.classList.remove('wb-cue'); blank.classList.add('wb-fill');
          inn.textContent = fill;
          pic.classList.remove('wb-look');
          ctx.snd.type();
          await ctx.wait(SEE_MS);
        }
      });
    } finally {
      removeEventListener('resize', fit);
      if (fonts) fonts.removeEventListener('loadingdone', fit);
    }
  }
};

/* LOOK FIRST: the part's words over their pictures, in the bank's order of this session, and "Go on" */
async function study(ctx, item) {
  const sheet = ctx.sheet, part = partOf(sheet, item);
  const hear = sheet.study === 'hear';
  const line = sheet.studyLine || STUDY;
  const page = el('div', 'wb-page wb-studypage');
  const head = page.appendChild(el('h2', 'wb-studyhead', esc(line)));
  ctx.hear(head, [line]);
  const grid = page.appendChild(el('div', 'wb-study'));
  const words = bankOrder(ctx, item);
  grid.style.setProperty('--n', words.length);
  grid.style.setProperty('--np', words.length === 4 ? 2 : 3);
  for (const w of words) {
    const card = grid.appendChild(el('div', 'wb-card'));
    card.appendChild(el('span', 'wb-cw', esc(w)));
    const im = card.appendChild(el('img'));
    im.src = 'assets/pictures/' + ((sheet.words || {})[w] || {}).picture + '.png'; im.alt = '';
    if (hear && ctx.reads) { card.insertAdjacentHTML('beforeend', SPEAKER); ctx.hear(card, [w]); }   // read ONLY on his tap or hold
  }
  const go = page.appendChild(el('button', 'nav next wb-go', 'Go on'));
  ctx.stage.append(page);
  await ctx.ask({ targets: [{ el: go, correct: true, label: 'Go on' }], say: line, sayAlways: true, onPage: true, neutral: true, scored: false });
}
