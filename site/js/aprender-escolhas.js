// What the page Aprender keeps in this browser: the company being studied and, for each one, the steps marked, with the day up to
// which its accounts went then. Apart from the page (aprender.js), because the backup checks it too.
export const APR_KEY = 'money.aprender.v1';
export const MARCAS = ['contas', 'lado', 'preco']; // the steps that the user marks; the others are known from what was done
export const VAZIO = () => ({ t: '', feitos: {} });
const MAX = 2000; // companies

const TICKER = /^[A-Z0-9][A-Z0-9.-]{0,9}$/;
const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const dia = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
// What is wrong with what was kept, in words; [] when it is good. A company that left the list is kept, and the page skips it.
export const checkApr = (o) => (obj(o) && o.v === 1 && (o.t === '' || (typeof o.t === 'string' && TICKER.test(o.t))) && obj(o.feitos) && Object.keys(o.feitos).length <= MAX
  && Object.entries(o.feitos).every(([t, m]) => TICKER.test(t) && obj(m) && Object.entries(m).every(([k, d]) => MARCAS.includes(k) && dia(d))) ? [] : ['os passos de Aprender não são válidos']);
export function loadApr(store) {
  try { const o = JSON.parse(store.getItem(APR_KEY)); if (!checkApr(o).length) return { t: o.t, feitos: o.feitos }; } catch { /* nothing kept, or not readable */ }
  return VAZIO();
}
// False when this browser would not keep it.
export function saveApr(o, store) {
  try { store.setItem(APR_KEY, JSON.stringify({ v: 1, t: o.t, feitos: o.feitos })); return true; } catch { return false; }
}
