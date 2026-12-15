/* Use local noon so parsing a test date and crossing daylight saving never shifts the school date. */
export const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dateKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const monthDate = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
export function schoolDate(value) {
  let d = value instanceof Date ? new Date(value) : new Date();
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, n] = value.split('-').map(Number), candidate = new Date(y, m - 1, n, 12);
    if (dateKey(candidate) === value) d = candidate;
  }
  if (!Number.isFinite(d.getTime())) d = new Date();
  d.setHours(12, 0, 0, 0);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
}
export function schoolDays(date) {
  const d = schoolDate(date), out = [];
  while (out.length < 5) { if (d.getDay() !== 0 && d.getDay() !== 6) out.push(new Date(d)); d.setDate(d.getDate() + 1); }
  return out;
}
