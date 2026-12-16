/* SHEET TYPE: calc-story. "Type what the box shows. Press =. Pick how much."
   A short shopping story, the two things with their prices, a box that shows the keys to type (5 + 3 =), and a
   calculator. The student types the keys on the calculator, reads the display, and picks how much.

   item: { story: 'How much for a hamburger at $5 and a soda at $3?', keys: ['5', '+', '3', '='],
           things: [{ name: 'hamburger', price: 5, picture: 'hamburger' }, { name: 'soda', price: 3, picture: 'soda' }],
           choices: [2, 8, 15], answer: 8 }
   The wrong choices are named mistakes (the wrong sign: 5 - 3, 5 x 3) and come from the sheet's data.

   EVERY KEY PRESS IS A RESPONSE, and so is the last pick: a problem with four keys has five responses, and each
   one is written in the teacher's record. THE PROBLEM HAS ONE SCORE, as on the printed sheet: it is right on the
   first try only when every key and the last pick were right on the first try. (Scored key by key, a student
   could miss every total and still meet the goal.) Typing on the calculator is the skill, so pressing keys at
   random cannot get anyone through: a wrong key is told like any wrong answer, the right key is shown, and the
   problem's stamp is not a star.

   Model (Do it together, after a wrong key, Help, practice): the key to press pulses in the box and on the
   calculator, with "Press 5." For the last pick the display pulses, with "Look at the calculator."

   The voice (engine/runner.js, THE VOICE): the story is the problem, read once. Everything else is written only:
   "Press 5.", the name of a key that was pressed, "How much?" over the three answers (the story has asked it
   already), "Look at the calculator.", the answer after a second miss and the praise. This sheet has no count for
   the voice to say; the way is shown by the key that pulses in the box and on the calculator.
   Picked to hear: the story, "How much?" and the line at the bottom. The "Type this" box cannot be picked to hear
   it: reading its keys is what this sheet scores, and Help shows the next key (the answer then counts as helped).

   The calculator only takes the key that is asked for; the other keys (C too) are wrong keys at that moment.
   One key is left out each time: the key that was just pressed rests for one press (it is a little dim and cannot
   be picked), unless it is also the next key. With hover the pointer is still on that key when the next press
   opens, and a pointer that only stays there must not type the key a second time. */

import { el, esc } from '../engine/util.js';
import { picture } from '../parts/picture.js';

/* the pad, row by row, the way a pocket calculator sets its keys */
const PAD = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', 'C', '0', '=', '+'];
/* other ways a sheet's data may write a key */
const SIGNS = { '-': '−', '*': '×', 'x': '×', 'X': '×', '/': '÷', 'c': 'C' };
/* what the voice calls a key that is not a number */
const NAMES = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by', '=': 'equals', 'C': 'clear' };

const sign = k => SIGNS[k] || String(k);
const keyName = k => NAMES[sign(k)] || String(k);
const isDigit = k => /^\d$/.test(k);
const kind = k => isDigit(k) ? 'cs-digit' : k === '=' ? 'cs-eq' : k === 'C' ? 'cs-clr' : 'cs-op';
/* the keys of a problem that the pad has (all of them, unless the sheet's data is wrong) */
const padKeys = item => item.keys.map(sign).filter(k => PAD.includes(k));

/* keys -> numbers and signs: ['1','2','+','5'] -> ['12', '+', '5'] */
function tokens(keys) {
  const out = [];
  for (const k of keys) {
    if (isDigit(k) && out.length && /^\d+$/.test(out[out.length - 1])) out[out.length - 1] += k;
    else out.push(k);
  }
  return out;
}

function apply(a, op, b) {
  return op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : op === '÷' ? (b ? a / b : NaN) : b;
}
const show = v => Number.isFinite(v) ? String(Math.round(v * 100) / 100) : 'Error';

/* what a calculator shows after these keys. The big line is the number: the one being typed, the first number
   again after a sign, and the answer after "=". The small top line keeps what was typed, from the first sign on
   ("5 +", "5 + 3", "5 + 3 ="). */
