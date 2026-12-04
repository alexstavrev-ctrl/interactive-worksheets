/* SHEET TYPE: bills-total. "Count the bills. Pick the total."
   A row of bills of one kind, three totals to pick from. Wrong totals are named mistakes (the number of bills,
   one bill too few or too many, the wrong skip count): they come from the sheet's data.

   item: { bills: [5,5,5], choices: [3,15,10], answer: 15 }

   Look step (hover): touch each bill, the way the student touches and counts real bills. A bill rings a little
   higher each time. With "Count aloud" on (the aide's switch) the running count is shown on each bill and said as
   it is touched: the last count is the total, so an answer after it counts as "with help", never as a star.
   Model (Do it together, after a miss, Help, practice): the bills are counted one by one, with the running count
   shown over each bill. The count is the way: the voice says it (ctx.sayEach).

   A PART THAT TYPES ("answer": "type" on a part of the sheet; Alex's card of 12/04/2026 "Type on the first part
   only": the skill is typing the total). He types the total on a number pad and picks OK, in
   place of the three cards. The answer is a RESPONSE IN STEPS (engine/runner.js, ask): a key is a step (no try,
   no score, nothing is said), OK is the one answer, right when the field holds the total. At most three digits;
   C empties the field; OK is faded while the field is empty. A pointer that rests on the key it has just typed
   types nothing more: it has to leave the key first (a click types again at once). A wrong total empties the
   field and the bills are counted (the model); a second miss counts again and puts the total in the field, and
   he picks OK. The keys say nothing, and nothing names a key: the field shows what he typed.

   The voice (engine/runner.js, THE VOICE): "How much?" is the problem, read once. "Count with me.", "It is $15."
   and the praise are written only. "How much?" on the page can be picked to hear it. */

import { el } from '../engine/util.js';
import { bill, showCount } from '../parts/bill.js';

export default {
  id: 'bills-total',
  name: 'Count bills, pick the total',

  /* every line this type can say for an item (the voice tool records them) */
  lines(item) {
    const v = item.bills[0];
    return ['How much?', 'Count with me.', 'Touch each bill and count.', '$' + item.answer + '. You counted by ' + v + 's.', 'It is $' + item.answer + '.',
      ...item.bills.map((b, k) => String(v * (k + 1))),
      /* "Do it together" on a part that types: the key to press next is written at the bottom with the pointer */
      ...[...new Set(String(item.answer).split(''))].map(d => 'Press ' + d + '.'), 'Press OK.'];
  },

  async run(ctx, item) {
    const v = item.bills[0], total = item.answer;
    const parts = (ctx.sheet && ctx.sheet.parts) || [];
    const typing = !!(parts[item.part] && parts[item.part].answer === 'type');
    const row = el('div', 'bills');
    const bills = item.bills.map(b => row.appendChild(bill(b)));
    const ask = el('h2', 'ask', 'How much?');
    let targets, box, fill = () => {}, clear = () => {};
    if (typing) ({ box, targets, fill, clear } = typePad(ctx, total));
    else {
      box = el('div', 'choices');
      targets = ctx.order(item.choices, false, total).map(c => {
        const b = box.appendChild(el('button', 'choice money', '$' + c));
        return { el: b, correct: c === total, label: '$' + c };
      });
    }
    ctx.stage.append(row, ask, box);
    ctx.hear(ask, ['How much?']);

    let counted = false;        // "Count aloud" has shown him the running count (the total) before his pick
    const countAloud = async () => {
      bills.forEach(b => { showCount(b, null); b.classList.remove('touched', 'lit'); });
      await ctx.sayEach(bills.map((b, k) => String(v * (k + 1))), k => {
        bills[k].classList.add('lit'); showCount(bills[k], v * (k + 1)); ctx.snd.found(k + 1); ctx.point(bills[k]);
      }, 160);
    };

    await ctx.ask({
      targets,
      say: 'How much?',
      look: async () => {
        /* the look step is for hover with "Touch first" on (the engine skips it otherwise): no line about touching then */
        if (!ctx.hover || !ctx.settings.touchFirst || item.guided || ctx.practice) return;
        ctx.coach('Touch each bill and count.');
        await ctx.touchAll(bills, {
          onTouch: (b, k, n) => {
            ctx.snd.found(n);
            if (ctx.settings.countAloud) { counted = true; showCount(b, v * n); ctx.say(String(v * n), { caption: false, role: 'asked' }).catch(() => {}); }
          }
        });
        ctx.coach('');
      },
      helped: () => counted,
      model: async () => { clear(); await ctx.say('Count with me.', { stays: true }); await countAloud(); },   // the line stays up over the count
      reveal: async () => { clear(); await countAloud(); fill(); await ctx.say('It is $' + total + '.'); },
      praise: '$' + total + '. You counted by ' + v + 's.'
    });
  }
};

/* THE NUMBER PAD of a part that types: the field and the keys, row by row as the drawing Alex saw (12/04/2026).
   Returns the box for the page, the targets for ctx.ask, and fill/clear for the way shown. */
const KEYS = ['7', '8', '9', 'C', '4', '5', '6', '0', '1', '2', '3', 'OK'];
const MAXLEN = 3;
function typePad(ctx, total) {
  const want = String(total);
  let typed = '', last = '';                               // what the field holds; the key typed last (a resting pointer must leave it)
  const box = el('div', 'bt-typing');
  const field = box.appendChild(el('div', 'bt-field'));
  field.appendChild(el('span', 'bt-label', 'Type the total'));
  const shown = field.appendChild(el('div', 'bt-box'));
  shown.appendChild(el('span', 'bt-dollar', '$'));
  const num = shown.appendChild(el('span', 'bt-num'));
  shown.setAttribute('aria-live', 'polite');
  const pad = box.appendChild(el('div', 'bt-pad'));
  const show = () => { num.textContent = typed; };
  const keys = KEYS.map(k => {
    const b = pad.appendChild(el('button', 'bt-key cs-key ' + (k === 'OK' ? 'cs-eq' : k === 'C' ? 'cs-clr' : 'cs-digit'), k));
    b.dataset.key = k;
    b.setAttribute('aria-label', k === 'C' ? 'clear' : k);
    return b;
  });
  const targets = keys.map((b, i) => {
    const k = KEYS[i];
    if (k === 'OK') return {
      el: b, again: true,
      get correct() { return typed === want; },
      get label() { return 'Typed $' + (typed || '0'); },
      hint: 'Press OK.',
      state: () => (typed ? 'open' : 'locked'),
      mark: () => (typed === want ? 'ok' : 'x')
    };
    if (k === 'C') return {
      el: b,
      step: () => { if (!typed) return; typed = ''; last = 'C'; show(); ctx.snd.tick(); },
      state: () => (typed ? 'open' : 'wait'),
      get once() { return last === 'C'; },
      mark: () => (typed && !want.startsWith(typed) ? 'ok' : '')
    };
    return {
      el: b,
      step: () => { if (typed.length >= MAXLEN) return; typed += k; last = k; show(); ctx.snd.key(); },
      hint: 'Press ' + k + '.',
      state: () => (typed.length < MAXLEN ? 'open' : 'wait'),
      get once() { return last === k; },
      mark: () => (want.startsWith(typed) && want[typed.length] === k ? 'ok' : '')
    };
  });
  return {
    box, targets,
    fill: () => { typed = want; last = ''; show(); },
    clear: () => { typed = ''; last = ''; show(); }
  };
}
