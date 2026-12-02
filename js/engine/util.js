/* Small helpers shared by the engine and the sheet types. No page access at import time, so Node tools can load this file too. */

export const sleep = ms => new Promise(r => setTimeout(r, ms));

/* make an element: el('div', 'card big', '<b>hi</b>') */
export function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* a small seeded random number maker (mulberry32): the same seed gives the same order every time */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rand) {
  const a = list.slice();
  for (let k = a.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [a[k], a[j]] = [a[j], a[k]];
  }
  return a;
}

/* FNV-1a, 8 hex letters: the name of a voice clip is the hash of the words it says */
export function hash(text) {
  let h = 0x811c9dc5;
  for (let k = 0; k < text.length; k++) { h ^= text.charCodeAt(k); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export const tidy = text => String(text).replace(/\s+/g, ' ').trim();

/* a line as its sentences, the way the voice has them recorded: "Count by 5s. Stop at $10." -> ["Count by 5s.", "Stop at $10."] */
export const sentences = text => String(text || '').replace(/([.!?])\s+/g, '$1\n').split('\n').map(s => s.trim()).filter(Boolean);

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function todayISO(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/* thrown through every wait when a sheet is left in the middle; the runner catches it */
export class Stopped extends Error { constructor() { super('stopped'); this.name = 'Stopped'; } }