function screen(keys) {
  const t = tokens(keys);
  let total = null, op = null, pending = null, num = '0';
  for (const x of t) {
    if (/^\d+$/.test(x)) { pending = +x; num = x; continue; }
    if (pending != null) total = total == null || !op ? pending : apply(total, op, pending);
    pending = null;
    op = x === '=' ? null : x;
    num = show(total == null ? 0 : total);
  }
  return { expr: t.length > 1 ? t.join(' ') : '', num };
}

/* "5 plus 3" for the voice */
const sentence = keys => tokens(keys.filter(k => k !== '=')).map(keyName).join(' ');

const pressLine = k => 'Press ' + keyName(k) + '.';
const totalLine = (keys, total) => '$' + total + '. ' + sentence(keys) + ' is ' + total + '.';

/* The aide skipped the problem while the keys were being typed. The engine has counted that one response as
   skipped and leaves the problem open, because more responses were to come. The responses that are left are
   skipped the same way, each in turn (a question with nothing to pick, skipped at once), so that the score record
   holds every response of the problem, and the last one closes the problem and sets its stamp. */
async function skipRest(ctx, whats) {
  let skipNow = null;
  try { ({ skipNow } = await import('../engine/runner.js')); } catch (e) { return; }
  if (typeof skipNow !== 'function') return;
  const timer = setInterval(skipNow, 30);
  try {
    for (let i = 0; i < whats.length; i++) {
      await ctx.ask({ targets: [], light: true, again: true, more: i < whats.length - 1, what: whats[i] });
    }
  } finally { clearInterval(timer); }
}

