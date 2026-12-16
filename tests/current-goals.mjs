import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=id=>JSON.parse(fs.readFileSync('content/sheets/'+id+'.json'));
const warm=['M0192-A','E0108-A','E0109-A','E0110-A'];
const goals=['M0190-A','M0191-A','E0105-A','E0107-A','E0106-A'];
const packet=JSON.parse(fs.readFileSync('content/packets/2026-11-30-a.json'));
for(const id of warm){const s=read(id);assert.equal(s.warmup,true);assert.ok(s.items.every(i=>i.guided&&i.scored===false));assert.ok(s.items.length>=3&&s.items.length<=4);}
for(const id of goals){const s=read(id);assert.ok(s.items[0].guided);assert.equal(s.items.filter(i=>!i.guided&&i.scored!==false).length,4);}
for(const id of [...warm,...goals]){const s=read(id);assert.ok(s.snappy&&s.tapToOpen);assert.ok(packet.sheets.includes(id));assert.ok(!packet.hidden.includes(id));}
assert.ok(packet.hidden.includes('M0146-F'));
assert.deepEqual(read('M0190-A').items.map(i=>i.operation),Array(5).fill('multiply'));
assert.deepEqual(read('M0191-A').items.map(i=>i.operation),Array(5).fill('divide'));
assert.deepEqual(read('M0192-A').items.map(i=>i.operation),['multiply','multiply','divide','divide']);
const writing=read('E0107-A');
for(const i of writing.items){const sentence=i.frame.replace('___',i.answer);assert.match(sentence,/^[A-Z].*\.$/);assert.equal(writing.parts[i.part].bank.length,3);}
console.log('PASS: four entirely unscored warm-ups, five four-item probes, packet visibility, separate operations, completed sentences');
