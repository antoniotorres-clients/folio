// The Histórico tab: how the portfolio would have done in the crises since 1999, from the monthly returns of the
// indices each ETF follows (data/historico.js). The calculations are those of the "Carteira TR" tool, unchanged; what
// was its owner's (the 60/25/15 target, 15% in the account, the 20 to 25% and 15% limits, its rules and its projection
// scenarios) comes from the user's settings, and a part not set yet is left out rather than guessed.
import { fmt, dt } from './engine.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const tipAttr = (t) => (t ? ` data-tip="${esc(JSON.stringify(t))}" tabindex="0"` : '');

export const CRISES = [
  ['Bolha tecnológica', '2000-01', '2003-12'], ['Crise financeira', '2007-01', '2009-12'], ['Crise da dívida do euro', '2011-01', '2012-12'],
  ['China e petróleo', '2015-04', '2016-06'], ['Fim de 2018', '2018-07', '2019-03'], ['Covid-19', '2020-01', '2020-12'],
  ['Inflação e subida de juros', '2021-11', '2022-12'], ['Tarifas de 2025', '2025-01', '2025-06'],
];
// The index behind each series, as the tables show it.
const SN = { sp: 'S&P 500', aw: 'FTSE All-World', wd: 'MSCI World', eu: 'STOXX Europe 600', ca: 'Monetário', ob: 'Obrigações' };
const EQ_KEYS = ['sp', 'aw', 'wd', 'eu'];

// ---------- the series ----------

// Returns as fractions and the HICP, from the integers of the data file.
export function prepare(raw) {
  const r = {};
  for (const k of Object.keys(raw.r)) r[k] = raw.r[k].map((x) => x / 1e5);
  return { m0: raw.m0, recolha: raw.recolha, hicpAte: raw.hicpAte, r, h: raw.h, longo: raw.longo, _stats: {}, _dca: new Map() };
}

// The series of each holding. Known ETFs use their own index; otherwise shares use the FTSE All-World and, in the
// defensive part, a bond ETF (known ISIN or by its name) uses the government bonds and the rest the overnight rate.
// The fund behind each series, as Curvo Backtest names it: the page's server renews each series from it after the end of
// each month (worker/site.js, colherHist; tools/etf-base.mjs publicar sends this map with the series).
export const SERIES = { sp: 'IE00B5BMR087', aw: 'IE00BK5BQT80', wd: 'IE00B4L5Y983', eu: 'LU0908500753', ca: 'LU0290358497', ob: 'IE00B4WXJJ64' };

export function histMap(isin, classe, nome) {
  const m = { IE00B5BMR087: 'sp', IE00BK5BQT80: 'aw', IE00B4L5Y983: 'wd', LU0908500753: 'eu', LU1190417599: 'ca', LU0290358497: 'ca', IE00B4WXJJ64: 'ob' };
  if (m[isin]) return { k: m[isin], own: true };
  if (classe === 'Ações') return { k: 'aw', own: false };
  const bondIsin = { IE00BDBRDM35: 1, IE00BG47KH54: 1, LU0290355717: 1 };
  const nm = String(nome || '');
  const isBond = bondIsin[isin] || (/bond|obriga|aggregate|govt|government|treasury|sovereign/i.test(nm) && !/overnight|money market|monet|€str|estr|cash/i.test(nm));
  return { k: isBond ? 'ob' : 'ca', own: false };
}

export const lab = (D, i) => { const m = D.m0 + i; return (m % 12 + 1 < 10 ? '0' : '') + (m % 12 + 1) + '/' + Math.floor(m / 12); };
// The month the series (ate) and the inflation (hicpAte) should already have and do not, as MM/YYYY; '' when they are on
// time. Months come as YYYY-MM or MM/YYYY; hoje: YYYY-MM-DD. The server starts after the end of each month, one call an
// hour, the ETF figures first, and a source without the month is asked again the next day: the last whole month is
// expected from day SERIES_DIA on. Eurostat publishes a month in the middle of the next one, or later: only the month
// before the last whole one is expected, from day HICP_DIA on.
export const SERIES_DIA = 10, HICP_DIA = 5;
export function atraso(ate, hicpAte, hoje) {
  const n = (m) => { const p = String(m || '').split(/[-/]/).map(Number); return p[0] > 12 ? p[0] * 12 + p[1] - 1 : p[1] * 12 + p[0] - 1; };
  const lbl = (m) => String(m % 12 + 1).padStart(2, '0') + '/' + Math.floor(m / 12);
  const cur = n(hoje.slice(0, 7)), dia = Number(hoje.slice(8, 10));
  const s = cur - (dia >= SERIES_DIA ? 1 : 2), h = cur - (dia >= HICP_DIA ? 2 : 3);
  return { series: n(ate) < s ? lbl(s) : '', inflacao: n(hicpAte) < h ? lbl(h) : '' };
}
export const idx = (D, ym) => { const p = ym.split('-'); return (+p[0]) * 12 + (+p[1]) - 1 - D.m0; };
export function dur(n) {
  const a = Math.floor(n / 12), m = n % 12, s = [];
  if (a) s.push(a + (a === 1 ? ' ano' : ' anos'));
  if (m || !a) s.push(m + (m === 1 ? ' mês' : ' meses'));
  return s.join(' e ');
}

// The value of 1 € with the given weights, set back to them every 12 months from the start (yearly rebalancing).
function path(D, w) {
  const R = D.r, N = R.sp.length, h = { ...w }, V = [1];
  for (let i = 1; i <= N; i++) {
    let v = 0;
    for (const k in h) { h[k] *= 1 + R[k][i - 1]; v += h[k]; }
    V.push(v);
    if (i % 12 === 0) for (const k in w) h[k] = w[k] * v;
  }
  return V;
}

// The largest fall between months a and b: peak, low, and the month it was back at the peak (searched to the end).
function mdd(V, a, b) {
  let pk = a, best = 0, p = a, t = a, rec = null;
  for (let k = a; k <= b; k++) {
    if (V[k] > V[pk]) pk = k;
    const dd = V[k] / V[pk] - 1;
    if (dd < best) { best = dd; p = pk; t = k; }
  }
  for (let k = t + 1; k < V.length; k++) if (V[k] >= V[p]) { rec = k; break; }
  return { dd: best, p, t, rec };
}

