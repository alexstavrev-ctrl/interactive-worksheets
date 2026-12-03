/* How a student picks something. One code path for every way of pointing:

   - a click, a tap or the keyboard picks at once;
   - with Hover on, holding the pointer still on a target fills it up and picks it with no click (for a student who
     moves the pointer with a trackpad, a head mouse, an eye tracker or a joystick and finds clicking hard).

   A sheet type never listens to the mouse itself. It hands its targets to arm() and gets one call back per pick.

   Hover details that matter:
   - the target shows the hold filling up (shape and motion, not color alone) and a soft rising tone plays;
   - a near miss still counts: a few pixels outside the edge keeps the hold (SLOP), and a short slip off the target
     pauses the hold instead of restarting it (GRACE);
   - when new targets appear, the pointer must move a little before a hold can start, so nothing is picked just
     because the pointer happened to be resting there;
   - a target that appeared right where the pointer was resting needs a longer hold (UNDER times the hold time)
     until the pointer has left it once: a toe that only shifts where it rests does not pick the card under it;
   - right after any pick, clicks are ignored for a moment, so a system "dwell click" cannot pick twice;
   - writing that is picked to hear it (engine/hear.js) is armed quiet and once: no tick, no tone and no press when
     it is held, and after it was read the pointer has to leave it before a hold on it can start again, so a
     pointer that rests on a line never has it read over and over. The same holds for a line that came up right
     where the pointer was resting: it is not read until the pointer has left it and come back. To leave it is to
     be farther from it than a near miss for longer than a slip: a resting pointer that drifts or jerks off the
     edge for a moment has not left. */

import { settings } from './store.js';
import { Snd } from './audio.js';

const SLOP = 14;        // px outside a target that still counts
const GRACE = 220;      // ms the pointer may slip off before the hold restarts
const GATE = 9;         // px the pointer must move after new targets appear
const UNDER = 1.6;      // a target that appeared under the resting pointer needs this many times the hold, until the pointer has left it
const TONE_AFTER = 160; // ms of holding before the tone starts (passing over a target stays quiet)
const DEAF = 450;       // ms after a pick in which clicks are ignored
const STILL = 32;       // px a pointer may wander while it holds on writing to hear it (a pointer that follows the words is not holding)

const armed = new Map();           // element -> {onPick, dwellMs, hover, tone, keep, plain, under, quiet, once, spent, away}
let scope = null;                  // only targets inside this element are live (a menu on top takes over)
let px = -1, py = -1, mouse = false;
let cur = null, acc = 0, offSince = 0, toned = false, lastFrame = 0;
let ax = 0, ay = 0;                // where the pointer was when the hold on cur began
let gate = null, lastPick = -1e9, raf = 0, halo = null;

export function initAccess() {
  halo = document.createElement('div'); halo.className = 'halo'; halo.hidden = true; halo.setAttribute('aria-hidden', 'true');
  document.body.appendChild(halo);
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { px = py = -1; halo.hidden = true; reset(); });
  document.addEventListener('click', onClick, true);
  /* the page was left (another app, another tab, the screen slept) or has come back: a hold must not go on, and
     must not start again by itself where the pointer was left. The pointer has to move first. */
  const away = () => { reset(); regate(); };
  addEventListener('blur', away);
  addEventListener('pageshow', away);
  document.addEventListener('visibilitychange', away);
}

/* make an element pickable; returns a function that takes it back.
   dwellMs: this target's own hold time (a number, or a function that gives it, asked while the hold runs)
   hover:   false for a target that only a click or a tap picks (holding the pointer on it does nothing)
   quiet:   no tick when the pointer lands on it, no press and no lock-in sound when it is picked by a hold
   once:    the pointer has to leave it before it can be held again, after a pick and also when it was armed
            right under the resting pointer (a click still works). To leave it is to be farther from it than a near
            miss (SLOP) for longer than a slip (GRACE): being nearer to another target, in a narrow gap between the
            two, is not enough, and neither is a jerk off it and straight back
   still:   the hold counts only while the pointer stays in one place (STILL): a pointer that moves along a line
            of writing, the way a reader follows the words, starts the hold over and never picks it */
