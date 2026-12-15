/* Calendar and weather regressions: local dates, truthful forecasts, and unchanged goal practice. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root = new URL(process.env.MORNING_ROOT || '../', import.meta.url);
const { default: morning, orderPlan } = await import(new URL('js/types/morning.js', root));
const raw = form => JSON.parse(fs.readFileSync(new URL(`content/sheets/R0001-${form}.json`, root)));
const dates = ['2026-12-15','2026-12-31','2027-01-01','2027-02-26','2027-02-28','2028-02-29','2027-03-31','2026-12-16'];
const short = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const full = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const key = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const md = d => d.toLocaleDateString('en-US',{month:'long',day:'numeric'});
let failed = 0, passed = 0;
function test(name, fn) { try { fn(); passed++; } catch(e) { failed++; console.error('FAIL',name,e.message); } }
for (const date of dates) for (const form of ['A','B']) for (const highs of [[71,73,76,76,71],[60,60,60,60,60],[49,55,65,70,75],null]) {
 test(`${date} ${form} ${highs}`, () => {
  const d = new Date(date+'T12:00:00'); while ([0,6].includes(d.getDay())) d.setDate(d.getDate()+1);
  const days = [], cursor = new Date(d);
  while(days.length<5) { if(![0,6].includes(cursor.getDay())) days.push(new Date(cursor)); cursor.setDate(cursor.getDate()+1); }
  const weather = highs && days.map((day,i) => ({date:key(day),temp:highs[i],weather:['rainy','windy','cloudy','sunny','sunny'][i]}));
  const s = morning.prepare(raw(form),{date,weather,roster:[]}), m=s.morning;
  assert.deepEqual(m.month,{name:d.toLocaleDateString('en-US',{month:'long',year:'numeric'}),start:new Date(d.getFullYear(),d.getMonth(),1).getDay(),days:new Date(d.getFullYear(),d.getMonth()+1,0).getDate(),today:d.getDate()});
  assert.equal(m.today,short[d.getDay()]); assert.equal(s.day,full[d.getDay()]); assert.equal(s.strand,m.month.name);
  const on = screen => s.items.filter(i=>s.parts[i.part].screen===screen);
  const cal=on('calendar'); assert.equal(cal.length,3); assert.equal(cal[0].answer,s.day); assert.equal(cal[0].point,'date:'+d.getDate());
  assert.deepEqual(cal[0].choices.map(x=>x.text),[-1,0,1].map(n=>full[(d.getDay()+n+7)%7]));
  const sign=d.getDate()===m.month.days?-1:1; assert.equal(cal[1].answer,String(d.getDate()+sign));
  assert.equal(cal[1].ask.includes('yesterday'),sign===-1);
  const step=form==='A'?3:7, dir=d.getDate()+step>m.month.days?-1:1, target=new Date(d); target.setDate(target.getDate()+dir*step);
  assert.equal(cal[2].answer,md(target)); assert.equal(cal[2].ask.includes('before'),dir===-1);
  for(const i of s.items) if(i.choices) assert.equal(i.choices.filter(c=>c.text===i.answer).length,1,i.ask);
  assert.equal(s.parts.some(p=>p.screen==='report'),!!weather);
  if(weather) {
   assert.deepEqual(m.forecast.map(x=>x.date),days.map(key)); assert.equal(m.week,`This week: ${md(days[0])} – ${md(days[4])}`);
   const report=on('report'); assert.equal(report[0].answer,'rainy');
   for(const i of report.filter(x=>x.ask.startsWith('How warm'))) { const f=m.forecast.find(x=>'day:'+x.day===i.point); assert.notEqual(f.date,key(d)); assert.equal(i.answer,f.temp+'°'); assert.equal(new Set(i.choices.map(x=>x.text)).size,3); }
   for(const i of report.filter(x=>x.kind==='order')) { const p=orderPlan(m.forecast)[i.slot]; assert.ok(p.asked); assert.equal(i.answer,p.temp); }
   const unique=report.find(x=>x.ask.startsWith('Which day will')); if(unique) assert.equal(m.forecast.filter(x=>x.temp===Number(unique.ask.match(/(-?\d+)°/)[1])).length,1);
   if(form==='A') assert.equal(on('thermometer')[0].answer,'rain boots');
  }
  const original=raw(form); for(const i of s.items.filter(i=>i.practises==='skip-count'||i.practises==='schedule')) { const old=original.items.find(x=>x.id===i.id); assert.deepEqual({...i,part:old.part},old); }
 });
}
// A missing loader on the old snapshot is a failing regression, not a skipped test.
async function asyncTest(name, fn) { try { await fn(); passed++; } catch(e) { failed++; console.error('FAIL',name,e.message); } }
await asyncTest('weather mapping, daytime-only cache, offline reuse and timeout', async () => {
 const { loadWeather, weatherWord } = await import(new URL('js/engine/morning-weather.js',root));
 for(const [text,want] of [['Rain and Wind','rainy'],['Breezy','windy'],['Mostly Cloudy','cloudy'],['Fog','cloudy'],['Clear','sunny'],['Snow','cloudy']]) assert.equal(weatherWord(text),want);
 const store=new Map(), storage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
 const periods=['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18'].map((date,i)=>({startTime:date+'T06:00:00-08:00',isDaytime:true,temperature:60+i,temperatureUnit:'F',shortForecast:'Rain'}));
 const fetcher=async url=>({ok:true,json:async()=>url.includes('/points/')?{properties:{forecast:'https://api.weather.gov/test'}}:{properties:{periods:[...periods,{...periods[0],isDaytime:false,temperature:20}]}}});
 const first=await loadWeather({date:'2026-12-14',fetcher,storage}); assert.equal(first.weather.length,5); assert.equal(first.weather[0].temp,60);
 const offline=async()=>{throw new Error('offline')};
 assert.deepEqual(await loadWeather({date:'2026-12-14',fetcher:offline,storage}),first);
 assert.equal((await loadWeather({date:'2027-01-01',fetcher:offline,storage})).weather.length,0);
 const start=Date.now(); assert.equal((await loadWeather({date:'2027-01-01',fetcher:()=>new Promise(()=>{}),storage,timeout:20})).weather.length,0); assert.ok(Date.now()-start<500);
 const afterDark=async url=>({ok:true,json:async()=>url.includes('/points/')?{properties:{forecast:'https://api.weather.gov/test'}}:{properties:{periods:periods.slice(1)}}});
 await loadWeather({date:'2026-12-14',fetcher,storage}); assert.deepEqual(await loadWeather({date:'2026-12-14',fetcher:afterDark,storage}),first);
});
test('all weather branches, partial forecast, unchanged template and dynamic voice', () => {
 for(const weather of ['sunny','cloudy','windy','rainy']) for(const temp of [54,55,64,65]) {
  const sheet=raw('A'), before=JSON.stringify(sheet), list=['14','15','16','17','18'].map(n=>({date:'2026-12-'+n,temp,weather}));
  const run=morning.prepare(sheet,{date:'2026-12-14',weather:list,roster:[]}); assert.equal(JSON.stringify(sheet),before);
  const clothes=run.items.find(i=>i.dynamic==='clothes'); assert.ok(clothes); assert.equal(clothes.answer,weather==='rainy'?'rain boots':temp<55?'coat':'T-shirt');
  assert.ok(clothes.ask.includes(temp>=65?'warm':temp>=55?'cool':'cold'));
  for(const i of run.items.filter(i=>i.dynamic)) { if(!['weather','order'].includes(i.dynamic)) { assert.equal(i.voice,'device'); assert.ok(!morning.lines(i).includes(i.ask)); } assert.equal(i.wayVoice,'device'); assert.ok(!morning.lines(i).includes(i.way)); }
  assert.ok(!morning.prepare(sheet,{date:'2026-12-14',weather:list.slice(0,4),roster:[]}).parts.some(p=>p.screen==='report'));
 }
 const run=morning.prepare(raw('A'),{date:'2026-12-14',roster:[]}); assert.ok(run.items.find(i=>i.dynamic==='clothes').ask.startsWith('Pretend'));
});
test('Home and startup share date hook and await weather',()=>{
 const main=fs.readFileSync(new URL('js/engine/main.js',root),'utf8');
 assert.match(main,/schoolDate\(app.q.get\('date'\)\)/); assert.match(main,/await type.load/); assert.match(main,/date: app.q.get\('date'\)/);
});
console.log(`${passed} passed; ${failed} failed`); if(failed) process.exitCode=1;
