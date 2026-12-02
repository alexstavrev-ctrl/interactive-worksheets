/* SHEET TYPE: bills-total. "Count the bills. Pick the total."
   A row of bills of one kind, three totals to pick from. Wrong totals are named mistakes (the number of bills,
   one bill too few or too many, the wrong skip count): they come from the sheet's data.

   item: { bills: [5,5,5], choices: [3,15,10], answer: 15 }

   Look step (hover): touch each bill, the way the student touches and counts real bills. A bill rings a little
   higher each time. With "Count aloud" on (the aide's switch) the running count is shown on each bill and said as
   it is touched: the last count is the total, so an answer after it counts as "with help", never as a star.
   Model (Do it together, after a miss, Help, practice): the bills are counted one by one, with the running count
   shown over each bill. The count is the way: the voice says it (ctx.sayEach).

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
      ...item.bills.map((b, k) => String(v * (k + 1)))];
  },

  async run(ctx, item) {
    const v = item.bills[0], total = item.answer;
    const row = el('div', 'bills');
    const bills = item.bills.map(b => row.appendChild(bill(b)));
    const ask = el('h2', 'ask', 'How much?');
    const box = el('div', 'choices');
    const targets = ctx.order(item.choices, false, total).map(c => {
      const b = box.appendChild(el('button', 'choice money', '$' + c));
      return { el: b, correct: c === total, label: '$' + c };
    });
    ctx.stage.append(row, ask, box);
    ctx.hear(ask, ['How much?']);

    let counted = false;        // "Count aloud" has shown him the running count (the total) before his pick
    const countAloud = async () => {
      bills.forEach(b => { showCount(b, null); b.classList.remove('touched', 'lit'); });
      await ctx.sayEach(bills.map((b, k) => String(v * (k + 1))), k => {
        bills[k].classList.add('lit'); showCount(bills[k], v * (k + 1)); ctx.snd.found(k + 1);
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
      model: async () => { await ctx.say('Count with me.', { stays: true }); await countAloud(); },   // the line stays up over the count
      reveal: async () => { await countAloud(); await ctx.say('It is $' + total + '.'); },
      praise: '$' + total + '. You counted by ' + v + 's.'
    });
  }
};
