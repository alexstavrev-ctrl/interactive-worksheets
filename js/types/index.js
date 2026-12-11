/* The sheet types this engine knows. A sheet's data names its type ("type": "bills-total").

   To add a type: write js/types/<name>.js (see docs/ENGINE.md), add its name to NAMES, put its styles in
   css/types/<name>.css and link that file in index.html.
   Each type is loaded on its own, so one broken type cannot stop the others. */

export const NAMES = ['grid-fill', 'bills-total', 'bills-pay', 'schedule-next', 'schedule-now', 'time-add', 'calc-story', 'find-sentence', 'morning', 'word-bank', 'say-sentence'];

export const TYPES = {};

export async function loadTypes() {
  await Promise.all(NAMES.map(async name => {
    try { const m = await import('./' + name + '.js'); TYPES[m.default.id] = m.default; }
    catch (e) { console.error('Sheet type "' + name + '" did not load:', e); }
  }));
  return TYPES;
}
