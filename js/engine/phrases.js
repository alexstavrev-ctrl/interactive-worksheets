/* Every line the engine itself says (the sheet types add their own). Kept in one table so the voice-line tool can
   list them all, and so the tone stays the same everywhere: short, calm, respectful of a high school student.

   Praise names what was done right (behavior-specific praise) and comes from the sheet type; the lines here are
   the frame around it. A wrong answer is said plainly and kindly, with what to do next. */

export const PHRASES = {
  warmupDone: 'Warm-up complete. You practiced with help.',
  together: "Let's do it together first.",
  yourTurn: 'Now you try.',
  right: ['Yes.', "That's right.", 'You got it.', 'Correct.'],
  streak3: 'Three in a row.',
  streak5: 'Five in a row.',
  streak8: 'Eight in a row.',
  wrong: ['Not that one. Look again.', 'Not yet. Look again.'],
  fixed: ['You fixed it.', 'Now you have it.'],
  helped: 'You got it with help.',
  reveal: 'Here is the answer.',
  pickIt: 'Pick it to go on.',
  shownDone: "That's it.",
  guidedDone: 'Good. Now you try the next ones.',
  slow: 'Slow down. Look first.',
  slowBack: 'Take your time.',
  help: "Let's look at this one together.",
  practice: "Let's practice the ones you missed.",
  practice1: "Let's practice the one you missed.",
  goalMet: 'You met your goal. Great work.',
  goalMetAll: 'Every one on the first try. Great work.',
  close: 'So close. One more star for your goal.',
  keep: 'Keep practicing. You can try again.',
  best: 'That is your best score.',
  soundOn: 'Sound is on.',
  ready: 'Pick a sheet.'
};

/* walk through a list in order, so the same line does not come twice in a row */
const turn = {};
export function next(name) {
  const v = PHRASES[name];
  if (!Array.isArray(v)) return v;
  turn[name] = ((turn[name] == null ? -1 : turn[name]) + 1) % v.length;
  return v[turn[name]];
}

export function allPhrases() {
  return Object.values(PHRASES).flat();
}
