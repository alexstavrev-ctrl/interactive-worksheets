/* SHEET TYPE: schedule-next. "Look at the time now. Pick the first activity that comes later."
   A digital clock shows the time now ("Time now", as printed). Four activity cards each show a picture, a name and a time. A timeline
   under them carries a "Now" flag. The student picks the activity that comes next.
   The wrong cards are the named mistakes of the printed sheet: an activity that is already over, and
   activities that come later than the next one.

   item: { now: '8:30', choices: [{ name: 'English', time: '9:00', picture: 'book' }, ... 4], answer: 'English',
           timeline: ['8:00', '8:30', ... 7 half hours] }

   Look step (hover): touch the clock, the way the printed sheet says "look at the time now" first.
   Model (Do it together, after a miss, Help, practice): the time now is said, then a hop is drawn on the timeline
   from "Now" to the next time that has an activity, one hop for each time on the line. Activities that are over
   go grey while it hops, and a ring beats around the card of the landing time. The model says the time that comes
   next, not the activity: he still reads that time on the card himself. The "Now" flag never moves (it always
   shows the real time now); a "Next" flag lands where the hops end and stays on the timeline.

   The voice (engine/runner.js, THE VOICE): "What comes next?" is the problem, read once. Everything else is
   written only: "Touch the clock.", the model's two lines ("The time now is 8:30." "9:00 comes next."), the
   answer after a second miss and the praise. This sheet has no count for the voice to say; the way is shown on
   the timeline, with a soft tone for each hop. "What comes next?" on the page and the line at the bottom can be
   picked to hear them. The clocks cannot: reading the times is what this sheet scores. */

import { el, esc } from '../engine/util.js';
import { minutes } from '../engine/words.js';
import { picture } from '../parts/picture.js';
import { clock, clockFace, pulseClock } from '../parts/clock.js';
import { timeline, flag, arc, lightTick, clearMarks, stepsBetween, pulse } from '../parts/timeline.js';

const ASK = 'What comes next?';
const TOUCH = 'Touch the clock.';
const answerOf = item => item.choices.find(c => c.name === item.answer) || item.choices[0];

export default {
  id: 'schedule-next',
  name: 'Schedule: pick what comes next',

  /* every line this type can say for an item (the voice tool records them) */
  lines(item) {
    const a = answerOf(item);
    return [ASK, TOUCH, 'The time now is ' + item.now + '.', a.time + ' comes next.', a.name + ' is next.',
      a.name + ' at ' + a.time + '. That comes next.'];
  },

  async run(ctx, item) {
    const ans = answerOf(item);

    /* the page: the clock and the question, the four cards, the timeline */
    const head = el('div', 'sn-head');
    const now = clock(item.now, { label: 'Time now', cls: 'ck-side' });
    const ask = el('h2', 'ask', ASK);
    head.append(now, ask);
    ctx.hear(ask, [ASK]);

    const row = el('div', 'sn-cards');
    const targets = ctx.order(item.choices, false, c => c.name === item.answer).map(c => {
      const b = row.appendChild(el('button', 'choice sn-card'));
      b.appendChild(el('span', 'sn-picbox')).appendChild(picture(c.picture, 'sn-pic'));
      b.appendChild(el('span', 'sn-name' + (c.name.length > 11 ? ' sn-long' : ''), esc(c.name)));   // a long name is set smaller and may take two lines
      b.appendChild(clock(c.time, { cls: 'ck-small' }));
      b.appendChild(el('i', 'sn-ring'));                    // the ring that beats when the model lands on this card
      b.setAttribute('aria-label', c.name + ' at ' + c.time);
      return { el: b, correct: c.name === item.answer, label: c.name + ' ' + c.time, c };
    });

    const tl = timeline(item.timeline);
    const nowFlag = flag(tl, item.now, 'Now', 'tl-flag-a');
    lightTick(tl, item.now, true, 'tl-from');
    ctx.stage.append(head, row, tl);

    /* the way from "Now" to the next activity, one hop for each time on the line */
    const trail = async slow => {
      clearMarks(tl);
      let from = item.now;
      for (const stop of stepsBetween(tl, item.now, ans.time)) {
        arc(tl, from, stop);
        if (slow) { ctx.snd.hop(item.timeline.indexOf(stop) + 1 || 1, item.timeline.length); await ctx.wait(560); }
        from = stop;
      }
      lightTick(tl, ans.time, true);
      return flag(tl, ans.time, 'Next', 'tl-flag-b');
    };
    const calm = () => targets.forEach(t => t.el.classList.remove('sn-past', 'sn-up'));
    const show = async () => {
      calm();
      targets.forEach(t => { if (minutes(t.c.time) <= minutes(item.now)) t.el.classList.add('sn-past'); });
      await trail(true);
      targets.forEach(t => { if (t.c.time === ans.time) t.el.classList.add('sn-up'); });
    };

    await ctx.ask({
      targets,
      say: ASK,
      look: async () => {
        if (!ctx.hover || !ctx.settings.touchFirst || item.guided || ctx.practice) return;
        ctx.coach(TOUCH);
        await ctx.touchAll([clockFace(now)], { onTouch: () => { ctx.snd.tick(); pulseClock(now, 'ck-tick'); pulse(nowFlag); } });
        ctx.coach('');
      },
      model: async () => {
        pulseClock(now); pulse(nowFlag);
        await ctx.say('The time now is ' + item.now + '.');
        await show();
        await ctx.say(ans.time + ' comes next.');
        calm();
      },
      reveal: async () => {
        await show();
        await ctx.say(ans.name + ' is next.');
        calm();
      },
      onRight: async () => {
        calm();
        const f = tl.querySelector('.tl-flag-b') || await trail(false);
        f.classList.add('tl-good');
        lightTick(tl, ans.time, true, 'tl-good');
      },
      praise: ans.name + ' at ' + ans.time + '. That comes next.'
    });
  }
};
