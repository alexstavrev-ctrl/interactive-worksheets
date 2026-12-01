/* A play-money bill, drawn the way the printed sheets draw it: the amount in a center oval and in all four corners.
   Drawn in the page (no picture file), so every amount looks the same and stays sharp at any size. */

export function bill(value) {
  const b = document.createElement('span');
  b.className = 'bill';
  b.dataset.v = value;
  const c = 'class="bc" text-anchor="middle"';
  b.innerHTML = '<svg viewBox="0 0 236 104" aria-hidden="true">' +
    '<rect x="3" y="3" width="230" height="98" rx="10" fill="#F3F0D7" stroke="#2F6B3F" stroke-width="5"/>' +
    '<rect x="13" y="13" width="210" height="78" rx="5" fill="none" stroke="#2F6B3F" stroke-width="1.6" stroke-dasharray="1 5" stroke-linecap="round"/>' +
    '<ellipse cx="118" cy="52" rx="50" ry="34" fill="#FFFDF0" stroke="#2F6B3F" stroke-width="3"/>' +
    '<text x="118" y="67" class="bv" text-anchor="middle">$' + value + '</text>' +
    '<text x="29" y="35" ' + c + '>' + value + '</text><text x="207" y="35" ' + c + '>' + value + '</text>' +
    '<text x="29" y="87" ' + c + '>' + value + '</text><text x="207" y="87" ' + c + '>' + value + '</text>' +
    '</svg><i class="cnt" aria-hidden="true"></i>';
  b.setAttribute('role', 'img');
  b.setAttribute('aria-label', value + ' dollar bill');
  return b;
}

/* the running count over a bill: "5", "10", "15" */
export function showCount(billEl, n) {
  const c = billEl.querySelector('.cnt');
  c.textContent = n == null ? '' : n;
  billEl.classList.toggle('counted', n != null);
}
