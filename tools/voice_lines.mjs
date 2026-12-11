/* The list of every line the app can say: the engine's own lines, each sheet's directions, and every line a sheet
   type says for each problem (its lines(item)). The voice recorder (tools/voice_build.py) reads this list.

     node tools/voice_lines.mjs            writes voice/lines.json
     node tools/voice_lines.mjs --check    fails when voice/lines.json is out of date, or when voice/clips.json has a
                                           clip that no line uses; says how many lines have no clip yet
     node tools/voice_lines.mjs --check --need-clips     also fails when a line has no clip

   A line's id is the hash of what the voice says (digits as words, lower case), the same id js/engine/speech.js
   makes when it looks for a clip. "text" is what the screen shows; "say" is what the voice reads. */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allPhrases } from '../js/engine/phrases.js';
import { speakable } from '../js/engine/words.js';
import { hash, tidy } from '../js/engine/util.js';
import { NAMES, loadTypes } from '../js/types/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VOICE = { voice: 'af_bella', speed: 0.9 };
const args = process.argv.slice(2);

export async function collect() {
  const TYPES = await loadTypes();
  const missing = NAMES.filter(n => !TYPES[n]);
  if (missing.length) throw new Error('Sheet types that did not load: ' + missing.join(', '));
  const byId = new Map(), problems = [];
  const add = (text, where) => {
    text = tidy(text == null ? '' : String(text));
    if (!text) return;
    const say = speakable(text), id = hash(say.toLowerCase());
    const have = byId.get(id);
    if (have) { if (have.say.toLowerCase() !== say.toLowerCase()) problems.push('two different lines share the id ' + id + ': "' + have.say + '" and "' + say + '"'); return; }
    if (/[^\x20-\x7e’]/.test(say)) problems.push('a line has a letter the voice may not read (' + where + '): "' + say + '"');
    byId.set(id, { id, text, say });
  };
  allPhrases().forEach(t => add(t, 'engine'));
  const dir = path.join(root, 'content', 'sheets');
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const sheet = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const type = TYPES[sheet.type];
    if (!type) { problems.push(f + ': no sheet type "' + sheet.type + '"'); continue; }
    add(sheet.directions, f);
    if (typeof type.lines !== 'function') { problems.push('sheet type ' + sheet.type + ' has no lines(item)'); continue; }
    for (const item of sheet.items) for (const t of type.lines(item, sheet) || []) add(t, f + ' problem ' + item.id);
  }
  return { lines: [...byId.values()], problems };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { lines, problems } = await collect();
  const file = path.join(root, 'voice', 'lines.json');
  const text = JSON.stringify(Object.assign({}, VOICE, { lines }), null, 1) + '\n';
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  if (!args.includes('--check')) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    console.log('voice/lines.json: ' + lines.length + ' lines, ' + lines.reduce((n, l) => n + l.say.length, 0) + ' letters');
  } else {
    let bad = 0;
    const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (now !== text) { console.error('voice/lines.json is out of date: run  node tools/voice_lines.mjs'); bad++; }
    let clips = {};
    try { clips = JSON.parse(fs.readFileSync(path.join(root, 'voice', 'clips.json'), 'utf8')).clips || {}; } catch (e) { /* no clips yet */ }
    const ids = new Set(lines.map(l => l.id));
    const stale = Object.keys(clips).filter(id => !ids.has(id));
    const none = lines.filter(l => !clips[l.id]);
    if (stale.length) { console.error(stale.length + ' clip(s) in voice/clips.json belong to no line: ' + stale.slice(0, 8).join(', ')); bad++; }
    const dir = path.join(root, 'voice', 'clips');
    const lost = Object.keys(clips).filter(id => !fs.existsSync(path.join(dir, id + '.mp3')));
    if (lost.length) { console.error(lost.length + ' clip(s) are listed in voice/clips.json but the file is missing: ' + lost.slice(0, 8).join(', ')); bad++; }
    if (none.length && args.includes('--need-clips')) { console.error(none.length + ' line(s) have no clip, for example: "' + none[0].text + '"'); bad++; }
    console.log('voice lines: ' + lines.length + ', with a clip: ' + (lines.length - none.length) + ', no clip (the device voice reads these): ' + none.length);
    process.exit(bad ? 1 : 0);
  }
}
