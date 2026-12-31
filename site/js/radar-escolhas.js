// What the page Radar de Fundos keeps in this browser: the funds that are followed and the last one opened. Apart from the page
// (radar.js), because the backup checks it too.
export const RAD_KEY = 'money.radar.v1';
export const NADA = () => ({ f: '', segue: [] });

const id = (s) => typeof s === 'string' && /^[a-z0-9]{1,30}$/.test(s);
// What is wrong with what was kept, in words; [] when it is good. A fund that left the file is kept, and the page skips it.
export const checkRad = (o) => (!!o && typeof o === 'object' && o.v === 1 && (o.f === '' || id(o.f)) && Array.isArray(o.segue) && o.segue.length <= 100 && o.segue.every(id) && new Set(o.segue).size === o.segue.length ? [] : ['os fundos que segues não são válidos']);
export function loadRad(store) {
  try { const o = JSON.parse(store.getItem(RAD_KEY)); if (!checkRad(o).length) return { f: o.f, segue: o.segue }; } catch { /* nothing kept, or not readable */ }
  return NADA();
}
// False when this browser would not keep it.
export function saveRad(o, store) {
  try { store.setItem(RAD_KEY, JSON.stringify({ v: 1, f: o.f, segue: o.segue })); return true; } catch { return false; }
}
