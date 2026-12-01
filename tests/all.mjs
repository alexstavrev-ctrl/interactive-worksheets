/* Plays every sheet with the test robot, every way a student can answer, and checks the score record each time.

     node tests/all.mjs                       all sheets, click and hover, every plan, iPad size
     node tests/all.mjs --sheets M0121-G,E0063-D --hows click --plans right,wrong2 --sizes 1366x1024,1024x768
     node tests/all.mjs --quick               one pass per sheet (click, right) plus one hover pass: the smoke test

   What must be true:
     right    every scored response is a first-try star (100%)
     wrong1   no stars; every response is "fixed"
     wrong2   no stars; every answer had to be shown
     help     no stars; every response is "with help"
     mash     (random picks) the sheet still ends, with no page errors
   and in every run: no page error, the sheet finishes, and every line the page said is in voice/lines.json.

   It starts its own web server on a free port unless --base is given. */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { speakable } from '../js/engine/words.js';
import { hash, tidy } from '../js/engine/util.js';
import { allPhrases } from '../js/engine/phrases.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const quickRun = !!arg('quick', false);
const packetSheets = fs.readdirSync(path.join(root, 'content', 'sheets')).filter(f => f.endsWith('.json')).map(f => f.replace('.json', '')).sort();
const sheets = String(arg('sheets', packetSheets.join(','))).split(',');
const hows = String(arg('hows', 'click,hover')).split(',');
const plans = String(arg('plans', 'right,wrong1,wrong2,help,mash')).split(',');
const sizes = String(arg('sizes', '1366x1024')).split(',');
const jobsMax = +arg('jobs', 4);

/* a tiny static file server, so the test does not depend on anything else running */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const file = path.join(root, path.normalize(p));
      if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(data);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

let base = arg('base', ''), srv = null;
if (!base) { srv = await serve(); base = 'http://127.0.0.1:' + srv.address().port; }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-said-'));
const jobs = [];
if (quickRun) {
  sheets.forEach((s, k) => { jobs.push({ sheet: s, how: 'click', plan: 'right', size: sizes[0] }); if (k % 3 === 0) jobs.push({ sheet: s, how: 'hover', plan: 'wrong1', size: sizes[0] }); });
} else {
  for (const size of sizes) for (const sheet of sheets) for (const how of hows) for (const plan of plans) jobs.push({ sheet, how, plan, size });
}

function runOne(job, n) {
  return new Promise(resolve => {
    const saidFile = path.join(tmp, n + '.json');
    const a = ['tests/robot.mjs', '--sheet', job.sheet, '--how', job.how, '--plan', job.plan, '--size', job.size, '--base', base, '--quiet', '--said', saidFile, '--max', '300'];
    const c = spawn(process.execPath, a, { cwd: root });
    let out = '', err = '';
    c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { err += d; });
    c.on('close', code => {
      let r = null; try { r = JSON.parse(out.trim().split('\n').pop()); } catch (e) { /* crashed */ }
      let said = []; try { said = JSON.parse(fs.readFileSync(saidFile, 'utf8')); } catch (e) { /* none */ }
      resolve({ job, code, r, said, err: err.trim().split('\n').slice(-3).join(' | ') });
    });
  });
}

function judge(job, r) {
  const bad = [];
  if (!r) return ['the robot crashed'];
  if (!r.finished) bad.push('did not finish');
  if (r.errors && r.errors.length) bad.push('page errors: ' + r.errors.slice(0, 3).join(' ; '));
  const [first, scored] = String(r.score).split('/').map(Number);
  if (!(scored > 0)) bad.push('nothing was scored');
  if (job.plan === 'right' && (first !== scored || r.fixed || r.shown || r.helped)) bad.push('expected ' + scored + '/' + scored + ' first try, got ' + r.score + ' (fixed ' + r.fixed + ', shown ' + r.shown + ', helped ' + r.helped + ')');
  if (job.plan === 'wrong1' && (first !== 0 || r.fixed !== scored)) bad.push('expected every response fixed, got first ' + first + ', fixed ' + r.fixed + ', shown ' + r.shown + ' of ' + scored);
  if (job.plan === 'wrong2' && (first !== 0 || r.shown !== scored)) bad.push('expected every answer shown, got first ' + first + ', fixed ' + r.fixed + ', shown ' + r.shown + ' of ' + scored);
  if (job.plan === 'help' && (first !== 0 || r.helped !== scored)) bad.push('expected every response with help, got first ' + first + ', helped ' + r.helped + ' of ' + scored);
  if (job.how === 'hover' && r.clicks) bad.push('hover run used ' + r.clicks + ' click(s)');
  if (job.how === 'click' && r.holds) bad.push('click run used ' + r.holds + ' hold(s)');
  return bad;
}

let lineIds = null;
try { lineIds = new Set(JSON.parse(fs.readFileSync(path.join(root, 'voice', 'lines.json'), 'utf8')).lines.map(l => l.id)); } catch (e) { /* no list yet */ }
/* the engine's own lines are in the list by rule (tools/voice_lines.mjs takes every one from js/engine/phrases.js),
   so a new engine line does not fail the robot before the list is made again; "voice_lines.mjs --check" asks for that */
if (lineIds) for (const t of allPhrases()) lineIds.add(hash(speakable(tidy(t)).toLowerCase()));

const results = [], unsaid = new Map();
let next = 0, failed = 0;
async function worker() {
  while (next < jobs.length) {
    const n = next++, res = await runOne(jobs[n], n);
    const bad = judge(res.job, res.r);
    if (lineIds) for (const t of res.said) { const id = hash(speakable(tidy(t)).toLowerCase()); if (!lineIds.has(id)) unsaid.set(t, res.job.sheet); }
    if (bad.length) failed++;
    const j = res.job, r = res.r || {};
    console.log((bad.length ? 'FAIL ' : 'ok   ') + j.sheet.padEnd(8) + ' ' + j.how.padEnd(5) + ' ' + j.plan.padEnd(6) + ' ' + j.size.padEnd(9) + ' ' + String(r.score || '-').padEnd(6) +
      ' fixed ' + (r.fixed ?? '-') + ' shown ' + (r.shown ?? '-') + ' help ' + (r.helped ?? '-') + ' practice ' + (r.practiced ?? '-') + ' ' + Math.round((r.ms || 0) / 1000) + 's' +
      (bad.length ? '\n       ' + bad.join('\n       ') + (res.err ? '\n       ' + res.err : '') : ''));
    results.push(res);
  }
}
await Promise.all(Array.from({ length: Math.min(jobsMax, jobs.length) }, worker));

if (unsaid.size) {
  failed++;
  console.log('\nFAIL lines the page said that are not in voice/lines.json (add them to the sheet type\'s lines(item), then run node tools/voice_lines.mjs):');
  for (const [t, s] of unsaid) console.log('       ' + s + ': "' + t + '"');
} else if (!lineIds) { console.log('\n(no voice/lines.json yet: said lines were not checked)'); }
console.log('\n' + (failed ? 'RESULT: FAIL (' + failed + ' problem' + (failed === 1 ? '' : 's') + ')' : 'RESULT: PASS') + '  ' + jobs.length + ' runs');
fs.rmSync(tmp, { recursive: true, force: true });
if (srv) srv.close();
process.exit(failed ? 1 : 0);
