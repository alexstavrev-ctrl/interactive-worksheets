/* The voice. Every line is also written on the screen (the coach line), so nothing is said that cannot be read.

   A line is played from a recorded clip when voice/clips.json lists it (the clip's name is the hash of its words).
   A line with no clip is read by the device's own voice, if the aide allows that. A line that is not said (the
   voice is off, or the line is one the voice leaves to be read) is only shown, and the lesson waits long enough
   for it to be read (readTime).

   WHICH lines the voice says by itself is not decided here: the runner mutes every line that the Menu's "Voice by
   itself" setting leaves to be read (o.mute), and engine/hear.js reads a piece of writing when the student picks it. */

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

/* LOADING THE CLIPS, a few at a time and the line about to be said first. A sheet asks for its directions and
   every praise line at once; on school Wi-Fi 35 downloads side by side made the first problem's own clip arrive
   too late, so the problem was never read and the answers stayed gray in silence (Alex, 12/07/2026). Now at most
   LOADING clips download at once, in the order asked, and a line that is about to be said goes to the front. */
const LOADING = 3;
const FETCH_MAX = 10000;        // ms one download may take; then it is dropped, so a stuck one never holds up the rest
const waiting = [];             // [{ id, c, go }] not started yet, the first one next
let loading = 0;
function get(w, counted) {
  const stop = typeof AbortController === 'function' ? new AbortController() : null;
  const t = setTimeout(() => { try { stop && stop.abort(); } catch (e) { /* gone */ } }, FETCH_MAX);
  fetch(dir + w.id + ext, stop ? { signal: stop.signal } : {}).then(r => r.ok ? r.arrayBuffer() : Promise.reject())
    .then(b => new Promise((yes, no) => w.c.decodeAudioData(b, yes, no))).catch(() => null)
    .then(b => { clearTimeout(t); if (counted) loading--; w.go(b); pump(); });
}
function pump() {
  while (loading < LOADING && waiting.length) { loading++; get(waiting.shift(), true); }
}
/* soon: the line is said now or next. It downloads at once, beside whatever else is loading */
function load(id, c, soon) {
  const k = waiting.findIndex(w => w.id === id);
  if (k >= 0 && soon) { get(waiting.splice(k, 1)[0], false); return buffers.get(id); }
  if (!buffers.has(id)) {
    const w = { id, c };
    buffers.set(id, new Promise(go => { w.go = go; }));
    if (soon) get(w, false); else { waiting.push(w); pump(); }
  }
  return buffers.get(id);
}

/* drop the loaded clips (at the start of a sheet), so a long session does not fill the device's memory */
export function forget() { buffers.clear(); waiting.length = 0; }

/* get the clips of the next lines ready while the current one plays (soon: they come next, ahead of the rest) */
export function warm(lines, soon) {
  const c = live(); if (!c) return;
  const ids = (lines || []).filter(Boolean).map(lineId).filter(id => clips[id]);
  ids.forEach(id => load(id, c, soon));
}

/* a number that changes every time a line starts or the voice is told to stop: whoever reads several lines in a
   row (engine/hear.js) asks it whether its own line was cut off by another one */
export const voiceTurn = () => token;

export function hush() {
  token++;
  try { source && source.stop(); } catch (e) { /* not playing */ }
  source = null;
  try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* no device voice */ }
}

/* HOW LONG A LINE THAT IS ONLY WRITTEN STAYS UP (ms), so that a slow reader can read it: 0.6 s to find the line
   and 0.1 s for every letter, space and mark, which is about 100 words a minute, and never more than 8 s.
   A spoken line took as long as it took to say; a written line has to wait for the reader instead. 100 words a
   minute is the middle of oral reading at the end of grade 2 (Hasbrouck & Tindal, 2017, compiled ORF norms: 100
   words correct a minute at the 50th percentile in spring of grade 2, 84 in winter), and lies between the two
   caption speeds, 90 and 120 words a minute, at which school students who are deaf understood more than at 180
   ("Effect of caption rate on the comprehension of educational television programmes by deaf school students",
   Deafness & Education International, 2009). A line that passes by itself is a time limit (W3C, Understanding
   WCAG 2.2, 2.2.1 Timing Adjustable), so the line that teaches is never one that passes: the runner keeps it up
   until he answers (engine/runner.js, THE VOICE). */
export const readTime = text => Math.min(8000, 600 + tidy(text || '').length * 100);
/* ABOUT HOW LONG SAYING A LINE TAKES (ms): the pace of the voice. For a line that is not said and that nobody has
   to read in the time it takes: a problem's own line whose words stand on the page, and a line that stays up over
   what follows it ("Count with me." over its count). The runner decides which lines these are (engine/runner.js,
   ctx.say). */
export const sayTime = text => Math.min(3200, 500 + tidy(text || '').length * 38);
const pause = (ms, my) => new Promise(r => setTimeout(r, quick ? 15 : ms));
const LATE_WAIT = 6000;        // ms a clip is waited for when there is no device voice to read the line instead
const CLIP_WAIT = 1500;         // ms a clip may take to arrive. After that the line is read another way: slow Wi-Fi must not stop a lesson

