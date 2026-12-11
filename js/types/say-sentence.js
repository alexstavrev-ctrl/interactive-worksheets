/* SHEET TYPE: say-sentence. "What Do You Say at Mata Mart?" A Mata Mart moment, and he picks what he says.
   One customer's visit in the order it happens: the customer walks in (greet), asks for a thing (answer), asks a
   price (answer), orders (fill in the order slip), pays and thanks him (reply and goodbye).

   item (a card problem):  { moment: 'arrive'|'leave'|'have'|'price', practises, scene, says, picture?, thing?, price?,
                             choices: [{text, for, thing?, price?}] x3, answer: '<the right card's text>' }
   item (the form problem): { moment: 'order', practises: 'form', scene, says, picture?, thing, count,
                             slip: { title, fields: [ {id:'item', label, fact:'thing', what, choices, answer},
                                                      {id:'count', label, fact:'count', what, choices, answer} ] } }

   The page: LEFT, one white card with the moment: the scene line, the chip "Customer" over the customer's speech
   bubble (there is no picture of the customer), and the thing the customer talks about (a price tag on it on the
   price problem). RIGHT, his turn: the question, his own empty speech bubble with the chip "You" (on the form
   problem the order slip with its two blanks), and three cards in a column.
   He picks a card. The right one writes itself into his bubble (into the open blank of the slip).

   The form problem asks twice, ONE score (the engine's `more`, as find-sentence's finish step): the "Item:" field
   first, then the "How many:" field. Between them the three item cards are taken away and the three number cards
   come in the same three places; "Now write how many." is written at the bottom, never said by itself.

   THE VOICE (engine/runner.js, THE VOICE): the scene line and the customer's words are the problem: read once, and
   they can be picked to hear them, with the question. The cards (and the slip's choices) are answers: never read,
   never handed to ctx.hear, never in lines(). His bubble, the slip, the price tag and the chips are never heard.
   The model's line, the praise and everything after an answer are written only.

   Which card fits, and the name of a wrong one, come from js/types/say-sentence-facts.js, which the content check
   uses too. The type never scores, praises aloud or says right or wrong. */

import { el, esc } from '../engine/util.js';
import { picture } from '../parts/picture.js';
import { fits, mistake, fieldFits, fieldMistake } from './say-sentence-facts.js';

const ASK = { say: 'What do you say?', write: 'What do you write?' };
const CUE = {
  arrive: () => 'The customer just came in. Say hello.',
  leave: () => 'The customer is leaving. Say goodbye.',
  have: it => 'Look for the ' + it.thing + '. Tell the customer.',
  price: () => 'Look at the price tag. Say the price.',
  order: { item: 'Read the order. What does the customer want?', count: 'Read the order. How many?' }
};
const PRAISE = {
  arrive: 'You said hello to the customer.', leave: 'You said goodbye to the customer.',
  have: 'You told the customer you have it.', price: 'You told the customer the price.',
  order: { item: 'You wrote the item.', count: 'You filled in the order slip.' }
};
const NEXT = 'Now write how many.';
const TYPE_MS = 1000;      // about how long his words take to write themselves in (the reading sheet's answer box)
const SEE_MS = 1100;       // then they stay this long before the page goes on
const PULSE_GAP = 700;     // the customer's bubble pulses, then the place of the fact

const cueOf = item => (CUE[item.moment] || CUE.arrive)(item);

