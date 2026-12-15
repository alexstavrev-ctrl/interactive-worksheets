/* Resolve the date/weather markers without changing the template's goal practice or its drawing. */
import { schoolDate, schoolDays, dateKey, monthDate, weekdays } from '../engine/morning-date.js';
export function todayData(sheet, options, orderPlan) {
  const date = schoolDate(options.date), d = date.getDate(), wd = date.getDay();
  const days = schoolDays(date), supplied = options.weather || [];
  const forecast = days.map(day => {
    const f = supplied.find(f => f.date === dateKey(day));
    return f && Number.isFinite(f.temp) && ['rainy','windy','cloudy','sunny'].includes(f.weather)
      ? { ...f, day: weekdays[day.getDay()].slice(0,3), picture: 'weather-' + f.weather } : null;
  });
  const complete = forecast.every(Boolean), today = forecast[0];
  const month = { name: date.toLocaleDateString('en-US',{month:'long',year:'numeric'}), start: new Date(date.getFullYear(),date.getMonth(),1).getDay(), days: new Date(date.getFullYear(),date.getMonth()+1,0).getDate(), today: d };
  const m = { ...sheet.morning, month, today: weekdays[wd].slice(0,3), forecast: complete ? forecast : [], week: `This week: ${monthDate(days[0])} – ${monthDate(days[4])}`, forecastSource: 'weather.gov' };
  const add = n => { const v = new Date(date); v.setDate(d+n); return monthDate(v); };
  const cards = values => values.map(text => ({text:String(text)}));
  const items = sheet.items.flatMap(original => {
    const i = { ...original }, mode = i.dynamic;
    if (!mode) return [i];
    if (mode === 'weekday') Object.assign(i,{ ask:`Today is ${monthDate(date)}. What day of the week is it?`, choices:cards([-1,0,1].map(n=>weekdays[(wd+n+7)%7])), answer:weekdays[wd], way:`Find the ${d} on the calendar. Look up to the top of its column.`, point:'date:'+d });
    if (mode === 'neighbor') {
      const back = d === month.days;
      Object.assign(i,{ ask:back ? "What was yesterday's date? Find it on the calendar." : "What is tomorrow's date? Find it on the calendar.", answer:String(d+(back?-1:1)), way:`Today is ${d}. ${back?'Yesterday is the previous':'Tomorrow is the next'} box: ${d+(back?-1:1)}.`, point:'date:'+d });
    }
    if (mode === 'offset') {
      const n=sheet.form==='A'?3:7, sign=d+n>month.days?-1:1;
      Object.assign(i,{ask:`What is the date ${n===3?'3 days':'1 week'} ${sign<0?'before':'after'} today?`, answer:add(sign*n), choices:cards((n===3?[2,3,4]:[1,7,14]).map(x=>add(sign*x))), point:'date:'+d,
        way:n===3?`Start at ${d}. Count 3 days: ${[1,2,3].map(x=>d+sign*x).join(', ')}.`:`One week is 7 days. Go ${sign<0?'up':'down'} one row: ${sign<0?'above':'under'} ${d} is ${d+sign*7}.` });
    }
    if (mode === 'weather') {
      if (!complete) return [];
      const words=['cloudy','rainy','sunny','windy']; const choices=words.filter(w=>w!==today.weather).slice(0,2).concat(today.weather);
      Object.assign(i,{choices:choices.map(text=>({text,picture:'weather-'+text})),answer:today.weather,way:`Today is ${weekdays[wd]}. Look at ${weekdays[wd]}.`,point:'day:'+m.today});
    }
    if (mode === 'high') {
      if (!complete) return [];
      const f=forecast[i.forecastIndex], name=weekdays[days[i.forecastIndex].getDay()];
      const temps=[f.temp]; for(const t of [...forecast.map(x=>x.temp),f.temp-2,f.temp+2,f.temp-4,f.temp+4]) if(temps.length<3&&!temps.includes(t)) temps.push(t);
      Object.assign(i,{ask:`How warm will it be on ${name}?`,choices:cards(temps.sort((a,b)=>a-b).map(t=>t+'°')),answer:f.temp+'°',way:`Find ${name}. Read its number.`,point:'day:'+f.day});
    }
    if (mode === 'unique-high') {
      if (!complete) return [];
      const f=forecast.slice(1).find(f=>forecast.filter(x=>x.temp===f.temp).length===1); if(!f) return [];
      Object.assign(i,{ask:`Which day will be ${f.temp}°?`,answer:f.day,way:`Read the number on each day. Find ${f.temp}.`});
    }
    if (mode === 'order') {
      if (!complete) return [];
      const plan=orderPlan(forecast), slot=plan.findIndex(p=>p.asked); if(slot<0) return [];
      Object.assign(i,{slot,answer:plan[slot].temp,way:`Find the smallest number left. It is ${plan[slot].temp}.`});
    }
    if (mode === 'clothes') {
      // Without today's high, keep the guided card as an explicitly hypothetical clothing question.
      const weather=today?.weather || 'sunny', warmth=today?(today.temp>=65?'warm':today.temp>=55?'cool':'cold'):'warm';
      Object.assign(i,{ask:`${today?'It is':'Pretend it is'} ${weather} and ${warmth}${today?' today':''}. What do you wear?`,answer:weather==='rainy'?'rain boots':warmth==='cold'?'coat':'T-shirt',way:weather==='rainy'?'It is rainy. Wear rain boots.':warmth==='cold'?'It is cold. Wear a coat.':`It is ${warmth}. There is no rain${today?' today':''}.`});
    }
    return [i];
  });
  return { ...sheet, morning:m, items, day:weekdays[wd], strand:month.name };
}
