// What the page Empresas keeps in this browser: the prices the user typed, in euros and with their day, the return they
// want a year, the last company seen, the ones beside it and their notes. Apart from the page (empresas.js), because the backup checks it too.
export const EMP_KEY = 'money.empresas.v1';
export const RETORNOS = [8, 10, 12];
export const VAZIO = { t: '', ret: 10, precos: {}, lado: [], notas: {} };
export const LADO = 3; // companies beside the one on the page
export const MAX_NOTA = 4000; // characters
const MAX = 2000; // prices, or notes

const TICKER = /^[A-Z0-9][A-Z0-9.-]{0,9}$/;
const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const dia = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
const preco = (x) => obj(x) && typeof x.p === 'number' && isFinite(x.p) && x.p > 0 && dia(x.d);
const nota = (x) => obj(x) && typeof x.x === 'string' && x.x.length > 0 && x.x.length <= MAX_NOTA && dia(x.d);

// What is wrong with what was kept, in words; [] when it is good.
export function checkEmp(o) {
  if (!obj(o) || o.v !== 1 || !obj(o.precos)) return ['os preços das empresas não são válidos'];
  if (!RETORNOS.includes(o.ret) || !(o.t === '' || TICKER.test(o.t))) return ['as escolhas da página Empresas não são válidas'];
  // lado and notas came later: what was kept before them has none.
  if (o.lado !== undefined && !(Array.isArray(o.lado) && o.lado.length <= LADO && o.lado.every((t) => typeof t === 'string' && TICKER.test(t)) && new Set(o.lado).size === o.lado.length)) return ['as empresas lado a lado não são válidas'];
  if (o.notas !== undefined) {
    if (!obj(o.notas) || Object.keys(o.notas).length > MAX) return ['as notas das empresas não são válidas'];
    const m = Object.entries(o.notas).find(([t, n]) => !TICKER.test(t) || !nota(n));
    if (m) return ['a nota de ' + m[0].slice(0, 10) + ' não é válida'];
  }
  const L = Object.entries(o.precos), x = L.find(([t, p]) => !TICKER.test(t) || !preco(p));
  if (x) return ['o preço de ' + x[0] + ' não é válido'];
  return L.length > MAX ? ['há preços de empresas a mais'] : [];
}
// A company the user follows: one with a price typed or a note.
export const segue = (o, t) => !!(o.precos[t] || (o.notas || {})[t]);
export function loadEmp(store) {
  try { const o = JSON.parse(store.getItem(EMP_KEY)); if (!checkEmp(o).length) return { t: o.t, ret: o.ret, precos: o.precos, lado: o.lado || [], notas: o.notas || {} }; } catch { /* nothing kept, or not readable */ }
  return { ...VAZIO, precos: {}, lado: [], notas: {} };
}
// False when this browser would not keep it.
export function saveEmp(o, store) {
  try { store.setItem(EMP_KEY, JSON.stringify({ v: 1, t: o.t, ret: o.ret, precos: o.precos, lado: o.lado, notas: o.notas })); return true; } catch { return false; }
}
