// The user's imported portfolio, kept only in this browser (the CSV import in Dados writes it). Never sent anywhere.
const KEY = 'money.data.v1';

const iso = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
const num = (v) => typeof v === 'number' && isFinite(v);
const opt = (v) => v === undefined || v === null || num(v); // older imports kept no tax apart
const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// What in a portfolio the page could not calculate with, in words; [] when it is good. The one check of the kept
// portfolio and of a backup's: it asks only for what the calculations read, so that a portfolio of any earlier import
// passes.
export function checkData(m) {
  if (!obj(m) || m.v !== 1 || !Array.isArray(m.tx) || !Array.isArray(m.mov)) return ['não tem a forma de uma carteira do Folio'];
  const out = [];
  const each = (list, nome, fields) => list.forEach((e, i) => {
    const f = obj(e) ? fields.find(([, ok]) => !ok(e)) : ['o conteúdo'];
    if (f) out.push(`${nome} nº ${i + 1}: falta ${f[0]} ou não é válido`);
  });
  each(m.tx, 'compra ou venda', [
    ['o dia', (t) => iso(t.d)], ['o tipo', (t) => t.t === 'B' || t.t === 'S'], ['o ISIN', (t) => typeof t.isin === 'string' && t.isin !== ''],
    ['o número de unidades', (t) => num(t.un) && t.un > 0], ['o valor', (t) => num(t.amt)], ['o valor dos custos', (t) => opt(t.fee) && opt(t.tax)],
  ]);
  each(m.mov, 'movimento da conta', [['o dia', (t) => iso(t.d)], ['o tipo', (t) => typeof t.t === 'string'], ['o valor', (t) => num(t.v) && opt(t.tax)]]);
  if (m.mig !== undefined && !(Array.isArray(m.mig) && m.mig.every((x) => obj(x) && iso(x.d) && typeof x.isin === 'string' && opt(x.px)))) out.push('a passagem para a sucursal portuguesa não é válida');
  if (!iso(m.ref) && !(m.ref == null && !m.tx.length && !m.mov.length)) out.push('falta a data de referência ou não é válida');
  if (m.precos !== undefined && !(obj(m.precos) && Object.values(m.precos).every((p) => obj(p) && num(p.p) && iso(p.d)))) out.push('os preços não são válidos');
  if (m.nomes !== undefined && !(obj(m.nomes) && Object.values(m.nomes).every((x) => typeof x === 'string'))) out.push('os nomes dos produtos não são válidos');
  if (m.classes !== undefined && !(obj(m.classes) && Object.values(m.classes).every((x) => typeof x === 'string'))) out.push('as classes dos produtos não são válidas');
  if (m.csv !== undefined && !(obj(m.csv) && ['em', 'de', 'ate'].every((k) => iso(m.csv[k])))) out.push('os dados do último ficheiro importado não são válidos');
  return out;
}

// { M, problem } from the text kept: the portfolio, or null and why the page cannot use it ('' when nothing is kept).
export function readData(raw) {
  if (raw === null || raw === undefined) return { M: null, problem: '' };
  let m;
  try { m = JSON.parse(raw); } catch { return { M: null, problem: 'o texto guardado está incompleto ou estragado' }; }
  const p = checkData(m);
  return p.length ? { M: null, problem: p[0] } : { M: m, problem: '' };
}

// A portfolio the page cannot use stays as it is in this browser: only the user replaces it or erases it.
export function loadData() {
  try { return readData(localStorage.getItem(KEY)); } catch { return { M: null, problem: '' }; }
}

// True when the browser kept it.
export function saveData(M) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...M, v: 1 })); return true; } catch { return false; }
}

export function clearData() {
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
