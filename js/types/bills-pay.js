/* SHEET TYPE: bills-pay. "Touch each bill until you reach the price. Then pick Pay."
   A thing with its price tag, a row of bills of one kind, and one card "Pay" under them. The student touches the
   bills one by one from the left, counting in his head, stops at the price and picks Pay (what the sheet
   practises: touching each bill in turn while skip counting). On paper he circles the bill where the count
   reaches the price. The bills keep their place and order, because the order is the count.

   item: { thing: "Soap", price: 10, picture: "soap", bills: [5,5,5,5,5], answer: 2, reminder: "Count by 5s. Stop at $10." }
         answer = how many bills, from the left, count exactly to the price.
         reminder = a printed support line; items without one keep its empty space, so the bills never move.

   Look step (hover): touch the price tag (a soft bell answers). Then the answers open.

   THE ANSWER IS A RESPONSE IN STEPS (engine/runner.js, ask):
   - A bill is a STEP. Only the next bill from the left can be touched, with the same full hold as an answer (a
     touch changes his answer, so it has an answer's protection). A touched bill lifts and gets its tick, and rings
     a little higher than the one before (the ring rises with the number of bills, never with the price).
   - NOTHING COUNTS FOR HIM and nothing tells him when to stop: no count is shown or said while he touches, no bill
     pulses to say "touch me next", and Pay looks the same at every number of bills. The aide's "Count aloud"
     does nothing on this sheet: a count at each touch would do the skip counting for him.
   - The bill he touched last can be put back by holding it again, once the pointer has left it (a pointer that
     only rests on a bill never changes it twice: not the bill that was just touched, and not the bill that was
     just put back). Only the last one, so the touched bills are always the first ones from the left.
   - Pay is the one answer: faded and not pickable while no bill is touched, right when the touched bills count
     exactly to the price. It stays after a wrong pick (there is only one Pay card).

   Model (Do it together, after a miss, Help, practice): every bill goes back, then the bills are counted one by
   one up to the price, with the running count over each bill; the count that matches the price turns green and
   the price tag pops. The count is the way: the voice says it (ctx.sayEach). The counted bills stay lifted with
   their counts while he touches again (the same help a counted row gives after a miss on every bills sheet).
   Second miss: the app counts again and touches the bills up to the price itself; Pay is framed, and he picks it.
   Right answer: the bills up to the price are "paid" (running counts, one green bar under them) and the till
   rings. An answer that had to be shown is paid quietly.

   The voice (engine/runner.js, THE VOICE): "Touch each bill until you reach $10." is the problem, read once (the
   first problem of a sheet has the directions read instead: they say the same. Its own line is written there,
   not said, because it names the price). "Touch the price.", "Count with me.", "Stop at $10.", "Pick Pay to go
   on." and the praise are written only.
   Picked to hear: the problem's line, the price tag ("$10") and the reminder ("Count by 5s." "Stop at $10."). */

import { el, esc, sentences } from '../engine/util.js';
import { bill, showCount } from '../parts/bill.js';
import { picture } from '../parts/picture.js';

const ahead = new Map();      // pictures fetched ahead of their problem (kept, so the browser keeps them ready)

/* the running count at each bill: [5,5,5] -> [5,10,15] */
function running(bills) { let a = 0; return bills.map(b => (a += b)); }

