import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RULES } from '../tools/check_content.mjs';
const errors = i => { const e=[]; RULES['calc-story'](i,x=>e.push(x),'calculator test'); return e; };
for (const id of ['M0190-A','M0191-A','M0192-A']) {
 const s=JSON.parse(fs.readFileSync('content/sheets/'+id+'.json'));
 for (const i of s.items) {
  assert.deepEqual(errors(i),[]);
  assert.ok(errors({...i,answer:i.answer+1}).length);
  assert.ok(errors({...i,operation:i.operation==='multiply'?'divide':'multiply'}).length);
  assert.ok(errors({...i,keys:['1','0','1',...i.keys.slice(i.keys.findIndex(k=>['x','÷'].includes(k)))]}).length);
  assert.ok(errors({...i,keys:['12','x','3','=']}).length);
  assert.ok(errors({...i,things:[]}).length);
  assert.ok(errors({...i,choices:[i.answer,i.answer,i.answer]}).length);
 }
}
const div=JSON.parse(fs.readFileSync('content/sheets/M0191-A.json')).items[0];
assert.ok(errors({...div,keys:['2','1','÷','4','='],answer:5.25,things:[{...div.things[0],price:21}]}).length);
const legacy=JSON.parse(fs.readFileSync('content/sheets/M0146-B.json'));
for(const i of legacy.items) assert.deepEqual(errors(i),[]);
console.log('PASS: new operations, whole answers, bounds, one-key tokens, choices, pictured quantities; legacy addition preserved');
