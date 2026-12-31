// What the page Descobrir keeps in this browser: how much each measure counts, the lowest place it takes in each, and which
// companies. Apart from the page (descobrir.js), because the backup checks it too.
export const DESC_KEY = 'money.descobrir.v1';
export const CHAVES = ['cresc', 'margem', 'livre', 'divida', 'preco'];
export const PESOS = [0, 1, 2, 3];
export const MINIMOS = [0, 25, 50, 75, 90]; // % of the others that has to be behind
export const BANCA = 'banca'; // in the place of a sector: banks, insurers and brokers, which have three measures only
export const PADRAO = () => ({ pesos: Object.fromEntries(CHAVES.map((k) => [k, 1])), min: Object.fromEntries(CHAVES.map((k) => [k, 0])), setor: '' });

const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const todas = (o, L) => obj(o) && Object.keys(o).length === CHAVES.length && CHAVES.every((k) => L.includes(o[k]));
// What is wrong with what was kept, in words; [] when it is good.
export const checkDesc = (o) => (obj(o) && o.v === 1 && todas(o.pesos, PESOS) && todas(o.min, MINIMOS) && typeof o.setor === 'string' && /^[\p{L} ]{0,40}$/u.test(o.setor) ? [] : ['as escolhas da página Descobrir não são válidas']);
export function loadDesc(store) {
  try { const o = JSON.parse(store.getItem(DESC_KEY)); if (!checkDesc(o).length) return { pesos: o.pesos, min: o.min, setor: o.setor }; } catch { /* nothing kept, or not readable */ }
  return PADRAO();
}
// False when this browser would not keep it.
export function saveDesc(o, store) {
  try { store.setItem(DESC_KEY, JSON.stringify({ v: 1, pesos: o.pesos, min: o.min, setor: o.setor })); return true; } catch { return false; }
}
