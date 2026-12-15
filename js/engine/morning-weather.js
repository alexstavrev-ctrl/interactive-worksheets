/* Only date-matched daytime highs may appear as real weather. Keep today's high after the API removes it. */
import { dateKey, schoolDays } from './morning-date.js';
export function weatherWord(text) {
  if (/rain|showers|drizzle|thunder/i.test(text)) return 'rainy';
  if (/wind|breezy|gusty/i.test(text)) return 'windy';
  if (/cloudy|overcast|fog|partly/i.test(text)) return 'cloudy';
  if (/sunny|clear/i.test(text)) return 'sunny';
  return 'cloudy';
}
export async function loadWeather({ date, fetcher = globalThis.fetch, storage, timeout = 4000 } = {}) {
  const dates = schoolDays(date).map(dateKey), key = 'iw1.weather';
  let cache = {};
  try { storage ??= globalThis.localStorage; cache = JSON.parse(storage.getItem(key) || '{}'); if (!cache || typeof cache !== 'object') cache = {}; } catch { cache = {}; }
  const controller = new AbortController(); let timer;
  try {
    const work = async () => {
      const get = async url => { const r = await fetcher(url, { signal: controller.signal }); if (!r.ok) throw new Error('weather unavailable'); return r.json(); };
      const point = await get('https://api.weather.gov/points/33.9172,-118.0120');
      const url = point.properties.forecast;
      if (!/^https:\/\/api\.weather\.gov\//.test(url)) throw new Error('invalid forecast URL');
      const forecast = await get(url), fresh = {};
      for (const p of forecast.properties.periods) {
        const day = String(p.startTime).slice(0, 10);
        if (!p.isDaytime || !dates.includes(day) || !Number.isFinite(p.temperature) || !['F', 'C'].includes(p.temperatureUnit) || typeof p.shortForecast !== 'string') continue;
        const temp = p.temperatureUnit === 'C' ? Math.round(p.temperature * 9 / 5 + 32) : p.temperature;
        fresh[day] = { date: day, temp, weather: weatherWord(p.shortForecast) };
      }
      return fresh;
    };
    const fresh = await Promise.race([work(), new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('weather timeout')); }, timeout); })]);
    cache = { ...cache, ...fresh };
  } catch { /* Cached entries are still useful only for their exact dates. */ }
  finally { clearTimeout(timer); }
  const kept = Object.fromEntries(dates.filter(d => cache[d] && Number.isFinite(cache[d].temp) && ['rainy','windy','cloudy','sunny'].includes(cache[d].weather) && cache[d].date === d).map(d => [d, cache[d]]));
  try { storage?.setItem(key, JSON.stringify(kept)); } catch { /* A private browser can still use this run's forecast. */ }
  return { weather: dates.map(d => kept[d]).filter(Boolean) };
}