export function arm(el, onPick, o = {}) {
  /* under: did this target appear where the pointer was resting? Not known yet (null) until the pointer moves.
     A target armed with gate:false (a touch in a look step, a speaker button, writing to hear) never asks. */
  const a = { onPick, dwellMs: o.dwellMs || 0, hover: o.hover !== false, tone: o.tone !== false, keep: !!o.keep,
    plain: o.gate === false, under: o.gate === false ? false : null, quiet: !!o.quiet, once: !!o.once, spent: false, away: 0, still: !!o.still };
  if (a.once && px >= 0) {
    const r = el.getBoundingClientRect();
    a.spent = r.width > 0 && r.height > 0 && px >= r.left - SLOP && px <= r.right + SLOP && py >= r.top - SLOP && py <= r.bottom + SLOP;
  }
  armed.set(el, a);
  el.setAttribute('data-armed', '1');
  if (o.gate !== false) gate = { x: px, y: py };
  kick();
  return () => disarm(el);
}
export function disarm(el) {
  if (!armed.has(el)) return;
  armed.delete(el); el.removeAttribute('data-armed');
  if (cur === el) reset();
}
/* take back every target (inside root, when given). Targets armed with keep:true (the Menu buttons) stay.
   So do the targets of a layer on top (the open Menu) when the page under it changes: only the layer itself,
   named as root, takes its own targets back. */
export function disarmAll(root) {
  for (const [el, a] of [...armed]) {
    if (a.keep || (root ? !root.contains(el) : scope && scope.contains(el))) continue;
    disarm(el);
  }
}
/* a layer on top (a menu) takes the pointer: only targets inside it are live until it gives the pointer back */
export function setScope(el) { scope = el || null; reset(); regate(); }
export const pointer = () => ({ x: px, y: py, mouse });

function inScope(el) { return !scope || scope.contains(el); }

/* The pointer has to move before anything can be picked (the page came back, a layer opened or closed): every
   target is asked again whether it lies under the resting pointer. */
function regate() {
  gate = { x: px, y: py };
  for (const a of armed.values()) if (!a.plain) a.under = null;
}
/* The pointer has moved far enough: holds can start. The targets that are new since it came to rest are marked
   when they lie right where it was resting. They need the longer hold until the pointer has left them. */
function ungate() {
  const g = gate; gate = null;
  for (const [el, a] of armed) {
    if (a.under !== null) continue;
    const r = g.x < 0 ? null : el.getBoundingClientRect();
    a.under = !!r && r.width > 0 && r.height > 0 && g.x >= r.left && g.x <= r.right && g.y >= r.top && g.y <= r.bottom;
  }
}

function onMove(e) {
  mouse = e.pointerType !== 'touch';
  if (!mouse) { halo.hidden = true; px = py = -1; reset(); return; }
  px = e.clientX; py = e.clientY;
  if (gate && (gate.x < 0 || Math.hypot(px - gate.x, py - gate.y) >= GATE)) ungate();
  if (settings().halo) { halo.hidden = false; halo.style.transform = 'translate(' + px + 'px,' + py + 'px)'; } else halo.hidden = true;
  kick();
}

function onClick(e) {
  const el = e.target && e.target.closest && e.target.closest('[data-armed]');
  if (!el || !armed.has(el) || !inScope(el)) return;
  e.preventDefault();
  fire(el, 'click');
}

function hit() {
  if (px < 0) return null;
  let n = document.elementFromPoint(px, py);
  n = n && n.closest ? n.closest('[data-armed]') : null;
  if (n && armed.has(n) && armed.get(n).hover && inScope(n)) return n;
  let best = null, bd = 1e9;
  for (const [el, a] of armed) {
    if (!a.hover || !inScope(el)) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const d = Math.hypot(Math.max(r.left - px, 0, px - r.right), Math.max(r.top - py, 0, py - r.bottom));
    if (d <= (el === cur ? SLOP * 2 : SLOP) && d < bd) { bd = d; best = el; }
  }
  return best;
}

