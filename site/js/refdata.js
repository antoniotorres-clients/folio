// Reference data from third parties: the index series of Histórico (Curvo Backtest, Eurostat) and the ETF base of
// Recomendações (Xetra list, figures computed by Folio from Alpha Vantage's weekly closes, issuers' fichas; justETF
// before 2026-12-15). They are never in git nor among the page's files, where a file would be open to anyone who knows
// its address, login or not. Locally the page reads them from site/data/; elsewhere they come from the page's own
// server to who has a login (refresh.js askRef), after each login and with each refresh, and the page keeps them in
// this browser, next to the portfolio, with the version of each part (versoes) and the day it came (recebido), so that
// the server sends only what is newer. A file imported before 2026-12-17 still loads; it is only parsed, never run.
import { norm } from './recomendacoes.js';

// The key and the type keep the page's first name (Money Viewer), so that data kept or exported before the rename to
// Folio still loads.
const KEY = 'money.ref.v1';
export const TIPO = 'money-viewer-referencia';
export const MAX_REF = 2000000;

const fin = (x) => typeof x === 'number' && isFinite(x);
const iso = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// The problems of a Histórico part, in words; an empty list means it can be used.
function checkHist(h) {
  const out = [];
  if (!h || typeof h !== 'object') return ['Histórico: a parte do Histórico não é um objeto.'];
  if (!Number.isInteger(h.m0) || h.m0 < 0) out.push('Histórico: falta o mês de início das séries.');
  if (!iso(h.recolha)) out.push('Histórico: falta a data de recolha.');
  const ks = h.r && typeof h.r === 'object' ? Object.keys(h.r) : [];
  if (!ks.length) out.push('Histórico: faltam as séries mensais.');
  else {
    const n = Array.isArray(h.r[ks[0]]) ? h.r[ks[0]].length : -1;
    if (ks.some((k) => !Array.isArray(h.r[k]) || h.r[k].length !== n || !h.r[k].every(fin))) out.push('Histórico: as séries mensais têm de ser listas de números com o mesmo tamanho.');
  }
  if (!Array.isArray(h.h) || !h.h.length || !h.h.every(fin)) out.push('Histórico: falta a série da inflação.');
  if (!Array.isArray(h.longo) || !h.longo.every((x) => Array.isArray(x) && x.every((y) => typeof y === 'string'))) out.push('Histórico: o histórico longo dos ETF não é válido.');
  return out;
}

// { ok, msgs: [{ t, tone }], data: { historico?, reco? } } from the text of a file.
export function readRef(text) {
  let o;
  try { o = JSON.parse(String(text || '')); } catch (e) { return { ok: false, msgs: [{ t: 'O ficheiro não é JSON válido: ' + e.message, tone: 'bad' }] }; }
  if (!o || o.tipo !== TIPO || o.v !== 1) return { ok: false, msgs: [{ t: 'Não é um ficheiro de dados de referência do Folio.', tone: 'bad' }] };
  const data = {}, msgs = [];
  if (o.historico !== undefined) {
    const p = checkHist(o.historico);
    if (p.length) return { ok: false, msgs: p.map((t) => ({ t, tone: 'bad' })) };
    data.historico = o.historico;
  }
  if (o.reco !== undefined) {
    const r = o.reco && norm(o.reco.base, null);
    if (!r || !r.ok) return { ok: false, msgs: [{ t: 'Recomendações: a base de ETF não é válida.', tone: 'bad' }].concat(r ? r.msgs : []) };
    data.reco = { base: o.reco.base, fonte: typeof o.reco.fonte === 'string' ? o.reco.fonte : '' };
    msgs.push(...r.msgs);
  }
  if (!data.historico && !data.reco) return { ok: false, msgs: [{ t: 'O ficheiro não tem dados do Histórico nem das Recomendações.', tone: 'bad' }] };
  // The version and the day of each part, when it came from the server.
  for (const k of ['versoes', 'recebido']) {
    const v = o[k];
    if (!v || typeof v !== 'object') continue;
    const ok = Object.fromEntries(['etf', 'hist'].filter((p) => typeof v[p] === 'string' && v[p].length <= 40 && (k === 'versoes' || iso(v[p]))).map((p) => [p, v[p]]));
    if (Object.keys(ok).length) data[k] = ok;
  }
  return { ok: true, msgs, data };
}

export function loadRef() {
  try { const r = readRef(localStorage.getItem(KEY)); return r.ok ? r.data : null; } catch { return null; }
}
// Keeps the parts given, over those kept before (versoes and recebido part by part). Returns false when the browser
// does not let it.
export function saveRef(data) {
  try {
    const old = loadRef() || {};
    const both = (k) => (old[k] || data[k] ? { [k]: { ...(old[k] || {}), ...(data[k] || {}) } } : {});
    localStorage.setItem(KEY, JSON.stringify({ v: 1, tipo: TIPO, ...old, ...data, ...both('versoes'), ...both('recebido') }));
    return true;
  } catch { return false; }
}
export function clearRef() {
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
