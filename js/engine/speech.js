/* The voice. Every line is also written on the screen (the coach line), so nothing is said that cannot be read.

   A line is played from a recorded clip when voice/clips.json lists it (the clip's name is the hash of its words).
   A line with no clip is read by the device's own voice, if the aide allows that. With the voice off, the line is
   only shown, and the lesson waits a moment so it can be read. */

/* global bestVoice */
import { hash, tidy } from './util.js';
import { speakable } from './words.js';
import { settings } from './store.js';
import { live } from './audio.js';

let clips = {};                 // id -> seconds
let dir = 'voice/clips/', ext = '.mp3';
const buffers = new Map();      // id -> Promise<AudioBuffer|null>
let token = 0, source = null;
let captionTo = null;
export let quick = false;       // test mode: no voice, tiny waits

export function setQuick(v) { quick = !!v; }
export function onCaption(f) { captionTo = f; }

export async function loadVoice() {
  try {
    const r = await fetch('voice/clips.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const j = await r.json();
    clips = j.clips || {}; dir = j.dir || dir; ext = j.ext || ext;
  } catch (e) { /* no recorded voice yet */ }
}

/* the name of the clip for a line: the hash of what the voice says */
export function lineId(text) { return hash(speakable(tidy(text)).toLowerCase()); }
export const hasClip = text => !!clips[lineId(text)];

function load(id, c) {
  if (!buffers.has(id)) {
    buffers.set(id, fetch(dir + id + ext).then(r => r.ok ? r.arrayBuffer() : Promise.reject())
      .then(b => new Promise((yes, no) => c.decodeAudioData(b, yes, no))).catch(() => null));
  }
  return buffers.get(id);
}

/* get the clips of the next lines ready while the current one plays */
export function warm(lines) {
  const c = live(); if (!c) return;
  for (const t of lines || []) { if (!t) continue; const id = lineId(t); if (clips[id]) load(id, c); }
}

export function hush() {
  token++;
  try { source && source.stop(); } catch (e) { /* not playing */ }
  source = null;
  try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* no device voice */ }
}

const readTime = text => Math.min(3200, 500 + text.length * 38);
const pause = (ms, my) => new Promise(r => setTimeout(r, quick ? 15 : ms));

function playClip(id, c, my) {
  return load(id, c).then(b => {
    if (!b) return false;
    if (my !== token) return true;
    return new Promise(done => {
      try {
        const s = c.createBufferSource(), g = c.createGain();
        g.gain.value = 1; s.buffer = b; s.connect(g); g.connect(c.destination);
        let over = false; const fin = () => { if (!over) { over = true; if (source === s) source = null; done(true); } };
        s.onended = fin; setTimeout(fin, b.duration * 1000 + 400);
        source = s; s.start();
      } catch (e) { done(false); }
    });
  });
}

function deviceVoice(text, my) {
  return new Promise(done => {
    try {
      if (!window.speechSynthesis || my !== token) return done();
      const u = new SpeechSynthesisUtterance(speakable(text));
      try { if (bestVoice) u.voice = bestVoice; } catch (e) { /* engine not loaded */ }
      u.lang = 'en-US'; u.rate = .92; u.pitch = 1;
      let over = false; const fin = () => { if (!over) { over = true; done(); } };
      u.onend = fin; u.onerror = fin;
      setTimeout(fin, 1500 + text.length * 95);          // some browsers never say they finished
      speechSynthesis.speak(u);
    } catch (e) { done(); }
  });
}

/* say one line (and show it). The promise ends when the line is over. A new line cuts the old one off. */
export function say(text, o = {}) {
  text = tidy(text || '');
  if (!text) return Promise.resolve();
  hush();
  const my = token;
  if (o.caption !== false && captionTo) captionTo(text, o.kind || '');
  const st = settings();
  if (quick) return pause(15, my);
  const c = st.voice ? live() : null;
  if (!c) return pause(o.silentMs != null ? o.silentMs : readTime(text), my);
  const id = lineId(text);
  if (clips[id]) return playClip(id, c, my).then(played => played ? null : (st.deviceVoice ? deviceVoice(text, my) : pause(readTime(text), my)));
  if (st.deviceVoice) return deviceVoice(text, my);
  return pause(readTime(text), my);
}

/* say several short words in a row with a beat between them (counting: "five", "ten", "fifteen").
   eachFn(k) runs as word k starts; alive() false stops the row. */
export async function sayEach(words, eachFn, gap = 120, alive) {
  for (let k = 0; k < words.length; k++) {
    if (alive && !alive()) return;
    if (eachFn) eachFn(k);
    await say(words[k], { caption: false, silentMs: 420 });
    await pause(gap);
  }
}
