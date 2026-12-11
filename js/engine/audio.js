/* Sounds. The approved Fun Friday sounds (SFX in js/ff-engine.js) are used as they are; the new ones here are built from
   the same tone makers (note, bell, hiss), so everything sits in one family. All sounds are made in the browser.

   A browser stays silent until someone clicks or taps once. Holding the pointer on a button (hover) is not a click,
   so until the first real click nothing is played and nothing is queued up (no burst of old sounds later). */

/* global SFX, note, bell, hiss, ac, ctx, master, sound */
import { settings } from './store.js';

let unlocked = false;
const waiters = [];

/* The device's own voice (an iPad) stays silent until one line is handed to it from inside a real tap, click or key
   press. So a silent line is handed over at each of those, until the device shows that it took one (the line
   starts or ends). A line handed over at any other moment is dropped by the device and proves nothing. */
let primed = false;
function prime() {
  if (primed || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  u.onstart = u.onend = () => { primed = true; };
  speechSynthesis.speak(u);
}
/* has the device voice been woken (or is there none to wake)? */
export const voicePrimed = () => primed || !window.speechSynthesis;

/* call from inside a real click, tap or key press (it may be called again: a browser can put the sound back to sleep) */
export function unlock() {
  try {
    sound = !!settings().sounds;                       // the Fun Friday engine's own on/off switch
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older browser */ }   // iPad: play even when the device is set to silent
    const c = ac();
    if (c && c.state !== 'running' && c.resume) { const p = c.resume(); if (p && p.catch) p.catch(() => {}); }
    prime();
  } catch (e) { /* no audio on this device */ }
  if (!unlocked) { unlocked = true; waiters.splice(0).forEach(f => f()); }
}
/* the page is in front again: ask the sound to go on, if the browser allows that with no tap. Nothing else: this is
   not a tap, so the device voice is not woken here. */
export function resumeAudio() {
  try { if (unlocked && ctx && ctx.state !== 'running' && ctx.resume) { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* needs a tap */ }
}
/* is the sound really awake? (false before the first click, and after the device put the page to sleep) */
export function awake() { try { return !!ctx && ctx.state === 'running'; } catch (e) { return false; } }
export const isUnlocked = () => unlocked;
export function whenUnlocked(f) { if (unlocked) f(); else waiters.push(f); }

/* the running audio context, or null when sound is off or still locked */
export function live() {
  if (!unlocked || !settings().sounds) return null;
  try { const c = ac(); return c && c.state === 'running' ? c : null; } catch (e) { return null; }
}

export function applySoundSetting() { try { sound = !!settings().sounds; } catch (e) { /* engine not loaded */ } }

const ok = f => (...a) => { if (live()) { try { f(...a); } catch (e) { /* a sound must never stop the lesson */ } } };

let hold = null;   // the rising tone while the pointer is held on an answer

export const Snd = {
  /* ---- approved Fun Friday sounds ---- */
  ding: ok(() => SFX.ding()),
  win: ok(() => SFX.win()),
  party: ok(() => SFX.party()),
  whoosh: ok(() => SFX.whoosh()),
  click: ok(() => SFX.click()),
  till: ok(() => SFX.till()),
  chime: ok(() => SFX.chime()),
  key: ok(() => SFX.key()),
  plop: ok(() => SFX.plop()),
  swoosh: ok(() => SFX.swoosh()),
  press: ok(() => SFX.press()),
  release: ok(() => SFX.release()),
  found: ok(n => SFX.found(n)),                         // each one rings a little higher: counting
  hop: ok((v, max) => SFX.hop(v, max)),                 // a higher number sounds higher

  /* ---- new sounds ---- */
  /* right on the first try: the bells climb with the streak (1, 2, 3 ... in a row) */
  right: ok(streak => {
    const up = Math.pow(2, Math.min(Math.max(streak - 1, 0), 7) * 2 / 12), f = 784 * up;
    bell(f, 0, .2); bell(f * 1.25, .09, .17); bell(f * 1.5, .18, .15);
    if (streak >= 3) [2093, 2637, 3136].forEach((s, k) => note(s, .3 + k * .07, .16, { vol: .04 }));
  }),
  /* fixed on the second try: one plain bell, no sparkle */
  fixed: ok(() => { bell(587, 0, .15); }),
  /* the answer had to be shown: a quiet tick */
  shown: ok(() => { note(440, 0, .12, { vol: .09 }); }),
  /* wrong: soft and low, no buzzer */
  wrong: ok(() => { note(233, 0, .16, { type: 'triangle', vol: .16, to: 208 }); note(175, .15, .26, { type: 'triangle', vol: .14, to: 156 }); }),
  /* a tap during the gray pause after a wrong pick: a dull thud, it does not get in */
  thud: ok(() => { note(110, 0, .09, { type: 'triangle', vol: .16, to: 70 }); }),
  /* the answer is shown */
  reveal: ok(() => { note(523, 0, .2, { vol: .11 }); note(659, .16, .3, { vol: .11 }); }),
  /* slow down, look first */
  slow: ok(() => { note(330, 0, .5, { vol: .12 }); note(262, .45, .7, { vol: .12 }); }),
  /* the pointer lands on something it can pick */
  hover: ok(() => { note(880, 0, .035, { vol: .035 }); }),
  /* a touched thing (a bill, a line) */
  tick: ok(() => { note(1180, 0, .05, { type: 'triangle', vol: .08 }); }),
  /* the hold finished: it is picked */
  lockIn: ok(() => { note(660, 0, .06, { vol: .1, to: 990 }); note(1320, .05, .09, { vol: .07 }); }),
  /* answers open */
  open: ok(() => { hiss(0, .16, { vol: .04, from: 900, to: 2600 }); note(587, .04, .09, { vol: .05 }); }),
  /* a star lands on the score strip */
  star: ok(() => { [1568, 2093, 2637].forEach((f, k) => note(f, k * .06, .2, { vol: .06 })); }),
  /* typing, one letter */
  type: ok(() => { note(1500 + Math.random() * 500, 0, .025, { type: 'square', vol: .022 }); }),
  /* next problem */
  next: ok(() => { hiss(0, .22, { vol: .06, from: 600, to: 3200 }); }),
  /* streak marker */
  streak: ok(n => { [659, 784, 988, 1175].slice(0, Math.min(4, n - 1)).forEach((f, k) => note(f, k * .07, .14, { vol: .07 })); }),
  /* goal reached at the end of a sheet, before the party */
  goal: ok(() => { [523, 659, 784, 1047, 1319].forEach((f, k) => bell(f, k * .11, .2)); }),
  /* a sheet finished below the goal: calm, kind, no fanfare */
  done: ok(() => { bell(523, 0, .14); bell(659, .18, .14); }),

  /* soft rising tone while the pointer is held on an answer (ms = how long the hold takes) */
  holdStart(ms) {
    Snd.holdStop();
    const c = live(); if (!c || !settings().hoverSound) return;
    try {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = 'sine'; o.frequency.setValueAtTime(294, t); o.frequency.exponentialRampToValueAtTime(587, t + ms / 1000);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.05, t + .12);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + ms / 1000 + .3);
      hold = { o, g };
    } catch (e) { hold = null; }
  },
  holdStop() {
    if (!hold) return;
    try {
      const t = ctx.currentTime;
      hold.g.gain.cancelScheduledValues(t); hold.g.gain.setValueAtTime(Math.max(hold.g.gain.value, .0001), t);
      hold.g.gain.exponentialRampToValueAtTime(.0001, t + .05); hold.o.stop(t + .07);
    } catch (e) { /* already stopped */ }
    hold = null;
  }
};