export function quantile(xs, q) {
  const s = xs.slice().sort((a, b) => a - b), i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.min(lo + 1, s.length - 1);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

export function stats(D, w) {
  const key = Object.keys(w).sort().map((k) => k + w[k].toFixed(8)).join('|');
  if (D._stats[key]) return D._stats[key];
  const H = D.h, V = path(D, w), N = V.length - 1, r = [];
  for (let i = 1; i <= N; i++) r.push(V[i] / V[i - 1] - 1);
  const mu = r.reduce((a, b) => a + b, 0) / r.length;
  let ss = 0;
  r.forEach((x) => { ss += (x - mu) * (x - mu); });
  const kR = H.length - 1, years = [];
  for (let i = 12; i <= N; i += 12) years.push({ y: Math.floor((D.m0 + i) / 12), r: V[i] / V[i - 12] - 1, inf: H[i] && H[i - 12] ? H[i] / H[i - 12] - 1 : null, parcial: false, i });
  const last = Math.floor(N / 12) * 12;
  if (last < N) years.push({ y: Math.floor((D.m0 + N) / 12), r: V[N] / V[last] - 1, inf: H[kR] / H[last] - 1, parcial: true, i: N });
  const roll = {};
  [1, 2, 3, 5, 8, 10].forEach((n) => {
    const L = 12 * n, an = [];
    let loss = 0, lossR = 0, nR = 0, wk = 0, wv = Infinity;
    for (let k = 0; k + L <= N; k++) {
      const g = V[k + L] / V[k];
      an.push(Math.pow(g, 1 / n) - 1);
      if (g < 1) loss++;
      if (g < wv) { wv = g; wk = k; }
      if (k + L <= kR) { nR++; if (g / (H[k + L] / H[k]) < 1) lossR++; }
    }
    roll[n] = { n: an.length, loss, nR, lossR, worst: Math.pow(wv, 1 / n) - 1, wk, best: Math.max(...an), p10: quantile(an, 0.1), p25: quantile(an, 0.25), med: quantile(an, 0.5), p75: quantile(an, 0.75), p90: quantile(an, 0.9), an };
  });
  const crises = CRISES.map((c) => ({ ...mdd(V, idx(D, c[1]), idx(D, c[2])), nome: c[0] }));
  const out = { V, N, cagr: Math.pow(V[N], 12 / N) - 1, real: Math.pow(V[kR] / (H[kR] / H[0]), 12 / kR) - 1, sd: Math.sqrt(ss / (r.length - 1)) * Math.sqrt(12), mdd: mdd(V, 0, N), years, roll, crises, r };
  D._stats[key] = out;
  return out;
}

// Each crisis again today, on the euros of each series, without selling or rebalancing: the worst fall in its window.
function replay(D, vals) {
  const R = D.r;
  let T = 0;
  for (const k in vals) T += vals[k];
  return CRISES.map((c) => {
    const a = idx(D, c[1]), b = idx(D, c[2]), cum = {}, X = [T];
    for (const k in vals) cum[k] = 1;
    for (let i = a + 1; i <= b; i++) { let x = 0; for (const k in vals) { cum[k] *= 1 + R[k][i - 1]; x += vals[k] * cum[k]; } X.push(x); }
    let pk = 0, best = 0, p = 0, t = 0;
    for (let j = 0; j < X.length; j++) { if (X[j] > X[pk]) pk = j; if (X[j] / X[pk] - 1 < best) { best = X[j] / X[pk] - 1; p = pk; t = j; } }
    const comp = {};
    ['sp', 'aw', 'wd', 'eu', 'ca', 'ob'].forEach((s) => { let g = 1; for (let i = a + p + 1; i <= a + t; i++) g *= 1 + R[s][i - 1]; comp[s] = g - 1; });
    return { nome: c[0], dd: best, eur: best * T, p: a + p, t: a + t, comp };
  });
}

// Equal monthly contributions (the first in the starting month), on the monthly returns of the profile.
function dca(D, st) {
  if (D._dca.has(st)) return D._dca.get(st);
  const r = st.r, N = r.length, res = [];
  for (let s = 0; s <= N; s++) {
    let W = 1, inv = 1, worst = 0, wk = s, under = 0;
    const ends = {};
    for (let k = s + 1; k <= N; k++) {
      W = W * (1 + r[k - 1]) + 1; inv += 1;
      const q = W / inv - 1;
      if (q < worst) { worst = q; wk = k; }
      if (q < 0) under++;
      if (k - s === 60 || k - s === 96 || k - s === 120) ends[k - s] = q;
    }
    res.push({ s, worst, wk, under, ends });
  }
  D._dca.set(st, res);
  return res;
}

export function corr(a, b) {
  let ma = 0, mb = 0, c = 0, va = 0, vb = 0;
  for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; }
  ma /= a.length; mb /= b.length;
  for (let i = 0; i < a.length; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
  return c / Math.sqrt(va * vb);
}

// ---------- the profiles ----------

// Today's weights: the portfolio now (positions and account), the user's target (when the profile is set: shares in
// today's mix, the defensive part in the series of the plan's defensive ETF, liquidity in the account) and shares only.
export function profiles(C, S, inst) {
  const T = C.T || 1, w = {}, eq = {}, vals = {}, flags = [];
  let eqT = 0;
  C.pos.forEach((p) => {
    const m = histMap(p.isin, p.classe, p.nome);
    if (!m.own) flags.push(p.tk + (m.k === 'aw' ? ' (usa o FTSE All-World)' : m.k === 'ob' ? ' (usa as obrigações do Estado da zona euro)' : ' (usa o monetário)'));
    w[m.k] = (w[m.k] || 0) + p.valor / T;
    vals[m.k] = (vals[m.k] || 0) + p.valor;
    if (p.classe === 'Ações') { eq[m.k] = (eq[m.k] || 0) + p.valor; eqT += p.valor; }
  });
  w.ca = (w.ca || 0) + C.CASH / T;
  vals.ca = (vals.ca || 0) + C.CASH;
  let eqW = {};
  if (eqT > 0) { for (const k in eq) eqW[k] = eq[k] / eqT; } else eqW = { aw: 1 };
  let alvo = null, alvoLab = '';
  const pf = S.perfil;
  if (pf) {
    const dIsin = S.plano && S.plano.defIsin;
    const defK = dIsin ? histMap(dIsin, 'Defensivo', inst(dIsin).nome).k : 'ca';
    alvo = {};
    for (const k in eqW) alvo[k] = pf.acoes.alvo / 100 * eqW[k];
    alvo[defK] = (alvo[defK] || 0) + pf.defensivo.alvo / 100;
    alvo.ca = (alvo.ca || 0) + pf.liquidez.alvo / 100;
    alvoLab = 'Alvo ' + pf.acoes.alvo + '/' + pf.defensivo.alvo + '/' + pf.liquidez.alvo;
  }
  return { atual: w, alvo, alvoLab, acoes: eqW, vals, flags, semAcoes: !(eqT > 0) };
}

// A profile with the given share of shares (in today's mix), the user's liquidity target in the account (none when
// the profile is not set) and the rest in the chosen defensive series.
export function mix(eqW, eqPct, def, liq) {
  const a = eqPct / 100, d = Math.max(0, 1 - a - liq), w = {};
  for (const k in eqW) w[k] = a * eqW[k];
  w.ca = (w.ca || 0) + liq + (def === 'ob' ? 0 : d);
  if (def === 'ob') w.ob = (w.ob || 0) + d;
  return w;
}

// 40% to 65% of shares, with the overnight rate or government bonds as the defensive part, against the user's two
// limits (temporary fall and loss in a calendar year). best: the largest share that, with every smaller one of the
// table, stays inside both. Without the limits nothing is judged.
export function allocTable(D, eqW, liq, lim) {
  const rows = [], best = { ca: null, ob: null }, broke = { ca: false, ob: false };
  [40, 45, 50, 55, 60, 65].filter((a) => a / 100 + liq <= 1 + 1e-9).forEach((a) => {
    const r = { a };
    ['ca', 'ob'].forEach((def) => {
      const st = stats(D, mix(eqW, a, def, liq)), ys = st.years.filter((y) => !y.parcial);
      const wy = ys.reduce((p, y) => (y.r < p.r ? y : p), ys[0]);
      const ok = lim ? st.mdd.dd >= -lim.max && wy.r >= -lim.ano : null;
      r[def] = { S: st, wy, ok };
      if (ok && !broke[def]) best[def] = a; else broke[def] = true;
    });
    rows.push(r);
  });
  return { rows, best };
}

// ---------- the view ----------

export const UI = { prof: 'atual', eq: 50, def: 'ca' };

export function histVM(C, S, inst, D, ui, ctx) {
  const f = fmt, N = D.r.sp.length;
  const pc = (v, d = 1) => { const t = f(v * 100, d); return (v > 0 && /[1-9]/.test(t) ? '+' : '') + t + '%'; };
  const L = (i) => lab(D, i);
  const late = ctx.hoje ? atraso(L(N), D.hicpAte, ctx.hoje) : { series: '', inflacao: '' };
  const tip = (title, lines, note) => ({ title, lines, note: note || '' });
  const R0 = S.risco || null;
  // The limits as fractions: the temporary fall (min and max) and the loss in a calendar year (optional).
  const lim = R0 ? { min: R0.min / 100, max: R0.max / 100, ano: R0.ano !== undefined && R0.ano !== null ? R0.ano / 100 : null } : null;
  const liq = S.perfil ? S.perfil.liquidez.alvo / 100 : 0;
  const P = profiles(C, S, inst);
  // Shares and the liquidity target never pass 100%: the slider stops where the defensive part would go below zero.
  const eqMax = Math.max(30, Math.min(80, Math.floor((100 - liq * 100) / 5 + 1e-9) * 5));
  const eqPct = Math.min(eqMax, Math.max(30, Math.round(Number(ui.eq) / 5) * 5)) || Math.min(50, eqMax);
  const def = ui.def === 'ob' ? 'ob' : 'ca';
  P.pers = mix(P.acoes, eqPct, def, liq);
  const ST = { atual: stats(D, P.atual), acoes: stats(D, P.acoes), pers: stats(D, P.pers) };
  if (P.alvo) ST.alvo = stats(D, P.alvo);
  const labs = { atual: 'Carteira atual', alvo: P.alvoLab, acoes: 'Só ações', pers: 'Personalizado' };
  const sel = ST[ui.prof] ? ui.prof : 'atual', St = ST[sel];
  const wTxt = (w) => {
    let eqs = 0;
    const parts = [];
    EQ_KEYS.forEach((k) => { if (w[k]) { eqs += w[k]; parts.push(SN[k] + ' ' + f(w[k] * 100, 1) + '%'); } });
    return 'Ações ' + f(eqs * 100, 1) + '%' + (parts.length ? ' (' + parts.join(', ') + ')' : '') + (w.ob ? ' · obrigações do Estado da zona euro ' + f(w.ob * 100, 1) + '%' : '') + (w.ca ? ' · monetário ' + f(w.ca * 100, 1) + '% (defensivo monetário e conta)' : '');
  };
  const semAcTxt = P.semAcoes && sel !== 'atual' ? ' Sem ações na carteira hoje: a parte em ações usa o FTSE All-World.' : '';
  const recTxt = (m) => (m.rec !== null ? 'voltou ao pico em ' + L(m.rec) + ', ' + dur(m.rec - m.p) + ' depois do pico' : 'ainda não tinha voltado ao pico em ' + L(N));
  // Tone of a fall and of a year against the user's limits; nothing without them.
  const ddTone = (dd) => (!lim ? '' : dd < -lim.max ? 'bad' : dd < -lim.min ? 'warn' : '');
  const yTone = (r) => (lim && lim.ano !== null && r < -lim.ano ? 'bad' : '');
  const limTxt = lim ? 'Vermelho: queda acima de ' + R0.max + '%; âmbar: entre ' + R0.min + ' e ' + R0.max + '%.' : '';

  // Cards.
  const yrs = St.years.filter((y) => !y.parcial);
  const worstY = yrs.reduce((a, b) => (b.r < a.r ? b : a), yrs[0]);
  const bad = lim && lim.ano !== null ? yrs.filter((y) => y.r < -lim.ano) : [];
  const m = St.mdd;
  const worstM = (cmp) => { let w = 0; St.r.forEach((x, i) => { if (cmp(x, St.r[w])) w = i; }); return L(w + 1) + ': ' + pc(St.r[w]); };
  const kpis = [
    { t: 'Retorno por ano, ' + L(0) + ' a ' + L(N), v: pc(St.cagr, 2), s: 'Depois da inflação portuguesa: ' + pc(St.real, 2) + ' por ano',
      tip: tip('Retorno anual composto: ' + labs[sel], [['10.000 € em ' + L(0), f(St.V[N] * 10000) + ' € em ' + L(N)], ['Retorno por ano (nominal)', pc(St.cagr, 2)], ['Retorno por ano depois da inflação', pc(St.real, 2) + ' (até ' + D.hicpAte + ')'], ['Meses simulados', String(N)]], 'Pesos de hoje repostos uma vez por ano; antes de IRS e de custos de ordem.') },
    { t: 'Pior queda', v: pc(m.dd), s: L(m.p) + ' a ' + L(m.t) + '; ' + recTxt(m),
      tip: tip('Pior queda: ' + labs[sel], [['Pico', L(m.p)], ['Mínimo', L(m.t) + ', ' + dur(m.t - m.p) + ' depois'], ['Queda', pc(m.dd), 'bad'], ['De volta ao pico', m.rec !== null ? L(m.rec) : 'não'], ['Tempo abaixo do pico', m.rec !== null ? dur(m.rec - m.p) : 'n/d']], R0 ? 'Perfil: queda temporária aceite de ' + R0.min + ' a ' + R0.max + '%.' : '') },
    { t: 'Pior ano civil', v: worstY.y + ': ' + pc(worstY.r),
      s: lim && lim.ano !== null ? (bad.length ? 'Anos abaixo de -' + R0.ano + '% (perda anual tolerada pelo perfil): ' + bad.map((y) => y.y + ' (' + pc(y.r) + ')').join(', ') : 'Nenhum ano abaixo de -' + R0.ano + '%, a perda anual tolerada pelo perfil') : 'Perda anual tolerada: por definir em Dados',
      tip: tip('Anos civis com perda: ' + labs[sel], yrs.filter((y) => y.r < 0).map((y) => [String(y.y), pc(y.r), yTone(y.r) || null].filter((x) => x !== null)), lim && lim.ano !== null ? 'Perfil: perda máxima tolerável num ano civil de cerca de ' + R0.ano + '%.' : '') },
    { t: 'Volatilidade anual', v: f(St.sd * 100, 1) + '%', s: 'Anos com perda: ' + yrs.filter((y) => y.r < 0).length + ' de ' + yrs.length + ' (' + yrs[0].y + ' a ' + yrs[yrs.length - 1].y + ')',
      tip: tip('Volatilidade: ' + labs[sel], [['Desvio padrão anualizado', f(St.sd * 100, 2) + '%'], ['Pior mês', worstM((x, y) => x < y)], ['Melhor mês', worstM((x, y) => x > y)]], 'Desvio padrão dos retornos mensais vezes a raiz de 12, como no Curvo.') },
  ];

  // Crises.
  const RP = replay(D, P.vals);
  const crises = St.crises.map((c, i) => {
    const A = ST.atual.crises[i], B = ST.alvo ? ST.alvo.crises[i] : null, Cc = ST.acoes.crises[i], rp = RP[i];
    const l = [['Pico', L(c.p)], ['Mínimo', L(c.t) + ' (' + dur(c.t - c.p) + ')'], ['Queda de ' + labs[sel], pc(c.dd), 'bad'], ['De volta ao pico', c.rec !== null ? L(c.rec) + ' (' + dur(c.rec - c.p) + ' depois do pico)' : 'não'],
      ['Hoje, sem vender', f(rp.eur) + ' € (' + pc(rp.dd) + '), ' + L(rp.p) + ' a ' + L(rp.t), 'bad']];
    return { nome: c.nome, per: L(c.p) + ' a ' + L(c.t), a: pc(A.dd), b: B ? pc(B.dd) : '', c: pc(Cc.dd), ta: ddTone(A.dd), tb: B ? ddTone(B.dd) : '', tc: ddTone(Cc.dd), hoje: f(rp.eur) + ' € (' + pc(rp.dd) + ')',
      tip: tip(c.nome, l, 'Janela de procura: ' + L(idx(D, CRISES[i][1])) + ' a ' + L(idx(D, CRISES[i][2])) + '.' + (limTxt ? ' ' + limTxt : '')) };
  });
  const rs = RP.slice().sort((a, b) => a.eur - b.eur), r1 = rs[0], r2 = rs[1];
  const acima = lim ? RP.filter((x) => x.dd < -lim.max).length : 0;
  const cmpMsg = 'Repetidas hoje sobre as posições atuais, sem vender, as duas piores crises custariam ' + f(-r1.eur) + ' € (' + f(-r1.dd * 100, 1) + '% do património; ' + r1.nome.toLowerCase() + ') e ' + f(-r2.eur) + ' € (' + f(-r2.dd * 100, 1) + '%; ' + r2.nome.toLowerCase() + '). O simulador da página Risco, com uma queda de ' + ctx.crash + '% nas ações, dá ' + f(ctx.lossE) + ' € (' + f(ctx.lossP, 1) + '%).' +
    (lim ? ' ' + (acima ? acima + (acima === 1 ? ' crise passa' : ' crises passam') + ' o limite de ' + R0.max + '% do perfil.' : 'Nenhuma crise passa o limite de ' + R0.max + '% do perfil.') : '');

  // How much in shares fits the user's limits.
  const allocLim = lim && lim.ano !== null ? lim : null;
  const AL = allocTable(D, P.acoes, liq, allocLim), OBS = stats(D, { ob: 1 });
  const obY = OBS.years.filter((y) => !y.parcial).reduce((p, y) => (y.r < p.r ? y : p));
  const liqTxt = f(liq * 100, 0) + '%';
  const alvoA = S.perfil ? S.perfil.acoes.alvo : null;
  const alloc = AL.rows.map((r) => {
    const cell = (x) => [pc(x.S.mdd.dd), pc(x.wy.r) + ' (' + x.wy.y + ')', pc(x.S.cagr, 2)];
    const mm = cell(r.ca), o = cell(r.ob);
    const det = (x, nome) => [[nome + ': pior queda', pc(x.S.mdd.dd) + ', ' + L(x.S.mdd.p) + ' a ' + L(x.S.mdd.t), ddTone(x.S.mdd.dd) === 'bad' ? 'bad' : null], [nome + ': pior ano', x.wy.y + ', ' + pc(x.wy.r), yTone(x.wy.r) || null], [nome + ': retorno por ano', pc(x.S.cagr, 2) + ' (depois da inflação ' + pc(x.S.real, 2) + ')']]
      .concat(x.ok === null ? [] : [[nome + ': dentro dos dois limites', x.ok ? 'sim' : 'não', x.ok ? 'ok' : 'bad']]).map((q) => q.filter((v) => v !== null));
    return { lab: r.a + '%' + (r.a === alvoA ? ' (alvo)' : ''), m: mm, o, tm: [ddTone(r.ca.S.mdd.dd) || (lim ? 'ok' : ''), yTone(r.ca.wy.r) || (allocLim ? 'ok' : '')], to: [ddTone(r.ob.S.mdd.dd) || (lim ? 'ok' : ''), yTone(r.ob.wy.r) || (allocLim ? 'ok' : '')],
      tip: tip(r.a + '% em ações, ' + liqTxt + ' de liquidez, ' + f(100 - r.a - liq * 100, 0) + '% no defensivo', det(r.ca, 'Monetário').concat(det(r.ob, 'Obrigações')), 'Ações na mistura de hoje; pesos repostos uma vez por ano.' + (allocLim ? ' Limites do perfil: queda até ' + R0.max + '% e perda num ano civil até cerca de ' + R0.ano + '%.' : '')) };
  });
  const rowOf = (a) => AL.rows.find((r) => r.a === a);
  const bestTxt = (b, d) => (b === null ? 'nenhuma percentagem da tabela (menos de 40% de ações)' : (b === 65 ? '65% de ações ou mais' : 'até ' + b + '% de ações') + ' (retorno de ' + pc(rowOf(b)[d].S.cagr, 2) + ' por ano)');
  let allocMsg = '';
  if (allocLim) {
    allocMsg = 'Com a mistura de ações de hoje e ' + liqTxt + ' de liquidez, ficaram dentro dos dois limites do perfil: com o monetário como defensivo, ' + bestTxt(AL.best.ca, 'ca') + '; com obrigações do Estado da zona euro, ' + bestTxt(AL.best.ob, 'ob') + '.';
    const rA = alvoA !== null ? rowOf(alvoA) : null;
    if (rA) allocMsg += ' ' + (!rA.ca.ok && !rA.ob.ok ? 'O alvo de ' + alvoA + '% ultrapassa os limites com os dois defensivos.' : rA.ca.ok && rA.ob.ok ? 'O alvo de ' + alvoA + '% fica dentro dos limites com os dois defensivos.' : 'O alvo de ' + alvoA + '% só fica dentro dos limites com ' + (rA.ca.ok ? 'o monetário.' : 'as obrigações.'));
  } else allocMsg = 'Define em Dados a queda que aceitas e a perda num ano civil, para ver quanto em ações cabe nesses limites.';
  allocMsg += ' As obrigações amorteceram as quedas das ações, mas perderam ' + f(-obY.r * 100, 1) + '% em ' + obY.y + ' e caíram ' + f(-OBS.mdd.dd * 100, 1) + '% de ' + L(OBS.mdd.p) + ' a ' + L(OBS.mdd.t) + (OBS.mdd.rec === null ? ', sem voltar ao pico até ' + L(N) : '') + ': não protegem da inflação com subida de juros.';
  const allocNota = 'Cada linha: ações na mistura de hoje, ' + liqTxt + ' na conta' + (S.perfil ? ' (o teu alvo de liquidez)' : ' (alvo de liquidez por definir)') + ' e o resto no defensivo (com o monetário, o defensivo e a conta juntam-se).' + (lim ? ' Verde: dentro do limite; âmbar: queda entre ' + R0.min + ' e ' + R0.max + '%; vermelho: acima do limite.' : '') + ' Pior ano: só anos civis completos.';

  // Bars by calendar year.
  const allY = St.years;
  let maxP = 0.05, maxN = 0.20;
  allY.forEach((y) => { if (y.r > maxP) maxP = y.r; if (-y.r > maxN) maxN = -y.r; });
  const bars = allY.map((y) => {
    const real = y.inf === null ? null : (1 + y.r) / (1 + y.inf) - 1;
    const l = [['Retorno', pc(y.r), y.r >= 0 ? 'ok' : 'bad']];
    if (y.inf !== null) { l.push([y.parcial ? 'Inflação PT (jan. a ' + D.hicpAte + ')' : 'Inflação PT no ano', pc(y.inf)]); if (!y.parcial) l.push(['Retorno depois da inflação', pc(real), real >= 0 ? 'ok' : 'bad']); }
    l.push(['10.000 € no início do ano', f(10000 * (1 + y.r)) + ' € no fim']);
    return { y: y.y, r: y.r, up: y.r > 0 ? y.r / maxP * 100 : 0, dn: y.r < 0 ? -y.r / maxN * 100 : 0, tone: yTone(y.r) ? 'bad' : y.r < 0 ? 'neg' : y.parcial ? 'part' : 'pos',
      xl: (y.y % 5 === 0 || y === allY[0] || y === allY[allY.length - 1]) ? "'" + String(y.y).slice(2) : '',
      tip: tip(y.parcial ? y.y + ' (até ' + L(N) + ')' : String(y.y), l, yTone(y.r) ? 'Abaixo de -' + R0.ano + '%, a perda anual tolerada pelo perfil.' : '') };
  });
  const topF = maxP / (maxP + maxN);
  const limY = lim && lim.ano !== null ? (topF + lim.ano / maxN * (1 - topF)) * 100 : null;

  // Holding periods.
  const horiz = [1, 2, 3, 5, 8, 10].map((n) => {
    const R = St.roll[n], pl = R.loss / R.n;
    return { lab: n + (n === 1 ? ' ano' : ' anos'), n: String(R.n), perda: f(pl * 100, 0) + '%', real: f(R.lossR / R.nR * 100, 0) + '%', pior: pc(R.worst), p10: pc(R.p10), med: pc(R.med), tone: pl > 0.15 ? 'bad' : '',
      tip: tip('Períodos de ' + n + (n === 1 ? ' ano' : ' anos') + ': ' + labs[sel], [['Períodos (um por mês de início)', String(R.n)], ['Com perda', R.loss + ' (' + f(pl * 100, 1) + '%)', pl > 0 ? 'bad' : 'ok'], ['Com perda depois da inflação', R.lossR + ' de ' + R.nR + ' (' + f(R.lossR / R.nR * 100, 1) + '%)'], ['Pior, por ano', pc(R.worst) + ' (início em ' + L(R.wk) + ')', 'bad'], ['25% / mediana / 75%', pc(R.p25) + ' / ' + pc(R.med) + ' / ' + pc(R.p75)], ['Melhor, por ano', pc(R.best), 'ok']], 'Retornos por ano, antes de IRS.') };
  });

  // Monthly contributions through a crisis.
  const DC = dca(D, St), c0 = St.crises[0], c1 = St.crises[1];
  let wsI = 0;
  DC.forEach((d, i) => { if (d.worst < DC[wsI].worst) wsI = i; });
  const endTxt = (d, n) => (d.ends[n] === undefined ? 'n/d' : pc(d.ends[n]));
  const dcaRow = (lb, d) => ({ lab: lb, pior: pc(d.worst), meses: String(d.under), a5: endTxt(d, 60), a8: endTxt(d, 96), a10: endTxt(d, 120),
    tip: tip('Reforços desde ' + L(d.s), [['Pior momento', pc(d.worst) + ' face ao investido, em ' + L(d.wk), 'bad'], ['Meses abaixo do investido', d.under + ' de ' + (N - d.s)], ['Ao fim de 5 / 8 / 10 anos', endTxt(d, 60) + ' / ' + endTxt(d, 96) + ' / ' + endTxt(d, 120)]], 'Valor da carteira face à soma dos reforços; o mesmo valor todos os meses.') });
  const dcaRows = [dcaRow('Pico de ' + L(c0.p) + ' (' + c0.nome.toLowerCase() + ')', DC[c0.p]), dcaRow('Pico de ' + L(c1.p) + ' (' + c1.nome.toLowerCase() + ')', DC[c1.p]), dcaRow('Pior mês para começar (' + L(wsI) + ')', DC[wsI])];
  const e10 = DC.filter((d) => d.ends[120] !== undefined), b10 = e10.filter((d) => d.ends[120] < 0);
  const e5 = DC.filter((d) => d.ends[60] !== undefined), b5 = e5.filter((d) => d.ends[60] < 0);
  const w10 = e10.reduce((a, d) => Math.min(a, d.ends[120]), 0);
  const under1 = DC[c1.p].under, back1 = c1.rec !== null ? c1.rec - c1.p : null;
  const dcaMsg = 'Com reforços iguais todos os meses, o valor ficou abaixo do total investido ao fim de 5 anos em ' + b5.length + ' de ' + e5.length + ' períodos e ao fim de 10 anos em ' + b10.length + ' de ' + e10.length + (b10.length ? ' (pior: ' + pc(w10) + ')' : '') + '. Começando a reforçar no pico de ' + L(c1.p) + ', o valor esteve ' + under1 + ' meses abaixo do investido; sem reforços, a carteira ' + (back1 !== null ? 'levou ' + back1 + ' meses a voltar ao pico' : 'não voltou ao pico até ' + L(N)) + '.' + (back1 === null || under1 < back1 ? ' Manter os reforços encurtou a espera.' : '');

  // The projection against history (10-year periods): the user's scenarios, prudent / base / favourable as far as set.
  const Ac = ST.acoes.roll[10].an, Ca = stats(D, { ca: 1 }).roll[10].an, Ob = OBS.roll[10].an;
  const below = (xs, t) => xs.filter((x) => x < t / 100).length / xs.length * 100;
  const ce = S.cenario || null;
  const scen = ce ? [['prudente', ce.prudente], ['base', ce], ['favorável', ce.favoravel]].filter(([, c]) => c) : [];
  const thA = scen.map(([n, c]) => [n, c.acoes]), thD = scen.map(([n, c]) => [n, c.defensivo]);
  const row = (lb, xs, th, note) => {
    let tl = [['Períodos', String(xs.length)]];
    if (th && th.length) tl = tl.concat(th.map(([n, t]) => ['Abaixo do cenário ' + n + ' (' + f(t, 1) + '%)', f(below(xs, t), 0) + '%']));
    else tl.push(['Pior / mediana / melhor', pc(Math.min(...xs)) + ' / ' + pc(quantile(xs, 0.5)) + ' / ' + pc(Math.max(...xs))]);
    return { lab: lb, min: pc(Math.min(...xs)), p10: pc(quantile(xs, 0.1)), p25: pc(quantile(xs, 0.25)), med: pc(quantile(xs, 0.5)), p75: pc(quantile(xs, 0.75)), p90: pc(quantile(xs, 0.9)), max: pc(Math.max(...xs)),
      proj: th && th.length ? th.map(([, t]) => f(t, 1)).join(' / ') + '%' : th ? 'por definir' : 'fora da projeção', tip: tip(lb + ': períodos de 10 anos', tl, note) };
  };
  const proj = [
    row('Parte em ações (mistura atual)', Ac, thA, 'Cenários das tuas preferências (página Dados).'),
    row('Monetário (defensivo monetário e conta)', Ca, thD, 'Antes de 02/2003, EONIA menos 0,10% por ano; de 06/2014 a 07/2022 a taxa de depósito do BCE foi negativa.'),
    row('Obrigações do Estado da zona euro', Ob, null, 'Serve de comparação. Todas as maturidades, em euros.'),
  ];
  // "menos de 4,0% por ano em 30% deles, menos de 7,0% em 55% e menos de 9,0% em 70%"
  const belowTxt = (tail) => {
    const p = thA.map(([, t], i) => 'menos de ' + f(t, 1) + '%' + (i ? '' : ' por ano') + ' em ' + f(below(Ac, t), 0) + '%' + (i ? '' : tail));
    return p.length > 1 ? p.slice(0, -1).join(', ') + ' e ' + p[p.length - 1] : p[0];
  };
  const projMsg = (ce
    ? 'Em ' + Ac.length + ' períodos de 10 anos entre ' + L(0) + ' e ' + L(N) + ', a parte em ações rendeu ' + belowTxt(' deles') + ' (mediana ' + pc(quantile(Ac, 0.5)) + '). O monetário rendeu ' + pc(quantile(Ca, 0.5)) + ' por ano na mediana, ' + (quantile(Ca, 0.5) < ce.defensivo / 100 ? 'abaixo' : 'acima') + ' dos ' + f(ce.defensivo, 1) + '% do cenário base'
    : 'Em ' + Ac.length + ' períodos de 10 anos entre ' + L(0) + ' e ' + L(N) + ', a parte em ações rendeu ' + pc(quantile(Ac, 0.5)) + ' por ano na mediana e o monetário ' + pc(quantile(Ca, 0.5)) + ' (define os cenários em Dados para os comparar)') +
    '; as obrigações do Estado da zona euro, ' + pc(quantile(Ob, 0.5)) + '. A amostra começa perto do pico de 2000, o que pesa nos piores períodos.';
  const projeta = ce ? 'Histórico (' + L(0) + ' a ' + L(N) + '): em 10 anos, a parte em ações rendeu ' + belowTxt(' dos períodos') + ' (mediana ' + pc(quantile(Ac, 0.5)) + '). Detalhe na página Histórico.' : '';

  // The fall of each index in each crisis.
  const R = D.r, cr = corr(R.sp, R.eu), crOb = corr(R.aw, R.ob);
  const etf = RP.map((x) => ({ nome: x.nome, v: ['sp', 'aw', 'wd', 'eu', 'ca', 'ob'].map((k) => pc(x.comp[k])),
    tip: tip(x.nome + ': ' + L(x.p) + ' a ' + L(x.t), ['sp', 'aw', 'wd', 'eu', 'ca', 'ob'].map((k) => [SN[k] + (k === 'ca' ? ' (defensivo monetário e conta)' : k === 'ob' ? ' do Estado da zona euro' : ''), pc(x.comp[k]), x.comp[k] < 0 ? 'bad' : 'ok']).concat([['Carteira atual, sem vender', f(x.eur) + ' € (' + pc(x.dd) + ')', 'bad']]), 'Período: pico e mínimo das posições de hoje dentro da janela da crise.') }));
  const cf = RP[1], cl = RP[RP.length - 1], ci = RP.find((x) => /juros/.test(x.nome)) || cl;
  const corrMsg = 'Correlação dos retornos mensais entre o S&P 500 e o STOXX Europe 600, em euros, de ' + L(1) + ' a ' + L(N) + ': ' + f(cr, 2) + '. Nas quedas grandes caíram juntos (' + cf.nome.toLowerCase() + ': S&P 500 ' + pc(cf.comp.sp) + ', STOXX Europe 600 ' + pc(cf.comp.eu) + '); nas mais curtas e localizadas a diferença foi grande (' + cl.nome.toLowerCase() + ': S&P 500 ' + pc(cl.comp.sp) + ', STOXX Europe 600 ' + pc(cl.comp.eu) + '). Ações europeias reduzem a concentração nos EUA, não o risco de uma crise global. Obrigações do Estado da zona euro face ao FTSE All-World: correlação de ' + f(crOb, 2) + '; subiram ou caíram pouco nas quedas das ações e caíram com elas de ' + L(ci.p) + ' a ' + L(ci.t) + ' (' + ci.nome.toLowerCase() + ': ' + pc(ci.comp.ob) + '). Na ' + RP[0].nome.toLowerCase() + ', a coluna do monetário é a EONIA menos 0,10% por ano: o XEON só tem dados desde 2003.';

  const longo = D.longo.map((x) => ({ tk: x[0], ind: x[1], desde: x[2], cagr: x[3], vol: x[4], dd: x[5], ano: x[6],
    tip: tip(x[0] + ': ' + x[1], [['Desde', x[2] + (x[0] === 'LYOR' ? ' (primeiro mês com preços do fundo)' : ' (índice, antes do lançamento do fundo)')], ['Retorno por ano', x[3]], ['Volatilidade', x[4]], ['Pior queda', x[5]], ['Piores anos', x[6] + '; ' + x[7]]], x[0] === 'LYOR' ? 'Preços do próprio fundo, não do índice.' : 'Índice menos o TER do fundo, em euros, dividendos reinvestidos.') }));

  const H = D.h, n = H.length - 1, avg = Math.pow(H[n] / H[0], 12 / n) - 1, yoy = H[n] / H[n - 12] - 1, r100 = (x) => Math.round(x / 100) * 100;
  const best = AL.best, t = (b) => (b === null ? 'menos de 40%' : b === 65 ? '65% ou mais' : 'até ' + b + '%');
  const limSent = allocLim ? 'cabiam ' + t(best.ca) + ' de ações com o monetário como defensivo e ' + t(best.ob) + ' com obrigações do Estado da zona euro' : '';
  let risco = 'Repetidas hoje sobre as posições atuais, sem vender, a pior crise de ' + L(0) + ' a ' + L(N) + ' (' + r1.nome.toLowerCase() + ') custaria ' + f(-r1.eur) + ' € (' + f(-r1.dd * 100, 1) + '% do património) e a segunda (' + r2.nome.toLowerCase() + ') ' + f(-r2.eur) + ' € (' + f(-r2.dd * 100, 1) + '%).';
  if (ST.alvo) risco += ' Com o teu alvo (' + P.alvoLab.slice(5) + '), a pior queda teria sido de ' + f(-ST.alvo.mdd.dd * 100, 1) + '% e o pior ano civil de ' + f(ST.alvo.years.filter((y) => !y.parcial).reduce((a, b) => (b.r < a.r ? b : a)).r * 100, 1) + '%.';
  if (limSent) risco += ' Dentro dos dois limites do perfil, ' + limSent + '.';

  return {
    intro: 'Simulação com os retornos mensais dos índices que cada ETF acompanha, de ' + L(0) + ' a ' + L(N) + ', em euros, com o TER descontado e os dividendos reinvestidos (Curvo Backtest, dados pedidos a ' + dt(D.recolha) + '). Pesos de hoje, calculados a partir das posições, repostos uma vez por ano; o perfil personalizado escolhe a percentagem de ações e o defensivo. Inflação: HICP de Portugal (Eurostat). Antes de IRS e sem reforços, salvo no bloco dos reforços.',
    profs: ['atual', 'alvo', 'acoes', 'pers'].filter((k) => ST[k]).map((k) => ({ k, lab: labs[k], sel: k === sel })),
    sel, selLab: labs[sel], profDesc: labs[sel] + ': ' + wTxt(P[sel]) + '.' + semAcTxt, alvoLab: P.alvoLab,
    isPers: sel === 'pers', persEq: eqPct, persMax: eqMax, persDef: def,
    persNota: 'Ações ' + eqPct + '% (na mistura de hoje) · ' + (def === 'ob' ? 'obrigações do Estado da zona euro ' : 'monetário ') + f(100 - eqPct - liq * 100, 0) + '% · liquidez ' + liqTxt + ' (conta' + (S.perfil ? ', o teu alvo' : ', alvo por definir') + '). Pesos repostos uma vez por ano.',
    lateMsg: [late.series && 'As séries vão até ' + L(N) + ' e já deviam incluir ' + late.series + ': os números desta página param aí.',
      late.inflacao && 'A inflação vai até ' + D.hicpAte + ' e já devia incluir ' + late.inflacao + ': os retornos depois da inflação param aí.'].filter(Boolean).join(' '),
    flagMsg: P.flags.length ? 'Sem série histórica própria: ' + P.flags.join(', ') + '. Confirma a classificação na página Posições.' : '',
    kpis, crises, cmpMsg, cmpTone: lim ? (acima ? 'bad' : 'ok') : '',
    crisesNota: 'Colunas de perfil: pior queda dentro da janela de cada crise, com os pesos repostos uma vez por ano. Hoje, sem vender: as mesmas datas de mercado aplicadas aos euros de cada posição de hoje, sem rebalancear.' + (limTxt ? ' ' + limTxt : ''),
    alloc, allocMsg, allocNota, allocTone: allocLim ? (best.ca !== null && alvoA !== null && best.ca >= alvoA ? 'ok' : 'warn') : '',
    bars, topH: topF * 100, limY, anosChip: lim && lim.ano !== null ? bad.length + (bad.length === 1 ? ' ano' : ' anos') + ' abaixo de -' + R0.ano + '%' : '', anosTone: bad.length ? 'bad' : 'ok',
    anosNota: (limY !== null ? 'Tracejado: -' + R0.ano + '%, a perda anual tolerada pelo perfil. ' : '') + allY[allY.length - 1].y + ': até ' + L(N) + '.',
    horiz, horizNota: 'Cada linha olha para todos os períodos dessa duração entre ' + L(0) + ' e ' + L(N) + ', um por mês de início (os períodos sobrepõem-se). Inflação de Portugal até ' + D.hicpAte + '.',
    dca: dcaRows, dcaMsg, proj, projMsg, etf, corrMsg, longo,
    longoNota: 'Números das páginas do Curvo Backtest de cada fundo, desde o primeiro mês do índice até ' + L(N) + ', sem rebalanceamento nem impostos. Pior queda: do pico até voltar ao pico.',
    lims: [
      ['Dados mensais.', 'As quedas dentro do mês não aparecem: em março de 2020 o mínimo diário foi mais fundo do que o valor de fim de mês.'],
      ['Índices, não fundos.', 'Cada ETF é o seu índice menos o TER, desde antes do lançamento; ignora o resto da diferença de acompanhamento. O VWCE antes de 10/2003 é o MSCI ACWI IMI; o monetário é o XEON (correlação mensal de 0,97 com o LYOR desde 2015, retorno 0,2 pontos por ano abaixo); antes de 02/2003, a EONIA menos 0,10% por ano. As obrigações são o iBoxx € Sovereigns até 04/2009 e o Bloomberg Euro Aggregate Treasury depois (correlação mensal de 0,998 entre os dois de 05/2009 a 01/2023), menos o TER de um ETF de cada índice.'],
      ['Sem impostos nem custos.', 'Não há IRS, custos de ordem nem vendas; o rebalanceamento anual é uma aproximação de quem rebalanceia com os reforços.'],
      ['Passado não é previsão.', 'A amostra tem 28 anos e começa perto do pico de 2000. Não diz qual será a próxima crise nem quando; serve para calibrar o perfil.'],
    ],
    fonte: 'Curvo Backtest (curvo.eu/backtest): séries mensais em euros pedidas a ' + dt(D.recolha) + '; Eurostat, HICP de Portugal (prc_hicp_minr, total, 2015=100), até ' + D.hicpAte + ', e EONIA (irt_st_m, taxa overnight da área do euro), de 01/1999 a 01/2003.',
    infl: 'Com 2% de inflação (o objetivo do BCE), 10.000 € daqui a 10 anos valem cerca de ' + f(r100(10000 / Math.pow(1.02, 10))) + ' € de hoje; com a média de Portugal de ' + L(0) + ' a ' + D.hicpAte + ' (' + f(avg * 100, 2) + '% por ano, HICP do Eurostat), cerca de ' + f(r100(10000 / Math.pow(1 + avg, 10))) + ' €. Inflação dos últimos 12 meses, até ' + D.hicpAte + ': ' + f(yoy * 100, 1) + '%.',
    risco, projeta, limSent,
  };
}

// ---------- drawing ----------

const th = (cols) => `<thead><tr>${cols.map((c, i) => `<th${i ? ' class="r"' : ''}>${c}</th>`).join('')}</tr></thead>`;
const card = (title, inner, extra = '') => `<section class="hcard"><div class="hh"><h2>${title}</h2>${extra}</div>${inner}</section>`;
const tbl = (cols, rows) => `<div class="htbl"><table class="n">${th(cols)}<tbody>${rows}</tbody></table></div>`;
const msg = (t, tone = '') => (t ? `<p class="hmsg ${tone}">${esc(t)}</p>` : '');
const note = (t) => (t ? `<p class="fine">${esc(t)}</p>` : '');
const cell = (v, tone = '') => `<td class="r${tone ? ' ' + tone : ''}">${esc(v)}</td>`;

export function renderHist(el, vm) {
  const profs = vm.profs.map((p) => `<button type="button" class="seg" data-prof="${p.k}" aria-pressed="${p.sel}">${esc(p.lab)}</button>`).join('');
  const pers = vm.isPers ? `<div class="pers">
    <label class="slide"><span>Ações no perfil personalizado: <b class="n">${vm.persEq}%</b></span><input type="range" id="hEq" min="30" max="${vm.persMax}" step="5" value="${vm.persEq}" aria-label="Percentagem de ações no perfil personalizado"></label>
    <div class="segs" role="group" aria-label="Defensivo do perfil personalizado"><span>Defensivo:</span>${[['ca', 'Monetário'], ['ob', 'Obrigações do Estado da zona euro']].map(([k, l]) => `<button type="button" class="seg" data-def="${k}" aria-pressed="${vm.persDef === k}">${l}</button>`).join('')}</div>
    ${note(vm.persNota)}</div>` : '';
  const kpis = vm.kpis.map((k) => `<div class="hk"${tipAttr(k.tip)}><div class="lab">${esc(k.t)}</div><div class="fig d n">${esc(k.v)}</div><div class="sub">${esc(k.s)}</div></div>`).join('');
  const hasAlvo = !!vm.alvoLab;
  const crises = vm.crises.map((c) => `<tr${tipAttr(c.tip)}><td>${esc(c.nome)}</td><td class="n">${esc(c.per)}</td>${cell(c.a, c.ta)}${hasAlvo ? cell(c.b, c.tb) : ''}${cell(c.c, c.tc)}${cell(c.hoje)}</tr>`).join('');
  const alloc = vm.alloc.map((a) => `<tr${tipAttr(a.tip)}><td>${esc(a.lab)}</td>${cell(a.m[0], a.tm[0])}${cell(a.m[1], a.tm[1])}${cell(a.m[2])}${cell(a.o[0], a.to[0])}${cell(a.o[1], a.to[1])}${cell(a.o[2])}</tr>`).join('');
  const bars = vm.bars.map((b) => `<div class="yb"${tipAttr(b.tip)} aria-label="${b.y}: ${esc(b.tip.lines[0][1])}"><div class="yt" style="height:${vm.topH.toFixed(2)}%"><i class="${b.tone}" style="height:${b.up.toFixed(2)}%"></i></div><div class="yd" style="height:${(100 - vm.topH).toFixed(2)}%"><i class="${b.tone}" style="height:${b.dn.toFixed(2)}%"></i></div><span>${b.xl}</span></div>`).join('');
  const horiz = vm.horiz.map((h) => `<tr${tipAttr(h.tip)}><td>${h.lab}</td>${cell(h.n)}${cell(h.perda, h.tone)}${cell(h.real)}${cell(h.pior)}${cell(h.p10)}${cell(h.med)}</tr>`).join('');
  const dcaR = vm.dca.map((d) => `<tr${tipAttr(d.tip)}><td>${esc(d.lab)}</td>${cell(d.pior)}${cell(d.meses)}${cell(d.a5)}${cell(d.a8)}${cell(d.a10)}</tr>`).join('');
  const proj = vm.proj.map((q) => `<tr${tipAttr(q.tip)}><td>${esc(q.lab)}</td>${[q.min, q.p10, q.p25, q.med, q.p75, q.p90, q.max].map((v) => cell(v)).join('')}${cell(q.proj)}</tr>`).join('');
  const etf = vm.etf.map((e) => `<tr${tipAttr(e.tip)}><td>${esc(e.nome)}</td>${e.v.map((v) => cell(v)).join('')}</tr>`).join('');
  const longo = vm.longo.map((l) => `<tr${tipAttr(l.tip)}><td><b>${esc(l.tk)}</b> <span class="ind">${esc(l.ind)}</span></td><td class="r n">${esc(l.desde)}</td>${cell(l.cagr)}${cell(l.vol)}<td class="r wrap">${esc(l.dd)}</td><td class="r wrap">${esc(l.ano)}</td></tr>`).join('');
  el.innerHTML = `<p class="hhead"><span class="state none">simulação, não previsão</span></p>
<p class="lede">${esc(vm.intro)}</p>
${msg(vm.lateMsg, 'warn')}
<div class="segs" role="group" aria-label="Perfil simulado">${profs}</div>
<p class="hint">${esc(vm.profDesc)}</p>
${pers}
${vm.flagMsg ? msg(vm.flagMsg, 'warn') : ''}
<div class="hks">${kpis}</div>
${card('Queda máxima em cada crise', tbl(['Crise', 'Pico a mínimo (' + esc(vm.selLab) + ')', 'Carteira atual'].concat(hasAlvo ? [esc(vm.alvoLab)] : []).concat(['Só ações', 'Hoje, sem vender']), crises) + note(vm.crisesNota) + msg(vm.cmpMsg, vm.cmpTone))}
${card('Quanto em ações cabe nos limites do perfil', tbl(['Ações', 'Monetário: pior queda', 'Pior ano', 'Retorno por ano', 'Obrigações: pior queda', 'Pior ano', 'Retorno por ano'], alloc) + note(vm.allocNota) + msg(vm.allocMsg, vm.allocTone))}
${card('Retorno por ano civil: ' + esc(vm.selLab), `<div class="ybars">${bars}${vm.limY !== null ? `<div class="ylim" style="top:${vm.limY.toFixed(2)}%"></div>` : ''}</div>` + note(vm.anosNota), vm.anosChip ? `<span class="state ${vm.anosTone}">${esc(vm.anosChip)}</span>` : '')}
${card('Quanto tempo foi preciso ficar investido: ' + esc(vm.selLab), tbl(['Período', 'Períodos analisados', 'Com perda', 'Com perda depois da inflação', 'Pior, por ano', '10% piores, até', 'Mediana, por ano'], horiz) + note(vm.horizNota))}
${card('Reforços mensais ao longo de uma crise: ' + esc(vm.selLab), tbl(['Começar a reforçar em', 'Pior momento face ao investido', 'Meses abaixo do investido', 'Ao fim de 5 anos', '8 anos', '10 anos'], dcaR) + msg(vm.dcaMsg))}
${card('A projeção face ao histórico (períodos de 10 anos)', tbl(['Retorno por ano em 10 anos', 'Pior', '10%', '25%', 'Mediana', '75%', '90%', 'Melhor', 'Cenários'], proj) + msg(vm.projMsg))}
${card('Queda de cada índice nas crises', tbl(['Crise', 'S&amp;P 500', 'FTSE All-World', 'MSCI World', 'STOXX Europe 600', 'Monetário', 'Obrigações'], etf) + msg(vm.corrMsg))}
${card('Histórico longo de cada ETF', tbl(['ETF', 'Desde', 'Retorno por ano', 'Volatilidade', 'Pior queda', 'Pior ano'], longo) + note(vm.longoNota))}
<div class="lims">${vm.lims.map(([t, x]) => `<p><b>${esc(t)}</b> ${esc(x)}</p>`).join('')}</div>
<p class="fine"><b>Fontes:</b> ${esc(vm.fonte)}</p>`;
}

export function renderHistMissing(el, why) {
  el.innerHTML = `<div class="empty"><p>${why}</p></div>`;
}
