import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RULES } from '../tools/check_content.mjs';
const sheet = JSON.parse(fs.readFileSync('content/sheets/E0106-A.json'));
const errors = item => { const out = []; RULES['find-sentence'](item, x => out.push(x)); return out; };
for (const item of sheet.items) {
  assert.deepEqual(errors(item), []);
  assert.ok(errors({...item, wh:'which'}).some(x=>x.includes('wh')));
  assert.ok(errors({...item, question:'Where is the object?'}).some(x=>x.includes('does not start')));
  assert.ok(errors({...item, answer:99}).some(x=>x.includes('number of a sentence')));
  assert.ok(errors({...item, finish:{...item.finish,answer:'absent'}}).some(x=>x.includes('not among')));
}
for (const wh of ['where','when']) {
  const item = {...sheet.items[0],wh,question:wh+' is it?'};
  assert.deepEqual(errors(item), []);
}
console.log('PASS: five WH items, rejected invalid words/questions/answers/banks, legacy where/when preserved');
