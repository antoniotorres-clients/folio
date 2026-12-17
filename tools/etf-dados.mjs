// The ETF base of Recomendações built from lawful sources, as pure functions (tools/etf-base.mjs does the files and the
// calls):
// - the Xetra list of Deutsche Börse (TER, use of profits, replication, benchmark, Xetra symbol);
// - the weekly closes of Alpha Vantage on Xetra, in euros and adjusted for distributions, from which Folio computes
//   the returns and the risk;
// - the fichas, written by hand per ETF from the issuer's factsheet (category, focus, fund size, launch, holdings,
//   top 10, US weight), each with its source and date; a ficha may also give ter, politica, replicacao and simbolo,
//   which then prevail over the Xetra list (an ETF the list lacks, or a figure the issuer has changed since), with
//   custos_fonte and custos_data when the costs come from elsewhere than the rest of the ficha.
// The figures and the reading of Alpha Vantage's answers are the Worker's own (worker/site.js), which computes them
// every month; the tool builds the first base with the same code.
import { metricas, referencia, avSerie, avLer, tapar } from '../worker/site.js';

export { avSerie, avLer, tapar };

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const REPL = [[/^full/i, 'Física (integral)'], [/^(optimi[sz]ed|sampl)/i, 'Física (amostragem)'], [/^swap/i, 'Sintética (swap)'], [/^hybrid/i, 'Híbrida']];
const POL = { accumulating: 'acumulacao', distributing: 'distribuicao' };

// The Xetra list from its rows (tools/xlsx.mjs): { data: 'YYYY-MM-DD' | null, etfs: { ISIN: {...} } }. The columns are
// found by their header, so that a new column does not break the reading.
export function xetra(rows) {
  const h = rows.findIndex((r) => r.includes('ISIN') && r.includes('XETRA SYMBOL'));
  if (h < 0) throw new Error('não encontrei o cabeçalho da lista da Xetra (ISIN, XETRA SYMBOL)');
  const at = (name) => rows[h].indexOf(name);
  const c = { tipo: at('PRODUCT TYPE'), nome: at('PRODUCT NAME'), isin: at('ISIN'), sim: at('XETRA SYMBOL'), ter: at('ONGOING CHARGES'), pol: at('USE OF PROFITS'), repl: at('REPLICATION METHOD'), moeda: at('TRADING CURRENCY'), indice: at('BENCHMARK') };
  const asOf = rows.slice(0, h).flat().map((x) => String(x).match(/(\d{2})\/(\d{2})\/(\d{4})/)).find(Boolean);
  const etfs = {};
  for (const r of rows.slice(h + 1)) {
    const isin = String(r[c.isin] || '').trim();
    if (!ISIN.test(isin) || etfs[isin]) continue;
    const ter = Number(r[c.ter]), repl = String(r[c.repl] || '').trim();
    etfs[isin] = {
      tipo: String(r[c.tipo] || '').trim(), nome: String(r[c.nome] || '').trim(), simbolo: String(r[c.sim] || '').trim(),
      ter: r[c.ter] !== '' && isFinite(ter) && ter >= 0 ? Math.round(ter * 1e4) / 100 : null,
      politica: POL[String(r[c.pol] || '').trim().toLowerCase()] || null,
      replicacao: (REPL.find(([re]) => re.test(repl)) || [])[1] || null,
      moeda: String(r[c.moeda] || '').trim(), indice: String(r[c.indice] || '').trim(),
    };
  }
  return { data: asOf ? `${asOf[3]}-${asOf[2]}-${asOf[1]}` : null, etfs };
}

// The symbol Alpha Vantage knows an ETF by: the ficha's, else the Xetra symbol on XETRA (.DEX).
export function simboloDe(f, x) {
  const s = (f && f.simbolo) || (x && x.simbolo) || null;
  return s && !s.includes('.') ? s + '.DEX' : s;
}

// The ETFs to ask Alpha Vantage for, in order: those without closes first, then the one asked longest ago. One asked
// after the end of the last whole month (fimMes) already has its close and is left alone, unless its ficha now gives
// another symbol. [{ isin, pedido, sim }]; sim null when neither the list nor the ficha gives one.
export function filaFechos(X, F, K, fimMes) {
  return Object.keys(F).map((isin) => {
    const k = K[isin] || {}, sim = simboloDe(F[isin], X.etfs[isin]);
    return { isin, pedido: k.pedido || '', sim, novo: !!(sim && k.simbolo && k.simbolo !== sim) };
  }).filter((x) => x.novo || !(x.pedido > fimMes)).sort((a, b) => (a.pedido < b.pedido ? -1 : a.pedido > b.pedido ? 1 : 0))
    .map(({ isin, pedido, sim }) => ({ isin, pedido, sim }));
}

const ESCRITO = ['ticker', 'nome', 'categoria', 'foco', 'dimensao_meur', 'lancamento', 'posicoes', 'top10', 'eua'];
const fmtDia = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');

