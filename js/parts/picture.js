/* A picture from assets/pictures/ (copied from the shared art library, see assets.lock.json).
   A sheet names its pictures in its data ("picture": "soap"). A picture that is not in the folder hides itself and
   keeps its space, so the page still works with the words alone. */

/* names a sheet may use for a picture the library files under another name: { sheetName: 'fileName' } */
const ALIAS = {};

export function picture(name, cls) {
  const img = document.createElement('img');
  img.className = 'pic' + (cls ? ' ' + cls : '');
  img.alt = ''; img.decoding = 'async'; img.draggable = false;
  if (!name) { img.classList.add('nopic'); return img; }
  img.addEventListener('error', () => img.classList.add('nopic'), { once: true });
  img.src = 'assets/pictures/' + (ALIAS[name] || name) + '.png';
  return img;
}
