/* SHEET TYPE: schedule-now. "Look at the time now. Pick the activity that is going on now."
   The screen of What's Next? (schedule-next.js) with another question: a digital clock shows the time now ("Time now"),
   four activity cards each show a picture, a name and a start time, and a timeline under them carries a "Now" flag.
   The student picks the activity that is going on now: the one that started last before the time now.

   The time now always falls BETWEEN two start times (tools/check_content.mjs checks it): a clock that shows a card's
   own time would ask only for a match of two times, not for a read of the schedule (the teacher chose the "between"
   form on 2026-12-03). The wrong cards are the named mistakes: the activity that comes NEXT (the habit of What's
   Next?), activities that are over, and activities that come later.

   item: { now: '9:00', choices: [{ name: 'English', time: '8:00', picture: 'book' }, ... 4], answer: 'English',
           timeline: ['7:30', '8:00', ... 7 half hours] }

   Look step (hover): touch the clock, as on What's Next?.
   Model (Do it together, after a miss, Help, practice): the time now is written ("The time now is 9:00."); then a
   "Started" flag goes up at the start of the activity going on, and hops are drawn from it to "Now", one for each
   time on the line. The model writes the start time ("It started at 8:00."), not the activity: he still finds and
   reads the card himself. The way does not single out the right card (the drawing the teacher approved on
   2026-12-03 shows the flag and the hops only): while it is shown the cards wait, dimmed and not pickable, and a
   card already missed keeps its X. The "Now" flag never moves.

   Its look is What's Next?'s: it uses the classes of css/types/schedule-next.css and has no style file of its own
   (its page has the engine's own spacing, as in the approved drawing).

   The voice (engine/runner.js, THE VOICE): "What is going on now?" is the problem, read once (at the first problem
   the directions are read in its place: they ask the same). Everything else is
   written only: "Touch the clock.", the model's two lines ("The time now is 9:00." "It started at 8:00."), the answer
   after a second miss and the praise. This sheet has no count for the voice to say. "What is going on now?" on the
   page and the line that stays at the bottom while he picks ("It started at 8:00.", the answer after a second miss)
   can be picked to hear them; a line that passes while the way is shown, and the praise, go by with it, as on every
   sheet. The cards and the clocks cannot be picked to hear them: every card is an answer, and reading the times is
   what this sheet scores. */

import { el, esc } from '../engine/util.js';
import { picture } from '../parts/picture.js';
import { clock, clockFace, pulseClock } from '../parts/clock.js';
import { timeline, flag, arc, lightTick, clearMarks, stepsBetween, pulse } from '../parts/timeline.js';

const ASK = 'What is going on now?';
const TOUCH = 'Touch the clock.';
const answerOf = item => item.choices.find(c => c.name === item.answer) || item.choices[0];

export default {
  id: 'schedule-now',
  name: 'Schedule: pick what is going on now',

  /* every line this type can say for an item (the voice tool records them) */
  lines(item) {
    const a = answerOf(item);
    return [ASK, TOUCH, 'The time now is ' + item.now + '.', 'It started at ' + a.time + '.', a.name + ' is going on now.',
      a.name + ' started at ' + a.time + '. It is going on now.'];
  },

  async run(ctx, item) {
    const ans = answerOf(item);

    /* the page: the clock and the question, the four cards, the timeline (as on What's Next?) */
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
      b.appendChild(el('i', 'sn-ring'));                    // the card is What's Next?'s card (the ring stays unused here)
      b.setAttribute('aria-label', c.name + ' at ' + c.time);
      return { el: b, correct: c.name === item.answer, label: c.name + ' ' + c.time, c };
    });

    const tl = timeline(item.timeline);
    const nowFlag = flag(tl, item.now, 'Now', 'tl-flag-a');
    lightTick(tl, item.now, true, 'tl-from');
    ctx.stage.append(head, row, tl);

    /* the way: the "Started" flag goes up at the start of the activity going on, then the hops run from it to
       "Now", one for each time on the line (as on What's Next?, the hops leave from a time that has its flag) */
    const trail = async slow => {
      clearMarks(tl);
      lightTick(tl, ans.time, true);
      const started = flag(tl, ans.time, 'Started', 'tl-flag-b');
      if (slow) await ctx.wait(560);
      let from = ans.time;
      for (const stop of stepsBetween(tl, ans.time, item.now)) {
        arc(tl, from, stop);
        if (slow) { ctx.snd.hop(item.timeline.indexOf(stop) + 1 || 1, item.timeline.length); await ctx.wait(560); }
        from = stop;
      }
      return started;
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
        await trail(true);
        await ctx.say('It started at ' + ans.time + '.');
      },
      reveal: async () => {
        await trail(true);
        await ctx.say(ans.name + ' is going on now.');
      },
      onRight: async () => {
        const f = tl.querySelector('.tl-flag-b') || await trail(false);
        f.classList.add('tl-good');
        lightTick(tl, ans.time, true, 'tl-good');
      },
      praise: ans.name + ' started at ' + ans.time + '. It is going on now.'
    });
  }
};