/* Is the pointer on this target, or within a near miss of it? A "once" target that was picked is left only when the
   pointer has been farther away than that for longer than a slip (frame()). In a narrow gap between two targets the
   other one is the nearer, and hit() gives it the pointer: that alone is no leaving, and neither is a jerk across
   the gap and straight back, or a pointer resting at the edge of a bill would put the bill back. */
function near(el) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && px >= r.left - SLOP && px <= r.right + SLOP && py >= r.top - SLOP && py <= r.bottom + SLOP;
}

function reset() {
  if (cur) { cur.classList.remove('dwelling'); cur.style.removeProperty('--dw'); }
  if (halo) halo.style.removeProperty('--dw');
  if (toned) Snd.holdStop();
  cur = null; acc = 0; offSince = 0; toned = false;
}

function kick() { if (!raf) { lastFrame = performance.now(); raf = requestAnimationFrame(frame); } }

function frame(now) {
  raf = 0;
  const dt = Math.min(50, now - lastFrame); lastFrame = now;
  const st = settings();
  if (!st.hover || !mouse || !armed.size) { reset(); return; }
  if (gate) { reset(); kick(); return; }
  let t = hit();
  for (const [el, a] of armed) {
    if (el !== t && a.under) a.under = false;              // the pointer has left it: the usual hold from now on
    if (a.spent) {                                         // a target that was read or picked can be held again when the pointer has left it:
      if (el === t || near(el)) a.away = 0;                //   farther from it than a near miss,
      else if (!a.away) a.away = now;                      //   and for longer than a slip
      else if (now - a.away > GRACE) a.spent = false;
    }
  }
  if (t && armed.get(t).spent) t = null;                   // it was just read and the pointer is still on it: no new hold
  if (t !== cur) {
    if (cur && !t) {                                       // slipped off: wait a moment before giving up
      if (!offSince) offSince = now;
      if (now - offSince > GRACE) reset();
    } else {
      reset();
      if (t) { cur = t; ax = px; ay = py; t.classList.add('dwelling'); if (!armed.get(t).quiet) Snd.hover(); }
    }
  } else if (cur) offSince = 0;
  if (cur && !offSince) {
    const a = armed.get(cur), base = (typeof a.dwellMs === 'function' ? a.dwellMs() : a.dwellMs) || st.dwellMs;
    const need = a.under ? base * UNDER : base;
    if (a.still && Math.hypot(px - ax, py - ay) > STILL) { acc = 0; ax = px; ay = py; }   // the pointer is moving along it: the hold starts over here
    acc += dt;
    if (!toned && a.tone && acc > TONE_AFTER) { toned = true; Snd.holdStart(need - acc); }
    const p = Math.min(1, acc / need);
    cur.style.setProperty('--dw', p.toFixed(3));
    halo.style.setProperty('--dw', p.toFixed(3));
    if (p >= 1) { const el = cur; fire(el, 'hover'); }
  }
  kick();
}

function fire(el, how) {
  const a = armed.get(el); if (!a) return;
  const now = performance.now();
  if (how !== 'hover' && now - lastPick < DEAF) return;
  lastPick = now;
  reset();
  if (a.once) a.spent = true;
  if (how === 'hover' && !a.quiet) {                        // the same sink-and-spring a real press gets
    Snd.lockIn();
    el.classList.add('prs');
    setTimeout(() => { el.classList.remove('prs'); el.classList.add('sprg'); setTimeout(() => el.classList.remove('sprg'), 360); }, 110);
  }
  gate = { x: px, y: py };
  a.onPick(el, how);
}

/* wait for one pick among these targets: resolves with {target, how}. The targets are disarmed again afterwards.
   A target may ask for "once" itself (t.once): a pointer that is resting on it when it is armed cannot pick it by a
   hold until it has left it (a bill that was just touched, or just put back: see types/bills-pay.js). */
export function pickOne(targets, o = {}) {
  return new Promise(resolve => {
    const offs = [];
    const done = (t, how) => { offs.forEach(f => f()); resolve({ target: t, how }); };
    for (const t of targets) offs.push(arm(t.el, (el, how) => done(t, how), { dwellMs: t.dwellMs || o.dwellMs, tone: o.tone, once: t.once }));
    if (o.onCancel) o.onCancel(() => { offs.forEach(f => f()); resolve(null); });
  });
}
