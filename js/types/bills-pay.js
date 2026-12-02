/* SHEET TYPE: bills-pay. "Count each bill. Pick the bill where you reach the price."
   A thing with its price tag, and a row of bills of one kind. The student counts the bills in order and picks the
   bill where the count reaches the price (on paper: circles it). The bills are the answers; they keep their place
   and order, because the order is the count.

   item: { thing: "Soap", price: 10, picture: "soap", bills: [5,5,5,5,5], answer: 2, reminder: "Count by 5s. Stop at $10." }
         answer = which bill (1 = the first) is the one where the count reaches the price.
         reminder = a printed support line; items without one keep its empty space, so the bills never move.

   Look step (hover): touch the price tag (a soft bell answers). Then the bills open.
   Model (Do it together, after a miss, Help, practice): the bills are counted one by one up to the price, with the
   running count over each bill; the count that matches the price turns green and the price tag pops. The count is
   the way: the voice says it (ctx.sayEach).
   Right answer: the bills up to the picked one are "paid" (running counts, one green bar under them) and the till
   rings. An answer that had to be shown is paid quietly.

   The voice (engine/runner.js, THE VOICE): "Pick the bill where you reach $10." is the problem, read once (the
   first problem of a sheet has the directions read instead: they say the same. Its own line is written there,
   not said, because it names the price). "Touch the price.", "Count with me.", "Stop at $10.", "It is this
   bill." and the praise are written only.
   Picked to hear: the problem's line, the price tag ("$10") and the reminder ("Count by 5s." "Stop at $10."). */

import { el, esc, sentences } from '../engine/util.js';
import { bill, showCount } from '../parts/bill.js';
import { picture } from '../parts/picture.js';

const ahead = new Map();      // pictures fetched ahead of their problem (kept, so the browser keeps them ready)

/* the running count at each bill: [5,5,5] -> [5,10,15] */
function running(bills) { let a = 0; return bills.map(b => (a += b)); }

export default {
  id: 'bills-pay',
  name: 'Pay: pick the bill where the count reaches the price',

  /* every line this type can say for an item (the voice tool records them) */
  lines(item) {
    const p = '$' + item.price;
    return ['Pick the bill where you reach ' + p + '.', 'Touch the price.', p, 'Count with me.',
      ...running(item.bills).slice(0, item.answer).map(String),
      'Stop at ' + p + '.', 'It is this bill.', p + '. You stopped at the price.', ...sentences(item.reminder)];
  },

  async run(ctx, item) {
    const sums = running(item.bills), stopAt = item.answer - 1, price = '$' + item.price;
    if (sums[stopAt] !== item.price) console.warn('bills-pay, item ' + item.id + ': bill ' + item.answer + ' counts to $' + sums[stopAt] + ', the price is ' + price);

    /* the next problem's picture is fetched now, so it is there the moment that problem opens */
    const items = (ctx.sheet && ctx.sheet.items) || [], next = items[items.indexOf(item) + 1];
    if (next && next.picture && !ahead.has(next.picture)) ahead.set(next.picture, picture(next.picture));

    /* the thing to buy, with its price tag */
    const card = el('div', 'bp-card');
    const pic = card.appendChild(el('span', 'bp-pic'));
    pic.appendChild(picture(item.picture));
    card.appendChild(el('span', 'bp-thing', esc(item.thing)));
    const tag = card.appendChild(el('span', 'bp-tag', '<b>' + esc(price) + '</b>'));
    tag.setAttribute('aria-label', 'Price: ' + item.price + ' dollars');

    const ask = el('h2', 'ask', 'Pick the bill where you reach <b>' + esc(price) + '</b>.');
    const remind = el('p', 'bp-remind' + (item.reminder ? '' : ' bp-none'), esc(item.reminder || 'Count the bills.'));
    if (!item.reminder) remind.setAttribute('aria-hidden', 'true');

    const row = el('div', 'bills bp-bills');
    row.style.setProperty('--bp-n', item.bills.length);   // the paid bar (css) runs under --bp-k of --bp-n bills
    const bills = item.bills.map(v => row.appendChild(bill(v)));
    const targets = bills.map((b, k) => {
      b.setAttribute('role', 'button');
      b.setAttribute('aria-label', 'Bill ' + (k + 1) + ': ' + item.bills[k] + ' dollars');
      return { el: b, correct: k === stopAt, label: 'bill ' + (k + 1) + ' ($' + sums[k] + ')' };
    });
    ctx.stage.append(card, ask, remind, row);
    ctx.hear(ask, ['Pick the bill where you reach ' + price + '.']);
    ctx.hear(tag, [price]);
    if (item.reminder) ctx.hear(remind, sentences(item.reminder));

    const pop = () => { tag.classList.remove('bp-match'); void tag.offsetWidth; tag.classList.add('bp-match'); };

    /* count the bills aloud up to the price; the count that matches the price turns green */
    const countToPrice = async () => {
      bills.forEach(b => { showCount(b, null); b.classList.remove('lit', 'bp-stop'); });
      await ctx.sayEach(sums.slice(0, stopAt + 1).map(String), k => {
        bills[k].classList.add('lit'); showCount(bills[k], sums[k]); ctx.snd.found(k + 1);
        if (k === stopAt) { bills[k].classList.add('bp-stop'); pop(); }
      }, 160);
    };
    /* a bill that was picked wrongly fades back after the count (the counted, right ones stay lit) */
    const settle = () => bills.forEach(b => { if (b.classList.contains('soft')) b.classList.remove('lit'); });

    await ctx.ask({
      targets,
      /* (not read right after the directions: "Count each bill. Pick the bill where you reach the price." has just
         said the same. It is written there, because it names the price; the line also stands on the page, and
         can be picked to hear it.) */
      say: 'Pick the bill where you reach ' + price + '.',
      writeAlways: true,
      look: async () => {
        if (!ctx.hover || !ctx.settings.touchFirst) return;
        ctx.coach('Touch the price.');
        await ctx.touchAll([tag], { onTouch: () => ctx.snd.found(1) });
        ctx.coach('');
      },
      model: async () => {
        await ctx.say('Count with me.', { stays: true });   // it stays up over the count: the count starts after a breath, not after a reader's time
        await countToPrice();
        await ctx.say('Stop at ' + price + '.');
        settle();
      },
      reveal: async () => {
        await countToPrice();
        await ctx.say('It is this bill.');
        settle();
      },
      /* paid: the bills up to the picked one show their running counts, one after the other, and the till rings */
      onRight: async (t, out) => {
        pop();
        row.classList.add('bp-on');
        for (let k = 0; k <= stopAt; k++) {
          const b = bills[k];
          b.classList.remove('no', 'soft', 'lit');
          b.classList.add('bp-paid');
          if (k === stopAt) b.classList.add('bp-stop');
          showCount(b, sums[k]);
          row.style.setProperty('--bp-k', k + 1);
          if (k < stopAt) { ctx.snd.tick(); await ctx.wait(110); }
        }
        if (out !== 'shown') ctx.snd.till();              // an answer that had to be shown stays quiet
        await ctx.wait(700);                              // the paid bills stay in view for a moment, also with the voice off
      },
      praise: price + '. You stopped at the price.'
    });
  }
};
