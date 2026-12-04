/* THE POINTER THAT SHOWS THE WAY (Alex's card of 12/04/2026 "Build the pointer in 'Do it together' as drawn";
   mockup 05 of the 12/04 evaluation). In "Do it together" and in practice a pointer drawn like a mouse arrow
   glides to each thing the count names, with a small tap ring, and to the right next pick when the answers open
   (engine/runner.js marks that target "guide": it blinks, the other open targets go pale, until he picks it).
   It is a picture only: it takes no pointer events, picks nothing, says nothing. Never on a scored problem.
   Research (read 12/04/2026): Roblox's onboarding guide, a highlight or arrow on the control beats describing it in
   text, and the hint stays until the step is done; Kao, Magana and Mousas 2021 (CHI PLAY), a highlight on the
   control itself beat text for learning a game's controls; Karal, Riccomini and Hughes 2022, point-of-view video
   modeling (the task shown from the learner's own view) raised word-problem accuracy for students with autism. */

const ARROW = '<svg class="gh-arrow" viewBox="0 0 40 56" aria-hidden="true"><path d="M4 3 L4 44 L14 35 L21 51 L29 47.5 L22 32 L36 32 Z"/></svg>';
let g = null;
function node() {
  if (g && g.isConnected) return g;
  g = document.createElement('div');
  g.id = 'ghost'; g.setAttribute('aria-hidden', 'true');
  g.innerHTML = '<i class="gh-tap"></i>' + ARROW;
  document.body.appendChild(g);
  return g;
}

/* glide to this element (a little below and right of its middle, so its own writing stays readable) and tap it */
export function pointAt(target) {
  if (!target || !target.isConnected) return;
  const r = target.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const n = node(), x = r.left + r.width * .66, y = r.top + r.height * .64;
  if (!n.classList.contains('on')) { n.style.transition = 'none'; n.style.transform = 'translate(' + (x + 60) + 'px,' + (y + 80) + 'px)'; void n.offsetWidth; n.style.transition = ''; }
  n.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  n.classList.add('on');
  n.classList.remove('tap'); void n.offsetWidth; n.classList.add('tap');
}

export function ghostOff() { if (g) g.classList.remove('on', 'tap'); }
