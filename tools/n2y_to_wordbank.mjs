/* N2Y / UNIQUE PACKETS TO WORD BANK SHEETS. Turns one chapter's printed packets (the VOCAB packet and the SENTENCE
   FRAMES WITH WORD BANK packet) into the two interactive sheets of type "word-bank": a Words sheet and a Sentences
   sheet. A new chapter needs no design and no code: run this, prepare its pictures, run the checks.

     node tools/n2y_to_wordbank.mjs --frames <chapter>/frames-config.json --prefix hpp3 \
          --strand "Holiday Pen Pals 3" --unit "Holiday Pen Pals" --chapter 3 --codes N0001,N0002 --form PP3 \
          --created 2026-12-11 --interactive 2026-12-11 --together none --study off \
          --vocab-order "air show,pilot,parade,flag,grasslands,sailing,ocean,donut,cricket" \
          --pics <folder of the row drawings> --syms <folder of the small symbols> --vocab <folder of the word pictures> \
          [--override words.json] [--cue look] [--packet 2026-11-30-a] [--out content/sheets] [--no-files] [--dry]

     node tools/n2y_to_wordbank.mjs --vocab-only words.json ...      only a Words sheet, from a word list alone

   It writes the two sheet files into --out, the picture copy list into --list (where each picture comes from and the
   name it gets in assets/pictures/; by default in the system's temporary folder, never in the site, because the
   source folders' paths can be private), adds the two ids to the end of --packet, and prints a report.
   It publishes nothing and copies no picture: tools/n2y_pictures.py prepares the pictures from that list.
   --dry prints the report only. --no-files does not look for the source pictures (a test).

   INPUT (frames-config.json, the shape the print pipeline makes):
     { title, bank_sym: { word: "sym/<file>.png", ... in the order of VOCAB page 1 },
       pages: [ { bank: [words], items: [ { text: "Javan lives in the ______.", ans, pic: "pics/<file>.png",
                                            syms: { word: "sym/<file>.png" } } ] } ] }
   --vocab-order: the words in the order of VOCAB page 2 (the pictures to name). Without it: page 1 order.
   --override: { "<word>": { "ask": "What is he doing?", "frame": "He likes ___." } } for the Words sheet: its
     "This is the ___." is right only for a noun; every Words item is listed in the report for a person to confirm.

   THE RULES (every chapter comes out the same way)
   - A page of the config is a part. By default --together none scores every item in printed order.
     --together first makes the first item Do it together. Defaults: study off, snappy true, goalPct 80.
   - frame = text with its run of underscores as "___". Exactly one blank, anywhere in the line.
   - syms keys: lower case, the end marks . , ? ! taken off, the apostrophe kept and made straight ("Javan's" ->
     javan's). Picture names: lower case, apostrophes dropped, every run of other characters that is not a letter or a
     digit made "-" (air_show.png -> air-show): <prefix>-word-<word>, <prefix>-row-<file>, <prefix>-sym-<file>.
   - Words sheet: the same parts and banks; inside a part the order of --vocab-order; with --together first, its Do it together is the
     first word in that order that is not the Sentences sheet's Do it together word of the part (so every word is
     scored on at least one of the two sheets); question "What is this?", frame "This is " + the small word right
     before the blank in that word's printed frame ("the", "a", "an" or none) + "___.".
   - study: "hear" (Look first cards read their word when he taps or holds one), "silent" (shown, never read) or
     "off" (the default: no Look first screens).
   - Two words of one bank with the same first letter: the first letter does not tell them apart, so the items
     whose answer is one of them get "cue": "look" ("Look at the picture. Read each word."). --cue look gives every
     item that cue.
   - A blank at the start of the line: the sheet type writes the filled word with a capital; the data keeps the
     bank word as printed.
   It stops with a plain message, and writes nothing, when: a frame has no blank or more than one; an answer is not
   in its page's bank; a word is the answer of two items of a page; a bank has fewer than 3 or more than 5 words; a
   word is longer than 12 letters or has more than two words; a bank word has no bank_sym; a picture file is missing. */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* one rule for file names: lower case, apostrophes dropped, every other run of non letters/digits is "-" */
