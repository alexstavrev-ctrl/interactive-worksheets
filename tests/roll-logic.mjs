/* The attendance page's marks and the count, with an adult's Fix a mark at each moment (found by the
 * 12/08 bug test). Source-level: NOT a browser or layout/audio test (tests/roster.mjs plays it in a browser).
 * Loads the unchanged app modules. The DOM, input device, UI effects and speech
 * completion are simulated so storage/runner/attendance transitions can be exercised
 * in this sandbox, where browser launch and localhost sockets are denied.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(HERE, '..'));
const results = [];
function record(name, expected, actual, ok) {
  results.push({ name, expected, actual, pass: ok });
  console.log((ok ? 'PASS ' : 'BUG  ') + name + ': ' + JSON.stringify(actual));
}
const storage = () => {
  const map = new Map();
  return { getItem: k => map.has(k) ? map.get(k) : null, setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k), clear: () => map.clear(), key: i => [...map.keys()][i] ?? null,
    get length() { return map.size; }, dump: () => Object.fromEntries(map) };
};

class Node {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.attrs = {};
    this.className = ''; this.hidden = false; this.handlers = {}; this._html = '';
    this.style = { setProperty() {}, removeProperty() {} };
    this.classList = {
      contains: c => this.className.split(/\s+/).includes(c),
      add: (...cs) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...cs])].join(' '); },
      remove: (...cs) => { this.className = this.className.split(/\s+/).filter(c => !cs.includes(c)).join(' '); },
      toggle: (c, on) => { const yes = on ?? !this.classList.contains(c); this.classList[yes ? 'add' : 'remove'](c); return yes; }
    };
  }
  set innerHTML(s) { this._html = String(s); this.replaceChildren(); }
  get innerHTML() { return this._html; }
  get textContent() { return this._html.replace(/<[^>]*>/g, '') + this.children.map(x => x.textContent).join(''); }
  set textContent(s) { this.innerHTML = String(s); }
  appendChild(n) { if (n.parentNode) n.remove(); this.children.push(n); n.parentNode = this; return n; }
  append(...ns) { ns.forEach(n => this.appendChild(n)); }
  remove() { if (this.parentNode) { this.parentNode.children = this.parentNode.children.filter(n => n !== this); this.parentNode = null; } }
  replaceChildren(...ns) { for (const n of this.children) n.parentNode = null; this.children = []; this.append(...ns); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  hasAttribute(k) { return Object.hasOwn(this.attrs, k); }
  removeAttribute(k) { delete this.attrs[k]; }
  get isConnected() { return !!this.root || !!this.parentNode?.isConnected; }
  get clientWidth() { return 0; } // Intentionally no geometry; fit() exits. No visual claim.
  get clientHeight() { return 0; }
  addEventListener(k, f) { (this.handlers[k] ||= []).push(f); }
  click() { for (const f of this.handlers.click || []) f({ target: this }); }
  matches(s) {
    const cls = s.match(/^\.([\w-]+)$/); if (cls) return this.classList.contains(cls[1]);
    const d = s.match(/^(button)?\[data-k(?:([\^]?)="([^"]*)")?\]$/);
    if (d) return (!d[1] || this.tagName === 'BUTTON') && this.dataset.k != null &&
      (d[3] == null || (d[2] === '^' ? this.dataset.k.startsWith(d[3]) : this.dataset.k === d[3]));
    return this.tagName.toLowerCase() === s;
  }
  querySelectorAll(s) { return this.children.flatMap(n => [...(n.matches(s) ? [n] : []), ...n.querySelectorAll(s)]); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
}

async function world() {
  const localStorage = storage(), sessionStorage = storage(), nodes = new Map();
  const node = id => { if (!nodes.has(id)) { const n = new Node(); n.id = id; n.root = true; nodes.set(id, n); } return nodes.get(id); };
  const document = { createElement: t => new Node(t), getElementById: node, createTextNode: s => { const n = new Node('text'); n.textContent = s; return n; } };
  let pendingPick = null, speechGate = null;
  const sayEvents = [];
  const sandbox = { console, setTimeout, clearTimeout, performance, Date, document, localStorage, sessionStorage,
    window: {}, CSS: { escape: s => s }, addEventListener() {}, Image: class {},
    location: { origin: 'http://127.0.0.1:8765', pathname: '/index.html', search: '?day=Mon' },
    Buffer, TextEncoder, TextDecoder, URL, URLSearchParams, CompressionStream, DecompressionStream,
    Response, Blob, btoa, atob };
  const context = vm.createContext(sandbox);
  const cache = new Map(), types = {};
  const synth = (name, exports) => new vm.SyntheticModule(Object.keys(exports), function () {
    for (const [k, v] of Object.entries(exports)) this.setExport(k, v);
  }, { context, identifier: name });
  const noop = () => {};
  const snd = new Proxy({}, { get: () => noop });
  const ui = Object.fromEntries(['show', 'setTop', 'stampsInit', 'stampsShow', 'scoreSet', 'streakSet', 'scoreBump',
    'streakHide', 'stampSet', 'stampNow', 'together', 'confettiAt'].map(k => [k, noop]));
  ui.flyStar = async () => {};
  ui.coach = s => { node('coachtext').textContent = s; };
  const stubs = {
    'js/engine/audio.js': { Snd: snd, awake: () => true },
    'js/engine/ghost.js': { pointAt: noop, ghostOff: noop },
    'js/engine/hear.js': { canHear: () => false, hearable: () => noop },
    'js/engine/ui.js': ui,
    'js/types/index.js': { TYPES: types },
    'js/engine/speech.js': {
      quick: true, sayTime: () => 0, hasClip: () => false, warm: noop, forget: noop, hush: noop,
      sayEach: async () => {},
      say: async (text, options) => {
        sayEvents.push({ text, options });
        if (speechGate && (speechGate.text == null || text === speechGate.text) && !speechGate.used) {
          speechGate.used = true; speechGate.entered = true; await speechGate.promise;
        }
      }
    },
    'js/engine/access.js': { arm: () => noop, disarmAll: noop,
      pickOne(targets, opts = {}) {
        return new Promise(resolve => {
          assert.equal(pendingPick, null, 'one pending input');
          let over = false;
          const finish = value => { if (over) return; over = true; pendingPick = null; resolve(value); };
          pendingPick = { targets, pick: t => finish({ target: t, how: 'click' }) };
          opts.onCancel?.(() => finish(null));
        });
      }
    }
  };
  async function get(relative) {
    if (cache.has(relative)) return cache.get(relative);
    let mod;
    if (stubs[relative]) mod = synth(relative, stubs[relative]);
    else {
      let source = fs.readFileSync(path.join(ROOT, relative), 'utf8');
      // Timers/effects are test doubles, while business logic is the original source.
      if (relative === 'js/engine/util.js') source = source.replace('new Promise(r => setTimeout(r, ms))', 'Promise.resolve()');
      mod = new vm.SourceTextModule(source, { context, identifier: relative });
    }
    cache.set(relative, mod);
    await mod.link((spec, from) => get(path.posix.normalize(path.posix.join(path.posix.dirname(from.identifier), spec))));
    return mod;
  }
  const morningMod = await get('js/types/morning.js'); await morningMod.evaluate();
  const morning = morningMod.namespace.default; types.morning = morning;
  const runnerMod = await get('js/engine/runner.js'); await runnerMod.evaluate();
  const store = cache.get('js/engine/store.js').namespace;
  const util = cache.get('js/engine/util.js').namespace;
  const runner = runnerMod.namespace;
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/sheets/R0001-A.json'), 'utf8'));
  const rosterText = 'Ana:g,Ben,Kai,Lee,Max,Sam T.,Zoe:g';
  store.saveProfile({ name: 'Testname', packet: '2026-11-30-a' });
  store.takeLinkRoster(rosterText, util.hash(rosterText));
  store.saveSettings({ hover: false });
  const marks = Object.fromEntries(['me', ...Array.from({ length: 7 }, (_, k) => String(k))].map(k => [k, 'present']));
  const flush = async () => { for (let k = 0; k < 100; k++) await Promise.resolve(); };
  const wait = async pred => { for (let k = 0; k < 150; k++) { if (pred()) return; await flush(); } throw Error('Harness transition timed out'); };
  const pick = async kind => {
    await wait(() => pendingPick);
    const t = pendingPick.targets.find(t => kind === 'help' ? t.t === 'help' : kind === 'right' ? t.t?.correct : kind === 'wrong' ? t.t && t.t !== 'help' && !t.t.correct : t.t?.c?.text === kind || t.t?.mk === kind);
    assert(t, 'target exists: ' + kind); pendingPick.pick(t); await flush();
  };
  const fix = async (index = 0) => {
    runner.holdRun(true);
    const open = runner.nowOpen();
    const tool = morning.teacher(open.item, open.sheet)[0]; assert(tool, 'Fix a mark is available');
    const dlg = tool.open(() => runner.holdRun(false));
    const changes = dlg.querySelectorAll('.fixm-btn').filter(n => n.tagName === 'BUTTON');
    changes[index].click(); dlg.querySelector('.fixm-done').click(); await flush();
  };
  const startCount = () => {
    store.rollWrite(raw.id, marks, false);
    const prepared = morning.prepare(raw, { day: 'Mon' });
    const sheet = { ...prepared, parts: prepared.parts.slice(0, 1), items: prepared.items.filter(i => i.part === 0), stopBetweenParts: false };
    const done = runner.runSheet(sheet, { noPractice: true });
    return { done, item: sheet.items[0], sheet };
  };
  return { store, morning, morningModule: morningMod.namespace, runner, util, raw, marks, node, localStorage, sessionStorage,
    flush, wait, pick, fix, startCount, get pending() { return pendingPick; }, sayEvents,
    blockSpeech(text) {
      let resolve; const promise = new Promise(r => { resolve = r; });
      speechGate = { text, promise, resolve }; return speechGate;
    } };
}

// Pure storage/preparation contracts using actual exported production functions.
{
  const w = await world(), { store: s, morning: m, raw } = w;
  const invalid = [['eight names', 'Ana,Ben,Kai,Lee,Max,Sam,Zoe,Pat', 'count'],
    ['duplicates', 'Ana,Ben,Kai,Lee,Max,Sam,ana', 'same'],
    ['eleven characters', 'Ana,Ben,Kai,Lee,Max,Sam,Abcdefghijk', 'long']];
  for (const [label, text, reason] of invalid) record('reject ' + label, reason, s.parseRoster(text).refused, s.parseRoster(text).refused === reason);
  for (const [day, id] of [['Mon','R0001-A'], ['Tue','R0001-B'], ['Wed','R0001-A'], ['Thu','R0001-B'], ['Fri','R0001-A']]) {
    const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/sheets/' + id + '.json'), 'utf8'));
    for (const roster of [s.roster().mates, []]) {
      const p = m.prepare(r, { day, roster });
      const att = p.parts.some(x => x.screen === 'attendance');
      const sched = p.parts.some(x => x.screen === 'schedule');
      const ok = att === !!roster.length && sched === (day !== 'Wed') && (day === 'Wed' || p.morning.schedule.day.startsWith(day));
      record(day + (roster.length ? ' with roster' : ' without roster') + ' preparation', 'correct attendance and schedule', { att, sched, scheduleDay: p.morning.schedule?.day }, ok);
    }
  }
  s.rollWrite(raw.id, { me: 'present', 0: 'absent' }, false);
  const before = m.prepare(raw, { day: 'Mon' });
  record('resume marked people', 'first remaining classmate is index 1', before.items[0].who, before.items[0].who === 1);
  s.rollWrite(raw.id, {}, true);
  record('completed attendance omitted on same day', false, m.prepare(raw, { day: 'Mon' }).parts.some(p => p.screen === 'attendance'), !m.prepare(raw, { day: 'Mon' }).parts.some(p => p.screen === 'attendance'));
  s.saveSettings({ rollFresh: true });
  record('Start fresh restores attendance', true, m.prepare(raw, { day: 'Mon', fresh: true }).items[0].who === 'me', m.prepare(raw, { day: 'Mon', fresh: true }).items[0].who === 'me');
}
{
  const w = await world();
  w.store.rollWrite(w.raw.id, { me: 'present', 0: 'absent' }, false);
  const changed = w.store.roster().mates.map(p => ({ ...p, name: p.name === 'Ana' ? 'Zara' : p.name }));
  w.store.saveRoster(changed);
  const prepared = w.morning.prepare(w.raw, { day: 'Mon', fresh: true });
  const actual = { newFirst: prepared.morning.attendance.mates[0].name, oldMarkOnNewFirst: w.store.rollRead(w.raw.id).marks['0'], firstAsked: prepared.items[0].who };
  record('roster replacement must not transfer an absent mark to another person', 'no inherited marks; ask the current people', actual, actual.oldMarkOnNewFirst == null);
}
{
  const w = await world();
  w.store.rollWrite(w.raw.id, w.marks, false);
  w.store.saveRoster(w.store.roster().mates.slice(0, 6));
  const p = w.morning.prepare(w.raw, { day: 'Mon', fresh: true });
  const actual = { people: p.morning.attendance.mates.length + 1, retainedMarks: Object.keys(w.store.rollRead(w.raw.id).marks).length, firstItem: p.items[0].kind };
  const asked = [];
  if (p.items[0].count) await w.morning.run({ sheet: p, practice: false, ask: spec => { asked.push(spec); }, stage: w.node('stage') }, p.items[0]);
  actual.countAskCalls = asked.length;
  record('roster shrink must not silently omit attendance count', 'new roster is re-marked, or count is asked after all current people are marked', actual, actual.retainedMarks === 0 || actual.countAskCalls > 0);
}
{
  const w = await world();
  w.store.rollWrite(w.raw.id, {}, true);
  w.store.saveProfile({ name: 'Another' });
  const p = w.morning.prepare(w.raw, { day: 'Mon', fresh: true });
  const hasAttendance = p.parts.some(x => x.screen === 'attendance');
  record('a second student must not inherit completed attendance', true, hasAttendance, hasAttendance);
}
{
  const w = await world(), p = w.morning.prepare(w.raw, { day: 'Mon' });
  const sheet = { ...p, parts: p.parts.slice(0, 1), items: p.items.filter(i => i.part === 0), stopBetweenParts: false };
  const done = w.runner.runSheet(sheet, { noPractice: true });
  await w.pick('right'); await w.pick('absent'); await w.wait(() => w.pending);
  w.store.saveRoster(w.store.roster().mates.map(p => ({ ...p, name: p.name === 'Ana' ? 'Zara' : p.name })));
  await w.pick('present'); await w.wait(() => w.pending);
  w.runner.stopRun(); await done;
  const next = w.morning.prepare(w.raw, { day: 'Mon', fresh: true });
  const actual = { firstAsked: next.items[0].who, validStoredMarks: Object.keys(w.store.rollRead(w.raw.id).marks).length };
  record('an old open sheet must not write marks onto the edited roster', { firstAsked: 'me', validStoredMarks: 0 }, actual,
    actual.firstAsked === 'me' && actual.validStoredMarks === 0);
}
{
  const w = await world();
  const countItem = w.raw.items.find(i => i.count);
  const speech = w.blockSpeech(countItem.ask);
  const { done } = w.startCount();
  await w.wait(() => speech.entered);
  await w.fix(0); speech.resolve();
  await w.wait(() => w.pending);
  const right = w.pending.targets.find(t => t.t?.correct).t.c.text;
  record('Fix during count question speech must rebuild answer', '7', right, right === '7');
  await w.pick('right'); await done;
}
{
  const w = await world(), { done } = w.startCount();
  await w.pick('help'); await w.wait(() => w.pending);
  await w.fix(0); await w.wait(() => w.pending);
  await w.pick('right'); await done;
  const s = w.store.sessions().at(-1);
  record('Help then Fix must remain with help', { first: 0, helped: 1 }, { first: s.first, helped: s.helped }, s.first === 0 && s.helped === 1);
}
{
  const w = await world(), { done } = w.startCount();
  await w.pick('wrong'); await w.pick('wrong'); await w.wait(() => w.pending);
  await w.fix(0); await w.wait(() => w.pending);
  await w.pick('right'); await done;
  const s = w.store.sessions().at(-1);
  record('two misses then Fix must remain shown', { fixed: 0, shown: 1 }, { fixed: s.fixed, shown: s.shown }, s.fixed === 0 && s.shown === 1);
}
{
  const w = await world(), { done } = w.startCount();
  await w.pick('wrong'); await w.wait(() => w.pending);
  await w.fix(0); await w.wait(() => w.pending);
  w.runner.stopRun(); await done;
  const s = w.store.sessions().at(-1);
  record('miss then Fix then Home must preserve the attempted response', 'one skipped response with the missed pick', s ? { skipped: s.skipped, missed: s.missed, asks: s.asks } : { sessions: 0 }, !!s && s.skipped === 1 && s.missed.length === 1);
}
{
  const w = await world(), prepared = w.morning.prepare(w.raw, { day: 'Mon' });
  const sheet = { ...prepared, parts: prepared.parts.slice(0, 1), items: prepared.items.filter(i => i.part === 0), stopBetweenParts: false };
  const done = w.runner.runSheet(sheet, { noPractice: true });
  for (let i = 0; i < 8; i++) await w.pick('right');
  await w.wait(() => w.pending);
  const before = w.store.sessions().length;
  record('neutral attendance marks are not score rows', 0, before, before === 0);
  await w.pick('right'); await done;
  const s = w.store.sessions().at(-1);
  const text = JSON.stringify(s), names = ['Ana', 'Ben', 'Kai', 'Lee', 'Max', 'Sam T.', 'Zoe'];
  const actual = { answered: s.answered, picks: s.asks.map(a => a.picks), marksKept: w.store.rollRead(w.raw.id).marks,
    hasClassmateNames: names.some(n => new RegExp('\\b' + n.replace('.', '\\.') + '\\b').test(text)) };
  record('score record excludes classmates and attendance marks', 'one generic count response; empty saved marks', actual,
    s.answered === 1 && s.asks.length === 1 && s.asks[0].picks[0] === 'a number' && !actual.hasClassmateNames && !Object.keys(actual.marksKept).length);
  const csv = w.store.toCSV(), shared = await w.store.shareLink(), url = new URL(shared.link), payload = await w.store.readShare(url.hash.slice('#scores='.length));
  const exports = csv + JSON.stringify(payload);
  const leaked = names.filter(n => new RegExp('\\b' + n.replace('.', '\\.') + '\\b').test(exports));
  record('CSV and decoded score link exclude roster names and marks', { leaked: [], search: '', marks: false },
    { leaked, search: url.search, marks: /"(?:marks|mates|roster)"/.test(JSON.stringify(payload)) },
    leaked.length === 0 && url.search === '' && !/"(?:marks|mates|roster)"/.test(JSON.stringify(payload)));
}
{
  const w = await world(), prepared = w.morning.prepare(w.raw, { day: 'Mon' });
  const sheet = { ...prepared, parts: prepared.parts.slice(0, 1), items: prepared.items.filter(i => i.part === 0), stopBetweenParts: false };
  const done = w.runner.runSheet(sheet, { noPractice: true });
  await w.pick('right'); await w.pick('help'); await w.pick('right'); await w.wait(() => w.pending);
  await w.fix(1);
  for (let i = 0; i < 6; i++) await w.pick('right');
  await w.wait(() => w.pending);
  const right = w.pending.targets.find(t => t.t?.correct).t.c.text;
  record('Fix before count is incorporated into first count', '7', right, right === '7');
  const feedback = w.blockSpeech(null);
  await w.pick('right'); await w.wait(() => feedback.entered);
  const before = JSON.stringify(w.store.sessions());
  await w.fix(1);
  const after = JSON.stringify(w.store.sessions());
  record('Fix after answered count leaves score and completion intact', 'unchanged score; no stored marks',
    { scoreUnchanged: before === after, roll: w.store.rollRead(w.raw.id) }, before === after && w.store.rollRead(w.raw.id).done);
  feedback.resolve(); await done;
  const s = w.store.sessions().at(-1);
  record('Help on neutral mark does not penalize independent count', { first: 1, helped: 0 }, { first: s.first, helped: s.helped }, s.first === 1 && s.helped === 0);
}

console.log(JSON.stringify({ total: results.length, passed: results.filter(r => r.pass).length, reproducedBugs: results.filter(r => !r.pass).length }));
if (results.some(r => !r.pass)) { console.log('FAIL: the attendance logic'); process.exit(1); }