function playClip(id, c, my, late) {
  /* the clip may take CLIP_WAIT to arrive; after that the device's own voice reads the line, if the aide allows it.
     A PROBLEM's own line, or any line when there is no device voice, waits longer (late, LATE_WAIT) and is still
     played: the iPad's own voice can stay silent (Alex 12/07: the problem was not read), and a problem is never
     passed over in silence because the Wi-Fi was slow. Other lines (praise) keep the short wait. */
  return Promise.race([load(id, c, true), new Promise(r => setTimeout(r, late ? LATE_WAIT : CLIP_WAIT, null))]).then(b => {
    if (!b) return false;
    if (my !== token) return true;
    return new Promise(done => {
      try {
        const s = c.createBufferSource(), g = c.createGain();
        g.gain.value = 1; s.buffer = b; s.connect(g); g.connect(c.destination);
        let over = false;
        const fin = late => {
          if (over) return; over = true;
          if (source === s) source = null;
          if (late) { try { s.stop(); } catch (e) { /* already over */ } }   // the clip never said it ended (the sound was cut off): it must not play on later, over another line
          done(true);
        };
        s.onended = () => fin(false); setTimeout(() => fin(true), b.duration * 1000 + 400);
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
      setTimeout(fin, 1560 + text.length * 95);          // some browsers never say they finished
      /* say() has just told the device voice to stop (hush). A line handed over in that same moment can be lost
         (Safari, Chrome), so it is handed over a breath later. */
      setTimeout(() => { try { if (my === token) speechSynthesis.speak(u); else fin(); } catch (e) { fin(); } }, 60);
    } catch (e) { done(); }
  });
}

/* A LINE THAT IS READ BY THE DEVICE'S OWN VOICE ONLY (o.device): a line that holds a name from the class list on
   this device ("Is ... here today?"). There is never a recorded clip of it (recorded clips live in the public
   files, a classmate's name must not), and the name must not leave the iPad: so only a voice that works ON the
   device itself (voice.localService) may read it. With no such voice, or with the device voice off in the Teacher
   menu, the line is not read: it is only written. */
export function localVoice() {
  try {
    if (!window.speechSynthesis) return null;
    const all = speechSynthesis.getVoices().filter(v => v.localService && /^en/i.test(v.lang || ''));
    let best = null; try { best = bestVoice; } catch (e) { /* engine not loaded */ }
    return (best && all.includes(best) ? best : null) || all.find(v => /en[-_]US/i.test(v.lang)) || all[0] || null;
  } catch (e) { return null; }
}
/* would a name be read aloud on this device right now? (the Teacher menu says so) */
export function deviceReads() { const st = settings(); return !!(st.voice && st.sounds && st.deviceVoice && localVoice()); }
function deviceOnly(text, my) {
  return new Promise(done => {
    try {
      const v = localVoice();
      if (!v || my !== token) return done();
      const u = new SpeechSynthesisUtterance(speakable(text));
      u.voice = v; u.lang = v.lang || 'en-US'; u.rate = .92; u.pitch = 1;
      let over = false; const fin = () => { if (!over) { over = true; done(); } };
      u.onend = fin; u.onerror = fin;
      setTimeout(fin, 1560 + text.length * 95);
      setTimeout(() => { try { if (my === token) speechSynthesis.speak(u); else fin(); } catch (e) { fin(); } }, 60);
    } catch (e) { done(); }
  });
}

/* say one line (and show it). The promise ends when the line is over. A new line cuts the old one off.
   o.mute: the line is only shown, for as long as it takes to read it (readTime; the same as with the voice off). */
export function say(text, o = {}) {
  text = tidy(text || '');
  if (!text) return Promise.resolve();
  hush();
  const my = token;
  if (o.caption !== false && captionTo) captionTo(text, o.kind || '');
  const st = settings();
  if (quick) {                                    // test mode: the robot checks every line has a place in voice/lines.json (__said),
    if (o.device) (window.__device = window.__device || []).push(text);   // a device-only line is in no list of recorded lines: it is counted by itself
    else (window.__said = window.__said || new Set()).add(text);                // and which lines the voice would have said aloud, and why (__spoken:
    if (st.voice && st.sounds && !o.mute) (window.__spoken = window.__spoken || []).push((o.role || 'no role') + ': ' + text);   // "problem: How much?")
    return pause(15, my);
  }
  const c = st.voice && !o.mute ? live() : null;
  if (!c) return pause(o.silentMs != null ? o.silentMs : readTime(text), my);
  if (o.device) return st.deviceVoice && localVoice() ? deviceOnly(text, my) : pause(o.silentMs != null ? o.silentMs : readTime(text), my);
  const id = lineId(text);
  if (clips[id]) return playClip(id, c, my, !st.deviceVoice || o.role === 'problem').then(played => played ? null : (st.deviceVoice ? deviceVoice(text, my) : pause(readTime(text), my)));
  if (st.deviceVoice) return deviceVoice(text, my);
  return pause(readTime(text), my);
}

/* say several short words in a row with a beat between them (counting: "five", "ten", "fifteen").
   eachFn(k) runs as word k starts; alive() false stops the row (it may take its time to answer: the row waits).
   o.mute: the row is only shown, at the same pace (eachFn still runs for every word). */
export async function sayEach(words, eachFn, gap = 120, alive, o) {
  for (let k = 0; k < words.length; k++) {
    if (alive && !(await alive())) return;
    if (eachFn) eachFn(k);
    await say(words[k], Object.assign({ caption: false, silentMs: 420 }, o));
    await pause(gap);
  }
}
