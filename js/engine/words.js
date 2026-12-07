/* Numbers, money and clock times as spoken words. The voice says these; the screen shows the digits.
   No page access, so the voice-line tool (Node) can load this file. */

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/* 15 -> "fifteen", 120 -> "one hundred twenty" */
export function num(n) {
  n = Math.round(+n);
  if (n < 0) return 'minus ' + num(-n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + num(n % 100) : '');
  return String(n);
}

/* 15 -> "fifteen dollars" */
export function money(n) { return num(n) + (+n === 1 ? ' dollar' : ' dollars'); }

/* "8:30" -> "eight thirty", "9:00" -> "nine o'clock", "9:05" -> "nine oh five" */
export function clock(t) {
  const [h, m] = String(t).split(':').map(Number);
  if (!m) return num(h) + " o'clock";
  return num(h) + ' ' + (m < 10 ? 'oh ' + num(m) : num(m));
}

/* "5s" for the screen, "fives" for the voice */
export function step(n) { return { 1: 'ones', 2: 'twos', 5: 'fives', 10: 'tens', 20: 'twenties', 25: 'twenty-fives', 100: 'hundreds' }[n] || num(n) + 's'; }

/* minutes on a clock line: "8:30" -> 510 (afternoon times before 7 count as PM, so a school day stays in order) */
export function minutes(t) {
  let [h, m] = String(t).split(':').map(Number);
  if (h < 7) h += 12;
  return h * 60 + (m || 0);
}

/* the same line, ready for a voice: "$15" -> "fifteen dollars", "8:30" -> "eight thirty", "5 + 3 =" -> "five plus three equals" */
export function speakable(text) {
  return String(text)
    .replace(/\$(\d+)/g, (_, n) => money(n))
    .replace(/\b(\d{1,2}:\d{2})\b/g, m => clock(m))
    .replace(/\b(\d+)s\b/g, (_, n) => step(+n))
    .replace(/(\d+)\s*\+\s*(\d+)\s*=\s*(\d+)?/g, (_, a, b, c) => num(a) + ' plus ' + num(b) + ' equals' + (c ? ' ' + num(c) : ''))
    .replace(/\+\s*(\d+)\s+minutes/g, (_, n) => 'plus ' + num(n) + ' minutes')
    .replace(/\bPE\b/g, 'P E')
    .replace(/(\d+)\s*°F?/g, (_, n) => n + ' degrees')
    .replace(/\b\d+\b/g, n => num(n))
    .replace(/\s+/g, ' ').trim();
}
