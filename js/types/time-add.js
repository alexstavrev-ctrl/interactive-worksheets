/* SHEET TYPE: time-add. "Start time + 30 minutes. Pick the end time."
   A row like a number sentence: the start clock ("Start time"), "+ 30 minutes", "=", an empty end clock ("End
   time?"). A timeline under it carries a "Start" flag. Over the four digital times to pick from stands the line
   the printed sheet has with every problem: "Add 30 minutes. Pick the end time." The wrong times are the named mistakes of the printed
   sheet: 30 minutes before instead of after, one hour after, and more.

   item: { start: '11:30', add: 30, choices: ['12:30', '12:00', '11:00', '1:00'], answer: '12:00',
           timeline: ['11:00', '11:30', '12:00', '12:30', '1:00'] }

   Look step (hover): touch the start time.
   Model (Do it together, after a miss, Help, practice): the start time is said, then one hop of 30 minutes is
   drawn on the timeline from "Start" (the hop carries the words "+ 30 minutes", like the number sentence). The
   time where it lands is marked with an "End" flag; the "Start" flag never moves. The model does not say the end
   time: he still finds the card with that time himself.
   When the right time is picked it lands in the empty end clock. */

import { el, esc } from '../engine/util.js';
import { clock, setClock, clockFace, pulseClock } from '../parts/clock.js';
import { timeline, flag, arc, lightTick, clearMarks, pulse } from '../parts/timeline.js';

const TOUCH = 'Touch the start time.';
const mins = n => n + (+n === 1 ? ' minute' : ' minutes');
const ask = item => 'Add ' + mins(item.add) + '. Pick the end time.';      // the printed sheet's own line for each problem
const told = new WeakSet();   // the sheet runs in which "Touch the start time." was said already (after that it is only shown)

export default {
  id: 'time-add',
  name: 'Add minutes to a start time, pick the end time',

  /* every line this type can say for an item (the voice tool records them) */
  lines(item) {
    return [ask(item), TOUCH, 'Start at ' + item.start + '.', 'Hop ' + mins(item.add) + '.', 'It ends at ' + item.answer + '.',
      item.answer + '. ' + mins(item.add) + ' after ' + item.start + '.'];
  },

  async run(ctx, item) {
    const words = '+ ' + mins(item.add);

    /* the page: start + minutes = end, the timeline, the question, the four times */
    const sum = el('div', 'ta-sum');
    const start = clock(item.start, { label: 'Start time' });
    const plus = el('span', 'ta-plus', '<b>' + esc(words) + '</b>');
    const end = clock(null, { label: 'End time?' });
    sum.append(start, plus, el('span', 'ta-equals', '='), end);
    sum.setAttribute('aria-label', item.start + ' plus ' + mins(item.add) + ' equals what time');

    const tl = timeline(item.timeline);
    const startFlag = flag(tl, item.start, 'Start', 'tl-flag-a');
    lightTick(tl, item.start, true, 'tl-from');

    const box = el('div', 'choices ta-choices');
    const targets = ctx.order(item.choices, false, item.answer).map(t => {
      const b = box.appendChild(el('button', 'choice ta-card'));
      b.appendChild(clock(t, { cls: 'ck-mid' }));
      b.setAttribute('aria-label', t);
      return { el: b, correct: t === item.answer, label: t };
    });
    ctx.stage.append(sum, tl, el('h2', 'ask', esc(ask(item))), box);

    /* one hop of item.add minutes from the start time; an "End" flag where it lands */
    const hop = async slow => {
      clearMarks(tl);
      arc(tl, item.start, item.answer, words);
      if (slow) { ctx.snd.hop(item.timeline.indexOf(item.answer) + 1 || 1, item.timeline.length); await ctx.wait(620); }
      lightTick(tl, item.answer, true);
      return flag(tl, item.answer, 'End', 'tl-flag-b');
    };
    const beat = node => { node.classList.remove('ta-beat'); void node.offsetWidth; node.classList.add('ta-beat'); };

    await ctx.ask({
      targets,
      say: ask(item),
      look: async () => {
        if (!ctx.hover || !ctx.settings.touchFirst || item.guided || ctx.practice) return;
        if (told.has(ctx)) ctx.coach(TOUCH); else { told.add(ctx); await ctx.say(TOUCH); }
        await ctx.touchAll([clockFace(start)], { onTouch: () => { ctx.snd.tick(); pulseClock(start, 'ck-tick'); pulse(startFlag); } });
        ctx.coach('');
      },
      model: async () => {
        pulseClock(start); pulse(startFlag);
        await ctx.say('Start at ' + item.start + '.');
        beat(plus);
        await Promise.all([hop(true), ctx.say('Hop ' + mins(item.add) + '.')]);
      },
      reveal: async () => {
        beat(plus);
        await hop(true);
        await ctx.say('It ends at ' + item.answer + '.');
      },
      onRight: async () => {
        const f = tl.querySelector('.tl-flag-b') || await hop(false);
        f.classList.add('tl-good');
        lightTick(tl, item.answer, true, 'tl-good');
        setClock(end, item.answer); pulseClock(end, 'ck-fill'); ctx.snd.plop();
      },
      praise: item.answer + '. ' + mins(item.add) + ' after ' + item.start + '.'
    });
  }
};