export const slug = s => String(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/* one rule for the words of a line that carry a small picture: lower case, end marks off, apostrophe kept and straight */
export const symKey = s => String(s).toLowerCase().replace(/’/g, "'").replace(/[.,?!]+$/g, '');
const stem = f => slug(path.basename(String(f)).replace(/\.[a-z0-9]+$/i, ''));
const BLANK = /_{2,}/g;
const LOOK = 'look';

function stop(msg) { throw new Error(msg); }

function checkWord(w, where) {
  const parts = String(w).trim().split(/\s+/);
  if (parts.length > 2) stop(where + ': "' + w + '" has more than two words');
  if (w.replace(/\s/g, '').length > 12) stop(where + ': "' + w + '" is longer than 12 letters');
}

/* the small word right before the blank ("the", "a", "an" or none), lower case */
function article(text) {
  const before = text.split(BLANK)[0].trim().split(/\s+/).pop() || '';
  const a = before.toLowerCase();
  return ['the', 'a', 'an'].includes(a) ? a : '';
}

/* the words of a bank that share a first letter with another word of the same bank */
function sharedFirst(bank) {
  const by = {};
  for (const w of bank) (by[w[0].toLowerCase()] = by[w[0].toLowerCase()] || []).push(w);
  return new Set(Object.values(by).filter(l => l.length > 1).flat());
}

function head(o, code, kind) {
  const isWords = kind === 'words';
  return {
    id: code + '-' + o.form, code, form: o.form, type: 'word-bank',
    title: o.title + (isWords ? ': Words' : ': Sentences'),
    icon: '', strand: o.strand,
    directions: isWords ? 'Look at each picture. Pick the word that tells what it is.' : 'Read each sentence. Pick a word from the Word Bank.',
    printDirections: isWords ? '' : 'Read each sentence. Pick a word from the Word Bank. Write it in the box.',
    goalLine: isWords ? 'Answer what questions with a word from the Word Bank.' : 'Finish each sentence with a word from the Word Bank.',
    goalPct: 80, snappy: true,
    use: isWords ? 'practice: what questions with a word bank' : 'sentence frames with a word bank',
    source: { packet: o.created, status: 'OFFICIAL', created: o.created, interactive: o.interactive || o.created, unit: o.unit || '', chapter: o.chapter == null ? '' : o.chapter,
      printTitle: o.title, printPacket: isWords ? 'VOCAB' : 'SENTENCE FRAMES WITH WORD BANK', maker: 'tools/n2y_to_wordbank.mjs' },
    praise: isWords ? 'You found the word.' : 'You finished the sentence.'
  };
}

/* the Words sheet, from parts [{bank, guided (the Sentences sheet's Do it together word, if any), frames: {word: printed text}}] */
function wordsSheet(o, parts, wordsPics, copies, report) {
  const s = head(o, o.codes[0], 'words');
  const study = o.study || 'off';                         // default: no Look first page (the teacher, 12/11/2026)
  if (!['hear', 'silent', 'off'].includes(study)) stop('--study must be hear, silent or off');
  if (study !== 'off') s.studyLine = 'Look first. Read each word.';
  s.study = study;
  if (o.cue === LOOK) s.cue = LOOK;
  s.parts = parts.map((p, k) => ({ label: 'Part ' + String.fromCharCode(65 + k), name: 'Words', bank: p.bank.slice(), bankShows: 'word' }));
  s.words = wordsPics;
  s.items = [];
  const order = o.vocabOrder && o.vocabOrder.length ? o.vocabOrder : Object.keys(wordsPics);
  for (const w of Object.keys(wordsPics)) if (!order.includes(w)) stop('--vocab-order does not name "' + w + '"');
  const over = o.override || {};
  parts.forEach((p, k) => {
    const L = String.fromCharCode(65 + k);
    const inPart = order.filter(w => p.bank.includes(w));
    const guide = inPart.find(w => w !== p.guided) || inPart[0];
    const list = [guide, ...inPart.filter(w => w !== guide)];
    const shared = sharedFirst(p.bank);
    if (study !== 'off') s.items.push({ id: L + 'look', kind: 'study', label: 'Look first', part: k, scored: false });
    list.forEach((w, n) => {
      const ov = over[w] || {};
      const printed = p.frames[w];
      const frame = ov.frame || ('This is ' + (printed ? (article(printed) ? article(printed) + ' ' : '') : '') + '___.');
      const ask = ov.ask || 'What is this?';
      if (!printed && !ov.frame) report.push('WARNING: "' + w + '" is in no printed frame: its Words frame is "This is ___." (check the small word)');
      const tog = o.together === 'first';                    // default: no Do it together (the teacher, 12/11/2026: "no need to start with an example")
      const it = tog ? { id: n ? L + n : L + 't', label: n ? L + n : 'Do it together', part: k } : { id: L + (n + 1), label: L + (n + 1), part: k };
      if (tog && !n) it.guided = true;
      Object.assign(it, { picture: wordsPics[w].picture, ask, frame, answer: w, wh: 'what' });
      if (shared.has(w) && s.cue !== LOOK) it.cue = LOOK;
      s.items.push(it);
      report.push('Words ' + it.id + ': ' + w + ' | ' + ask + ' | ' + frame + (it.cue ? ' | cue: look' : ''));
    });
  });
  const first = parts[0].guided && wordsPics[parts[0].guided] ? parts[0].guided : parts[0].bank[0];
  s.icon = 'pictures/' + wordsPics[first].picture;
  return s;
}

/* a chapter's frames config -> { sheets: [Words, Sentences], copies: [{name, from, kind}], report: [lines] } */
export function convert(cfg, o) {
  o = Object.assign({}, o, { title: o.title || cfg.title });
  if (!o.prefix || !/^[a-z0-9-]+$/.test(o.prefix)) stop('--prefix: lower case letters, digits and "-"');
  if (!Array.isArray(o.codes) || o.codes.length !== 2) stop('--codes: two codes, Words then Sentences');
  if (!o.form) stop('--form is missing');
  const report = [], copies = [];
  const copy = (name, from, kind) => { if (!copies.some(c => c.name === name)) copies.push({ name, from, kind }); return name; };
  const bankSym = cfg.bank_sym || {};
  if (!Array.isArray(cfg.pages) || !cfg.pages.length) stop('the config has no pages');

  /* the word pictures, in the order of VOCAB page 1 (bank_sym) */
  const wordsPics = {};
  const allBank = cfg.pages.flatMap(p => p.bank || []);
  for (const w of Object.keys(bankSym).concat(allBank)) {
    if (wordsPics[w]) continue;
    if (!bankSym[w]) stop('the bank word "' + w + '" has no picture in bank_sym');
    checkWord(w, 'bank');
    wordsPics[w] = { picture: copy(o.prefix + '-word-' + slug(w), bankSym[w], 'word') };
  }

  const s = head(o, o.codes[1], 'sentences');
  if (o.cue === LOOK) s.cue = LOOK;
  s.parts = []; s.words = {}; s.items = [];
  const parts = [];
  cfg.pages.forEach((pg, k) => {
    const L = String.fromCharCode(65 + k), where = 'page ' + (k + 1);
    const bank = (pg.bank || []).slice();
    if (bank.length < 3 || bank.length > 5) stop(where + ': a bank of ' + bank.length + ' words (3 to 5 are drawn and measured)');
    if (new Set(bank).size !== bank.length) stop(where + ': a word is twice in the bank');
    const shared = sharedFirst(bank);
    if (shared.size && o.cue !== LOOK) report.push(where + ': ' + [...shared].join(', ') + ' have the same first letter: their items use the cue "Look at the picture. Read each word."');
    s.parts.push({ label: 'Part ' + L, name: 'Sentence Frames', bank, bankShows: 'picture+word' });
    for (const w of bank) s.words[w] = wordsPics[w];
    const used = new Set(), frames = {};
    (pg.items || []).forEach((src, n) => {
      const id = o.together === 'first' ? (n ? L + n : L + 't') : L + (n + 1);
      const blanks = (String(src.text || '').match(BLANK) || []).length;
      if (blanks !== 1) stop(where + ' item ' + (n + 1) + ': "' + src.text + '" must have exactly one blank, not ' + blanks);
      if (!bank.includes(src.ans)) stop(where + ' item ' + (n + 1) + ': the answer "' + src.ans + '" is not in the bank');
      if (used.has(src.ans)) stop(where + ': "' + src.ans + '" is the answer of two items');
      used.add(src.ans);
      frames[src.ans] = src.text;
      const it = { id, label: o.together === 'first' && !n ? 'Do it together' : id, part: k };
      if (o.together === 'first' && !n) it.guided = true;
      it.picture = copy(o.prefix + '-row-' + stem(src.pic), src.pic, 'row');
      it.frame = src.text.replace(BLANK, '___').replace(/\s+/g, ' ').trim();
      const syms = {};
      for (const [word, file] of Object.entries(src.syms || {})) syms[symKey(word)] = copy(o.prefix + '-sym-' + stem(file), file, 'sym');
      if (Object.keys(syms).length) it.syms = syms;
      it.answer = src.ans;
      if (shared.has(src.ans) && o.cue !== LOOK) it.cue = LOOK;
      s.items.push(it);
    });
    for (const w of bank) if (!used.has(w)) report.push('WARNING: ' + where + ': "' + w + '" is in the bank but no frame uses it');
    parts.push({ bank, guided: (pg.items && pg.items[0] || {}).ans, frames });
  });
  s.icon = 'pictures/' + s.items[0].picture;
  const words = wordsSheet(o, parts, wordsPics, copies, report);
  return { sheets: [words, s], copies, report };
}

/* a vocabulary list with no frames packet: {title, words: [{word, sym, ask?, frame?}]} (page 1 order) ->
   the Words sheet, in parts of at most 5 words */
export function convertVocab(list, o) {
  o = Object.assign({}, o, { title: o.title || list.title, override: Object.assign({}, o.override), vocabOrder: list.order || null });
  const wordsPics = {}, copies = [], report = [];
  for (const x of list.words || []) {
    checkWord(x.word, 'word list');
    wordsPics[x.word] = { picture: o.prefix + '-word-' + slug(x.word) };
    copies.push({ name: wordsPics[x.word].picture, from: x.sym, kind: 'word' });
    if (x.ask || x.frame) o.override[x.word] = { ask: x.ask, frame: x.frame };
  }
  const ws = Object.keys(wordsPics), n = Math.ceil(ws.length / 5), parts = [];
  for (let k = 0; k < n; k++) parts.push({ bank: ws.slice(Math.round(k * ws.length / n), Math.round((k + 1) * ws.length / n)), frames: {} });
  for (const p of parts) if (p.bank.length < 3) stop('a part of fewer than 3 words: the list is too short');
  const s = wordsSheet(Object.assign({}, o, { codes: [o.codes[0], ''] }), parts, wordsPics, copies, report);
  Object.defineProperty(s, 'report', { value: report, enumerable: false });
  Object.defineProperty(s, 'pictures', { value: copies, enumerable: false });
  return s;
}

/* ---------- the command line ---------- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2);
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
  const o = {
    prefix: arg('prefix'), strand: arg('strand', ''), unit: arg('unit', ''), chapter: arg('chapter') == null ? '' : +arg('chapter'),
    codes: String(arg('codes', '')).split(',').filter(Boolean), form: arg('form'), created: arg('created'), interactive: arg('interactive'),
    study: arg('study', 'off'), together: arg('together', 'none'), cue: arg('cue', ''),
    vocabOrder: arg('vocab-order') ? String(arg('vocab-order')).split(',').map(s => s.trim()) : null,
    override: arg('override') ? JSON.parse(fs.readFileSync(arg('override'), 'utf8')) : {}
  };
  const out = path.resolve(arg('out', path.join(root, 'content', 'sheets')));
  /* the picture copy list holds the source folders' paths, which may be private: it is never written into the site */
  const listFile = path.resolve(arg('list', path.join(os.tmpdir(), 'n2y-pictures-' + (o.prefix || 'x') + '.json')));
  const dirs = { 'pics/': arg('pics'), 'sym/': arg('syms') };
  try {
    let sheets, copies, report;
    if (arg('vocab-only')) {
      const s = convertVocab(JSON.parse(fs.readFileSync(arg('vocab-only'), 'utf8')), o);
      sheets = [s]; copies = s.pictures; report = s.report;
    } else {
      const cfgFile = arg('frames');
      if (!cfgFile) stop('--frames <frames-config.json> is missing');
      ({ sheets, copies, report } = convert(JSON.parse(fs.readFileSync(cfgFile, 'utf8')), o));
    }
    /* where each picture comes from: the word pictures from --vocab (else the symbol folder), rows from --pics, symbols from --syms */
    for (const c of copies) {
      const rel = String(c.from), base = path.basename(rel);
      const dir = c.kind === 'word' ? (arg('vocab') || dirs['sym/']) : c.kind === 'row' ? dirs['pics/'] : dirs['sym/'];
      c.from = dir ? path.resolve(dir, base) : rel;
      if (!argv.includes('--no-files') && !fs.existsSync(c.from)) stop('the picture ' + c.from + ' is missing (give its folder with --pics, --syms or --vocab)');
    }
    console.log(report.join('\n'));
    if (!argv.includes('--dry')) {
      fs.mkdirSync(out, { recursive: true });
      for (const s of sheets) fs.writeFileSync(path.join(out, s.id + '.json'), JSON.stringify(s, null, 1) + '\n');
      fs.writeFileSync(listFile, JSON.stringify(copies.map(c => ({ name: c.name, kind: c.kind, from: argv.includes('--no-files') ? path.basename(c.from) : c.from })), null, 1) + '\n');
      const packet = arg('packet');
      if (packet) {
        const pf = path.join(root, 'content', 'packets', packet + '.json');
        const p = JSON.parse(fs.readFileSync(pf, 'utf8'));
        for (const s of sheets) if (!p.sheets.includes(s.id)) p.sheets.push(s.id);
        fs.writeFileSync(pf, JSON.stringify(p, null, 1) + '\n');
      }
      console.log('wrote ' + sheets.map(s => s.id + '.json').join(', ') + ' into ' + out + ', and the picture list (' + copies.length + ' pictures) into ' + listFile);
    }
  } catch (e) { console.error('STOP: ' + e.message + '\nNothing was written.'); process.exit(1); }
}
