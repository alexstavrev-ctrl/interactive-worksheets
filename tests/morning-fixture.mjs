/* Synthetic weather for repeatable offline checks only; never imported by the app. */
import { schoolDays, dateKey } from '../js/engine/morning-date.js';
export const fixture = (date = '2026-12-07') => ({ date, weather: schoolDays(date).map((d,k)=>({date:dateKey(d),temp:[71,73,76,76,71][k],weather:'sunny'})) });
export async function mockWeather(page, date = '2026-12-07') {
  await page.route('https://api.weather.gov/**', route => route.fulfill({contentType:'application/json', body:JSON.stringify(route.request().url().includes('/points/') ? {properties:{forecast:'https://api.weather.gov/test'}} : {properties:{periods:fixture(date).weather.map(f=>({startTime:f.date+'T06:00:00-08:00',isDaytime:true,temperature:f.temp,temperatureUnit:'F',shortForecast:'Sunny'}))}})}));
}