// The base in the format of Recomendações (root { fonte, data, hora, data_ref, etfs }), one ETF per ficha, with
// `fontes` per ETF and at the root. X: xetra(); F: { ISIN: ficha }; K: { ISIN: { serie } }; hoje: YYYY-MM-DD; ref: the
// day the figures run to (default: the last close of the last whole month, the latest any series has). An ETF
// whose closes stop before that day gets no figures rather than stale ones.
export function construir({ X, F, K, hoje, hora, ref }) {
  const avisos = [], refs = {};
  for (const isin of Object.keys(F)) { const s = K[isin] && K[isin].serie; refs[isin] = s && s.length ? referencia(s, hoje) : null; }
  const dataRef = ref || Object.values(refs).filter(Boolean).sort().pop() || null;
  const etfs = [];
  for (const [isin, f] of Object.entries(F)) {
    if (!ISIN.test(isin)) { avisos.push(isin + ': ISIN inválido, ficou de fora.'); continue; }
    const x = X.etfs[isin] || null;
    // Closes from before the ETF's launch are another fund's (a ticker that had a predecessor): cut at the launch.
    let s = K[isin] && K[isin].serie;
    if (s && s.length && DIA.test(String(f.lancamento)) && s[0][0] < f.lancamento) {
      const de = s[0][0];
      s = s.filter((c) => c[0] >= f.lancamento);
      avisos.push((f.ticker || (x && x.simbolo) || isin) + ': fechos de ' + de + ' a ' + f.lancamento + ' cortados, anteriores ao lançamento.');
    }
    if (!x && f.ter === undefined) avisos.push(isin + ': não está na lista da Xetra e a ficha não dá o TER.');
    const e = { isin };
    for (const k of ESCRITO) if (f[k] !== undefined && f[k] !== null && f[k] !== '') e[k] = f[k];
    if (!e.ticker && x) e.ticker = x.simbolo;
    if (!e.nome && x) e.nome = x.nome;
    e.ter = f.ter ?? (x ? x.ter : null);
    e.domicilio = isin.slice(0, 2);
    e.politica = f.politica ?? (x ? x.politica : null);
    e.replicacao = f.replicacao ?? (x ? x.replicacao : null);
    const sim = (K[isin] && K[isin].simbolo) || simboloDe(f, x);
    if (sim) e.simbolo = sim;
    // Closes of another ISIN on Xetra (an ETF that is not listed there, measured by a class of its own fund that is).
    const dono = sim ? Object.keys(X.etfs).find((i) => i !== isin && simboloDe(null, X.etfs[i]) === sim) : null;
    if (dono) {
      e.fechos_de = { isin: dono, ticker: X.etfs[dono].simbolo };
      avisos.push((e.ticker || isin) + ': fechos de ' + X.etfs[dono].simbolo + ' (' + dono + '), outro ISIN; a página diz-o.');
    }
    let m = metricas([], dataRef || hoje);
    if (!s || !s.length) avisos.push((e.ticker || isin) + ': sem fechos; sem retornos nem risco.');
    else if (s[s.length - 1][0] < dataRef) avisos.push((e.ticker || isin) + ': fechos só até ' + s[s.length - 1][0] + '; sem retornos nem risco até ' + dataRef + '.');
    else { m = metricas(s, dataRef); e.desde = s[0][0]; }
    Object.assign(e, m);
    const xFonte = x ? 'Xetra, ' + fmtDia(X.data) : null;
    e.fontes = {
      custos: f.ter !== undefined || !x ? (f.custos_fonte || f.fonte || 'ficha') + ', ' + fmtDia(f.custos_data || f.data) : xFonte,
      risco: m.ret_1a !== null || m.mdd_max !== null ? 'Folio, fechos semanais da Alpha Vantage até ' + fmtDia(dataRef) : null,
      ficha: f.fonte ? f.fonte + ', ' + fmtDia(f.data) : null,
    };
    etfs.push(e);
  }
  const base = { fonte: 'Folio', metodo: 'folio', data: hoje, hora: hora || null, data_ref: dataRef, fontes: { xetra: X.data, fechos: 'Alpha Vantage', frequencia: 'semanal' }, etfs };
  return { base, avisos };
}

// The fichas to start from: those of a base kept before (justETF, 26/11/2026), each marked with that source and date.
// The figures of the Xetra list are kept only for the ETF the list lacks.
export function fichasDe(base, X) {
  const out = {}, fonte = String(base.fonte || 'base anterior'), data = DIA.test(String(base.data)) ? base.data : null;
  for (const e of base.etfs || []) {
    if (!ISIN.test(String(e.isin))) continue;
    const f = {};
    for (const k of ESCRITO) if (e[k] !== undefined && e[k] !== null) f[k] = e[k];
    if (!X.etfs[e.isin]) { f.ter = e.ter; f.politica = e.politica; f.replicacao = e.replicacao; }
    f.fonte = fonte; f.data = data;
    out[e.isin] = f;
  }
  return out;
}

// The difference of two bases on the figures they share, per ETF: { isin, tk, campo: [antes, depois, diferença] }.
export const CAMPOS = ['ter', 'ret_1a', 'ret_3a', 'ret_5a', 'ret_2022', 'vol_1a', 'vol_3a', 'vol_5a', 'mdd_3a', 'mdd_5a', 'mdd_max'];
export function comparar(antes, depois) {
  const a = new Map((antes.etfs || []).map((e) => [e.isin, e]));
  return (depois.etfs || []).filter((e) => a.has(e.isin)).map((e) => {
    const o = a.get(e.isin), row = { isin: e.isin, tk: e.ticker || e.isin };
    for (const k of CAMPOS) {
      const x = typeof o[k] === 'number' ? o[k] : null, y = typeof e[k] === 'number' ? e[k] : null;
      row[k] = [x, y, x !== null && y !== null ? Math.round((y - x) * 100) / 100 : null];
    }
    return row;
  });
}
