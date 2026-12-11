/* What Do You Say at Mata Mart? (sheet type say-sentence): which choice fits a moment, and the name of a wrong one.
   One small module that the sheet type and the content check (tools/check_content.mjs) both use, so the answer the
   page takes and the answer the check proves are worked out by the same lines.

   A CARD (a sentence he says) is right when it is for the problem's moment and states the problem's facts: its
   thing, price and count are the problem's (a fact that is missing on both is the same).
   A SLIP CHOICE (an entry of the order slip) is right when its field's fact is the order's.

     fits(item, card)                 true when the card is the right sentence for this moment
     mistake(item, card)              the name of a wrong card: 'another moment', 'wrong item', 'wrong price',
                                      'wrong number'; null for a right card or a card with no single name
     fieldFits(item, field, choice)   true when the slip choice is the order's own entry for this field
     fieldMistake(item, field, c)     'wrong item' (the item field), 'wrong number' (the count field); null if right
     words(text)                      the word cut of the content rules 13 to 15
     cardMoments(text)                every moment whose marker a CARD's words hold (content rule 14)
     lineMoments(text)                every moment whose marker a CUSTOMER LINE holds (content rule 15) */

export const MOMENTS = ['arrive', 'leave', 'have', 'price', 'order'];
export const FACTS = ['thing', 'price', 'count'];
const FACT_NAME = { thing: 'wrong item', price: 'wrong price', count: 'wrong number' };
const FIELD_NAME = { item: 'wrong item', count: 'wrong number' };

const same = (a, b) => (a == null && b == null) || a === b;

export function fits(item, card) {
  return !!card && card.for === item.moment && FACTS.every(f => same(card[f], item[f]));
}

export function mistake(item, card) {
  if (!card || fits(item, card)) return null;
  if (card.for !== item.moment) return 'another moment';
  const off = FACTS.filter(f => !same(card[f], item[f]));
  return off.length === 1 ? FACT_NAME[off[0]] : null;
}

export function fieldFits(item, field, choice) {
  return !!choice && !!field && choice[field.fact] != null && choice[field.fact] === item[field.fact];
}

export function fieldMistake(item, field, choice) {
  if (fieldFits(item, field, choice)) return null;
  return FIELD_NAME[field && field.id] || null;
}

/* lowercase; split at spaces; strip . , ! ? at both ends of each piece; drop empty pieces. Nothing else changes:
   "you're" stays one word, "sodas" is not "soda", "$2" is one word. */
export function words(text) {
  return String(text == null ? '' : text).toLowerCase().split(' ').map(w => w.replace(/^[.,!?]+|[.,!?]+$/g, '')).filter(Boolean);
}

/* the marker of a CARD, exactly (content rule 14) */
export function cardMoments(text) {
  const t = String(text == null ? '' : text), w = words(t), out = [];
  if (w[0] === 'hi' || w[0] === 'hello' || w.some((x, k) => x === 'welcome' && w[k + 1] === 'to')) out.push('arrive');
  if (w.includes('goodbye')) out.push('leave');
  if (t.startsWith('Yes, we have ')) out.push('have');
  if (t.includes('$')) out.push('price');
  if (/^[0-9]/.test(t)) out.push('order');
  return out;
}

/* the marker of a CUSTOMER LINE, exactly (content rule 15) */
export function lineMoments(text) {
  const t = String(text == null ? '' : text), w = words(t), out = [];
  if (w.includes('hi') || w.includes('hello')) out.push('arrive');
  if (w.includes('thank') || w.includes('thanks')) out.push('leave');
  if (t.startsWith('Do you have ')) out.push('have');
  if (t.startsWith('How much ')) out.push('price');
  if (w.some(x => /^[0-9]+$/.test(x))) out.push('order');
  return out;
}
