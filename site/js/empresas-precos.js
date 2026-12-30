// What the page Empresas keeps in this browser: the prices the user typed, in euros and with their day, the return they
// want a year and the last company seen. Apart from the page (empresas.js), because the backup checks it too.
export const EMP_KEY = 'money.empresas.v1';
export const RETORNOS = [8, 10, 12];
export const VAZIO = { t: '', ret: 10, precos: {} };
const MAX = 2000; // prices

const TICKER = /^[A-Z0-9][A-Z0-9.-]{0,9}$/;
const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const preco = (x) => obj(x) && typeof x.p === 'number' && isFinite(x.p) && x.p > 0 && typeof x.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && !isNaN(Date.parse(x.d));

// What is wrong with what was kept, in words; [] when it is good.
export function checkEmp(o) {
  if (!obj(o) || o.v !== 1 || !obj(o.precos)) return ['os preços das empresas não são válidos'];
  if (!RETORNOS.includes(o.ret) || !(o.t === '' || TICKER.test(o.t))) return ['as escolhas da página Empresas não são válidas'];
  const L = Object.entries(o.precos), x = L.find(([t, p]) => !TICKER.test(t) || !preco(p));
  if (x) return ['o preço de ' + x[0] + ' não é válido'];
  return L.length > MAX ? ['há preços de empresas a mais'] : [];
}
export function loadEmp(store) {
  try { const o = JSON.parse(store.getItem(EMP_KEY)); if (!checkEmp(o).length) return { t: o.t, ret: o.ret, precos: o.precos }; } catch { /* nothing kept, or not readable */ }
  return { ...VAZIO, precos: {} };
}
// False when this browser would not keep it.
export function saveEmp(o, store) {
  try { store.setItem(EMP_KEY, JSON.stringify({ v: 1, t: o.t, ret: o.ret, precos: o.precos })); return true; } catch { return false; }
}