export default {
  id: 'calc-story',
  name: 'Story problem: type it on the calculator, pick how much',

  /* no count(item): a problem has one score (the engine takes the worst of its responses) */

  /* every line this type can say for an item (the voice tool records them) */
  lines(item) {
    const keys = padKeys(item), total = item.answer;
    const out = [item.story, 'How much?', 'Look at the calculator.', 'It is $' + total + '.', totalLine(keys, total)];
    for (const k of keys) out.push(keyName(k), pressLine(k));
    return [...new Set(out)];
  },

  async run(ctx, item) {
    const keys = padKeys(item), total = item.answer;
    if (keys.length !== item.keys.length) console.warn('calc-story: problem ' + item.id + ' has a key that the pad does not have');

    /* ---------- the page: story, things and the box on the left, the calculator on the right ---------- */
    const page = el('div', 'cs-page'), left = el('div', 'cs-left'), right = el('div', 'cs-right'), calc = el('div', 'cs-calc');

    const story = el('p', 'cs-story', esc(item.story).replace(/\$\d+(?:\.\d+)?/g, m => '<b>' + m + '</b>'));

    const things = el('div', 'cs-things');
    for (const t of item.things || []) {
      const card = el('div', 'cs-thing');
      const pic = el('div', 'cs-picbox');
      pic.appendChild(picture(t.picture));
      card.append(pic, el('span', 'cs-tname', esc(t.name)), el('span', 'cs-price', (t.quantity ? esc(t.quantity) + ' at ' : item.share ? 'Total: ' : '') + '$' + esc(t.price)));
      things.appendChild(card);
    }

    const box = el('div', 'cs-box');
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', 'Type this: ' + keys.map(keyName).join(' '));
    box.appendChild(el('span', 'cs-type', 'Type this:'));          // the printed box's own label
    const caps = keys.map(k => box.appendChild(el('span', 'cs-cap ' + kind(k), esc(k))));

    const answer = el('div', 'cs-answer cs-off');
    const row = el('div', 'cs-choices');
    const cards = ctx.order(item.choices, false, c => String(c) === String(total)).map(c => {
      const b = row.appendChild(el('button', 'choice cs-ans', '$' + esc(c)));
      return { el: b, correct: String(c) === String(total), label: '$' + c };
    });
    const howMuch = el('h2', 'ask cs-q', 'How much?');
    answer.append(howMuch, row);
    left.append(story, things, box, answer);

    const display = el('div', 'cs-display');
    const expr = display.appendChild(el('span', 'cs-expr'));
    const num = display.appendChild(el('span', 'cs-num', '0'));
    display.setAttribute('aria-live', 'polite');
    /* the pad is dim while the story is read; it wakes when it is time to type */
    const pad = el('div', 'cs-pad cs-wait');
    const pads = PAD.map(k => {
      const b = pad.appendChild(el('button', 'cs-key ' + kind(k), k));
      b.setAttribute('aria-label', keyName(k));
      return { el: b, sign: k };
    });
    calc.append(display, pad);
    right.append(calc);
    page.append(left, right);
    ctx.stage.append(page);
    ctx.hear(story, [item.story]);

    const wake = () => pad.classList.remove('cs-wait');
    const uncue = () => { for (const n of page.querySelectorAll('.cs-cue')) n.classList.remove('cs-cue'); };
    const typed = n => { const s = screen(keys.slice(0, n)); expr.textContent = s.expr; num.textContent = s.num; };
    const pulse = () => { display.classList.remove('cs-look'); void display.offsetWidth; display.classList.add('cs-look'); };
    /* One hidden mark in the stage for each response that opens. Nothing shows. The test robot (tests/robot.mjs)
       counts the stage's children to see that something new has opened; with the mark its "help" plan asks for
       help at every response, not once for the whole problem. */
    const mark = () => { const m = el('i', 'cs-step'); m.hidden = true; ctx.stage.append(m); };
    const whatKey = n => 'key ' + (n + 1);

    if (ctx.sheet.tapToOpen && !item.guided) { await ctx.openQuestion(story, item.story); wake(); }
    /* ---------- the keys, one response each ---------- */
    for (let n = 0; n < keys.length; n++) {
      const k = keys[n], want = pads.find(p => p.sign === k);
      caps.forEach((c, j) => c.classList.toggle('cs-next', j === n));
      /* the key that was just pressed rests for this press */
      const last = n > 0 && keys[n - 1] !== k ? pads.find(p => p.sign === keys[n - 1]) : null;
      for (const p of pads) {
        p.el.classList.toggle('cs-rest', p === last);
        if (p === last) { p.el.classList.remove('yes', 'no', 'soft', 'show', 'rest', 'live'); delete p.el.dataset.t; }
      }
      /* show the way: this key, in the box and on the calculator */
      const cue = async () => {
        wake();
        caps[n].classList.add('cs-cue'); want.el.classList.add('cs-cue');
        await ctx.say(pressLine(k));
      };
      mark();
      const res = await ctx.ask({
        targets: pads.filter(p => p !== last).map(p => ({ el: p.el, correct: p === want, label: p.sign })),
        say: n === 0 ? item.story : '',
        sayAlways: n === 0,
        look: async () => wake(),
        model: cue,
        /* after a second wrong key only the right key works: the other keys go dim */
        reveal: async () => { pad.classList.add('cs-only'); await cue(); },
        praise: keyName(k),
        onRight: () => {
          uncue(); pad.classList.remove('cs-only');
          caps[n].classList.remove('cs-next'); caps[n].classList.add('cs-ok');
          typed(n + 1); ctx.snd.key();
        },
        light: true, more: true, again: n > 0, what: whatKey(n)
      });
      if (res.out === 'skip') {                             // the aide skipped the problem
        if (!item.guided && !ctx.practice) await skipRest(ctx, [...keys.slice(n + 1).map((x, j) => whatKey(n + 1 + j)), 'total']);
        return;
      }
    }

    /* ---------- "=" is pressed: the display has the answer, the three answers come in ---------- */
    caps.forEach(c => c.classList.remove('cs-next'));
    /* the typing is done: the keys go dim and lose their marks, the display keeps the answer */
    pad.classList.remove('cs-only'); pad.classList.add('cs-wait');
    for (const p of pads) p.el.classList.remove('yes', 'no', 'soft', 'show', 'rest', 'live', 'cs-rest');
    answer.classList.remove('cs-off'); answer.classList.add('cs-on');
    mark();
    ctx.hear(howMuch, ['How much?']);                      // (only now: until "=" the three answers and their heading are not on show)
    await ctx.ask({
      targets: cards,
      say: 'How much?',
      sayRole: 'text',                                     // the story has asked it already: written here, not said again
      model: async () => { pulse(); await ctx.say('Look at the calculator.'); },
      reveal: async () => { pulse(); await ctx.say('It is $' + total + '.'); },
      praise: totalLine(keys, total),
      again: true, what: 'total'
    });
  }
};
