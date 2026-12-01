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
   - right after any pick, clicks are ignored for a moment, so a system "dwell click" cannot pick twice. */

import { settings } from './store.js';
import { Snd } from './audio.js';

const SLOP = 14;        // px outside a target that still counts
const GRACE = 220;      // ms the pointer may slip off before the hold restarts
const GATE = 9;         // px the pointer must move after new targets appear
const TONE_AFTER = 160; // ms of holding before the tone starts (passing over a target stays quiet)
const DEAF = 450;       // ms after a pick in which clicks are ignored

const armed = new Map();           // element -> {onPick, dwellMs, hover, tone}
let scope = null;                  // only targets inside this element are live (a menu on top takes over)
let px = -1, py = -1, mouse = false;
let cur = null, acc = 0, offSince = 0, toned = false, lastFrame = 0;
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
  const away = () => { reset(); gate = { x: px, y: py }; };
  addEventListener('blur', away);
  addEventListener('pageshow', away);
  document.addEventListener('visibilitychange', away);
}

/* make an element pickable; returns a function that takes it back.
   dwellMs: this target's own hold time (a number, or a function that gives it, asked while the hold runs) */
export function arm(el, onPick, o = {}) {
  armed.set(el, { onPick, dwellMs: o.dwellMs || 0, hover: o.hover !== false, tone: o.tone !== false, keep: !!o.keep });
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
export function setScope(el) { scope = el || null; reset(); gate = { x: px, y: py }; }
export const pointer = () => ({ x: px, y: py, mouse });

function inScope(el) { return !scope || scope.contains(el); }

function onMove(e) {
  mouse = e.pointerType !== 'touch';
  if (!mouse) { halo.hidden = true; px = py = -1; reset(); return; }
  px = e.clientX; py = e.clientY;
  if (gate && (gate.x < 0 || Math.hypot(px - gate.x, py - gate.y) >= GATE)) gate = null;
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
  const t = hit();
  if (t !== cur) {
    if (cur && !t) {                                       // slipped off: wait a moment before giving up
      if (!offSince) offSince = now;
      if (now - offSince > GRACE) reset();
    } else {
      reset();
      if (t) { cur = t; t.classList.add('dwelling'); Snd.hover(); }
    }
  } else if (cur) offSince = 0;
  if (cur && !offSince) {
    const a = armed.get(cur), need = (typeof a.dwellMs === 'function' ? a.dwellMs() : a.dwellMs) || st.dwellMs;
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
  if (how === 'hover') {                                    // the same sink-and-spring a real press gets
    Snd.lockIn();
    el.classList.add('prs');
    setTimeout(() => { el.classList.remove('prs'); el.classList.add('sprg'); setTimeout(() => el.classList.remove('sprg'), 360); }, 110);
  }
  gate = { x: px, y: py };
  a.onPick(el, how);
}

/* wait for one pick among these targets: resolves with {target, how}. The targets are disarmed again afterwards. */
export function pickOne(targets, o = {}) {
  return new Promise(resolve => {
    const offs = [];
    const done = (t, how) => { offs.forEach(f => f()); resolve({ target: t, how }); };
    for (const t of targets) offs.push(arm(t.el, (el, how) => done(t, how), { dwellMs: t.dwellMs || o.dwellMs, tone: o.tone }));
    if (o.onCancel) o.onCancel(() => { offs.forEach(f => f()); resolve(null); });
  });
}