/* The aide skipped the problem at its first response: the response that is left is skipped too, so that the
   record holds both and the last one closes the problem (find-sentence's own helper, as it is). */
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
  id: 'say-sentence',
  name: 'A Mata Mart moment: pick what you say (or fill in the order slip)',

  /* every line this type can say or hand to ctx.hear for a problem. No choice is ever here. */
  lines(item) {
    if (item.slip) return [item.scene, item.says, ASK.write, CUE.order.item, CUE.order.count, NEXT, PRAISE.order.item, PRAISE.order.count];
    return [item.scene, item.says, ASK.say, cueOf(item), PRAISE[item.moment]];
  },

  async run(ctx, item) {
    const form = !!(item.slip && Array.isArray(item.slip.fields));
    const ask = form ? ASK.write : ASK.say;

    /* ---------- the page ---------- */
    const page = el('div', 'ss-page' + (form ? ' ss-form' : ''));
    const left = page.appendChild(el('div', 'ss-left'));
    const scene = left.appendChild(el('p', 'ss-scene', esc(item.scene)));
    const row = left.appendChild(el('div', 'ss-row'));
    row.appendChild(el('span', 'ss-chip', 'Customer'));
    const says = row.appendChild(el('p', 'ss-says', esc(item.says)));
    let thing = null, tag = null;
    if (item.picture) {
      thing = left.appendChild(el('div', 'ss-thing'));
      thing.appendChild(picture(item.picture));
      if (item.moment === 'price') tag = thing.appendChild(el('span', 'ss-tag', esc('$' + item.price)));
    }

    const right = page.appendChild(el('div', 'ss-right'));
    const askNode = right.appendChild(el('h2', 'ask ss-ask', esc(ask)));
    let mine = null, mineText = null;
    const blanks = {};
    if (form) {
      const slip = right.appendChild(el('div', 'ss-slip'));
      slip.setAttribute('aria-hidden', 'true');
      slip.appendChild(el('div', 'ss-sliphead', esc(item.slip.title || '')));
      const list = slip.appendChild(el('div', 'ss-fields'));
      item.slip.fields.forEach((f, k) => {
        const r = list.appendChild(el('div', 'ss-field'));
        r.appendChild(el('span', 'ss-flabel', esc(f.label)));
        const b = r.appendChild(el('span', 'ss-blank' + (k === 0 ? ' ss-now' : ''), '<span class="ss-btext"></span>'));
        b.dataset.field = f.id;
        blanks[f.id] = b;
      });
    } else {
      const wrap = right.appendChild(el('div', 'ss-minewrap'));
      mine = wrap.appendChild(el('div', 'ss-mine', '<span class="ss-minetext"></span><i class="ss-caret"></i>'));
      mine.setAttribute('aria-label', 'What you say, empty');
      mineText = mine.firstChild;
      wrap.appendChild(el('span', 'ss-chip ss-you', 'You'));
    }
    const cards = right.appendChild(el('div', 'ss-cards'));

    ctx.hear(scene, [item.scene]);
    ctx.hear(says, [item.says]);
    ctx.hear(askNode, [ask]);
    ctx.stage.append(page);

    /* ---------- the effects ---------- */
    const pulse = node => {
      if (!node) return;
      node.classList.remove('ss-pulse'); void node.offsetWidth; node.classList.add('ss-pulse');
      node.addEventListener('animationend', () => node.classList.remove('ss-pulse'), { once: true });
    };
    /* his words write themselves in, letter by letter with the typing tick, then stay a moment */
    const typeInto = async (box, out, text, done) => {
      box.classList.add('ss-typing');
      const per = Math.max(12, Math.min(140, TYPE_MS / Math.max(1, text.length)));
      for (let k = 1; k <= text.length; k++) {
        out.textContent = text.slice(0, k);
        if (text[k - 1] !== ' ') ctx.snd.type();
        await ctx.wait(per);
      }
      out.textContent = text;
      box.classList.remove('ss-typing'); box.classList.add(done);
      await ctx.wait(SEE_MS);
    };
    /* three cards in the list (taken away and drawn new between the two fields of the slip, in the same places) */
    const deal = (choices, answer, right, name) => {
      cards.replaceChildren();
      return ctx.order(choices, false, c => c.text === answer).map(c => {
        const b = cards.appendChild(el('button', 'choice ss-card', '<i class="ss-ring"></i><span class="ss-text">' + esc(c.text) + '</span>'));
        b.setAttribute('aria-label', c.text);
        const ok = right(c);
        return { el: b, correct: ok, label: c.text + (ok ? '' : ' (' + name(c) + ')') };
      });
    };

    /* ---------- a card problem: one response ---------- */
    if (!form) {
      const fact = item.moment === 'price' ? tag : item.moment === 'have' ? thing : null;
      await ctx.ask({
        targets: deal(item.choices, item.answer, c => fits(item, c), c => mistake(item, c)),
        before: item.scene,
        say: item.says, sayAlways: true, onPage: true,
        model: async () => { pulse(says); if (fact) { await ctx.wait(PULSE_GAP); pulse(fact); } await ctx.say(cueOf(item)); },
        reveal: async () => { pulse(fact); await ctx.say(ctx.phrases.reveal); },
        praise: PRAISE[item.moment],
        onRight: async () => {
          mine.setAttribute('aria-label', 'What you say: ' + item.answer);
          await typeInto(mine, mineText, item.answer, 'ss-filled');
        }
      });
      return;
    }

    /* ---------- the form problem: two responses, ONE score ---------- */
    const [f1, f2] = item.slip.fields;
    const specOf = f => ({
      model: async () => { pulse(says); await ctx.wait(PULSE_GAP); pulse(blanks[f.id]); await ctx.say(CUE.order[f.id]); },
      reveal: async () => { pulse(blanks[f.id]); await ctx.say(ctx.phrases.reveal); },
      praise: PRAISE.order[f.id],
      onRight: async () => {
        const b = blanks[f.id];
        b.classList.remove('ss-now');
        await typeInto(b, b.firstChild, f.answer, 'ss-filled');
      }
    });
    const targetsOf = f => deal(f.choices, f.answer, c => fieldFits(item, f, c), c => fieldMistake(item, f, c));

    const res = await ctx.ask({ ...specOf(f1), targets: targetsOf(f1),
      before: item.scene, say: item.says, sayAlways: true, onPage: true,
      more: true, what: f1.what });
    if (res.out === 'skip') { if (!item.guided && !ctx.practice) await skipRest(ctx, [f2.what]); return; }
    const t2 = targetsOf(f2);
    blanks[f2.id].classList.add('ss-now');
    ctx.coach(NEXT);
    await ctx.ask({ ...specOf(f2), targets: t2, again: true, what: f2.what });
  }
};