export default {
  id: 'bills-pay',
  name: 'Pay: touch each bill up to the price, then pick Pay',

  /* every line this type can say for an item (the voice tool records them) */
  lines(item) {
    const p = '$' + item.price;
    return ['Touch each bill until you reach ' + p + '.', 'Touch the price.', p, 'Count with me.',
      ...running(item.bills).slice(0, item.answer).map(String),
      'Stop at ' + p + '.', 'Pick Pay to go on.', p + '. You stopped at the price.', ...sentences(item.reminder)];
  },

  async run(ctx, item) {
    const sums = running(item.bills), stopAt = item.answer - 1, price = '$' + item.price;
    if (sums[stopAt] !== item.price) console.warn('bills-pay, item ' + item.id + ': ' + item.answer + ' bills count to $' + sums[stopAt] + ', the price is ' + price);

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

    const line = 'Touch each bill until you reach ' + price + '.';
    const ask = el('h2', 'ask', 'Touch each bill until you reach <b>' + esc(price) + '</b>.');
    const remind = el('p', 'bp-remind' + (item.reminder ? '' : ' bp-none'), esc(item.reminder || 'Count the bills.'));
    if (!item.reminder) remind.setAttribute('aria-hidden', 'true');

    const row = el('div', 'bills bp-bills');
    row.style.setProperty('--bp-n', item.bills.length);   // the paid bar (css) runs under --bp-k of --bp-n bills
    const bills = item.bills.map(v => row.appendChild(bill(v)));
    bills.forEach((b, k) => {
      b.setAttribute('role', 'button');
      b.setAttribute('aria-label', 'Bill ' + (k + 1) + ': ' + item.bills[k] + ' dollars');
    });
    const payRow = el('div', 'choices bp-payrow');
    const pay = payRow.appendChild(el('button', 'choice bp-pay', 'Pay'));
    ctx.stage.append(card, ask, remind, row, payRow);
    ctx.hear(ask, [line]);
    ctx.hear(tag, [price]);
    if (item.reminder) ctx.hear(remind, sentences(item.reminder));

    const pop = () => { tag.classList.remove('bp-match'); void tag.offsetWidth; tag.classList.add('bp-match'); };

    /* WHAT HE HAS TOUCHED. n: the first n bills from the left are touched. back: the bill that was just put back
       (-1: none). shown: the first so many bills carry the count the app has shown (they stay lifted). */
    let n = 0, back = -1, shown = 0;
    const touch = k => {                                    // the next bill from the left is touched
      n = k + 1; back = -1;
      bills[k].classList.add('touched', 'lit');
      ctx.snd.found(n);
    };
    const putBack = k => {                                  // the bill he touched last is put back
      n = k; back = k;
      bills[k].classList.remove('touched');
      if (k >= shown) bills[k].classList.remove('lit');     // a bill the count has lit keeps its count and its lift
      ctx.snd.tick();
    };
    const allBack = () => { n = 0; back = -1; bills.forEach(b => b.classList.remove('touched')); };

    /* the bills are steps: the next one from the left can be touched, the last touched one can be put back, the
       others wait. The marks are for the test robot only: touching on is right until the price is reached, and
       putting a bill back is right when there is one too many. */
    const billTargets = bills.map((b, k) => ({
      el: b,
      step: () => { if (k === n) touch(k); else if (k === n - 1) putBack(k); },
      state: () => (k === n || k === n - 1 ? 'open' : 'wait'),
      get once() { return k === n - 1 || k === back; },
      mark: () => (k === n ? (n < item.answer ? 'ok' : 'x') : k === n - 1 && n > item.answer ? 'ok' : '')
    }));
    /* Pay is the answer. What is right, and what the record says he paid with, is read at the moment he picks it. */
    const payTarget = {
      el: pay, again: true,
      get correct() { return n === item.answer; },
      get label() { return 'Pay with ' + n + (n === 1 ? ' bill' : ' bills') + ' ($' + (n ? sums[n - 1] : 0) + ')'; },
      state: () => (n > 0 ? 'open' : 'locked'),
      mark: () => (n === item.answer ? 'ok' : 'x')
    };

    /* every bill goes back, then the bills are counted aloud up to the price; the count that matches the price
       turns green. tick: the app touches each bill itself as it counts it (the answer is shown) */
    const countToPrice = async tick => {
      allBack();
      bills.forEach(b => { showCount(b, null); b.classList.remove('lit', 'bp-stop'); });
      shown = 0;
      await ctx.sayEach(sums.slice(0, stopAt + 1).map(String), k => {
        bills[k].classList.add('lit'); showCount(bills[k], sums[k]); ctx.snd.found(k + 1); ctx.point(bills[k]);
        shown = k + 1;
        if (tick) { bills[k].classList.add('touched'); n = k + 1; }
        if (k === stopAt) { bills[k].classList.add('bp-stop'); pop(); }
      }, 160);
    };

    await ctx.ask({
      targets: [...billTargets, payTarget],
      /* (not read right after the directions: "Touch each bill until you reach the price. Then pick Pay." has
         just said the same. It is written there, because it names the price; the line also stands on the page,
         and can be picked to hear it.) */
      say: line,
      writeAlways: true,
      look: async () => {
        if (!ctx.hover || !ctx.settings.touchFirst) return;
        ctx.coach('Touch the price.');
        await ctx.touchAll([tag], { onTouch: () => ctx.snd.found(1) });
        ctx.coach('');
      },
      model: async () => {
        pay.classList.add('bp-still');                      // Pay keeps its place when its wrong mark goes (css)
        allBack();
        await ctx.say('Count with me.', { stays: true });   // it stays up over the count: the count starts after a breath, not after a reader's time
        await countToPrice(false);
        await ctx.say('Stop at ' + price + '.');
      },
      /* a second miss: the app counts again and touches the bills up to the price itself. Pay is then the right
         answer, and the only thing left to pick */
      reveal: async () => {
        pay.classList.add('bp-still');
        await countToPrice(true);
        n = item.answer; back = -1;                         // also when the count was cut short: Pay is right now
        for (let k = 0; k <= stopAt; k++) bills[k].classList.add('touched', 'lit');
        await ctx.say('Stop at ' + price + '.');
      },
      pickIt: 'Pick Pay to go on.',
      /* paid: the bills up to the price show their running counts, one after the other, and the till rings */
      onRight: async (t, out) => {
        pop();
        row.classList.add('bp-on');
        for (let k = 0; k <= stopAt; k++) {
          const b = bills[k];
          b.classList.remove('touched', 'lit');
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
