// The calculations of the "Carteira TR" tool, ported with the same arithmetic so that the same data gives the same
// numbers. Pure functions: no DOM, no storage. Nothing personal lives here: every choice of the user (profile, plan,
// emergency fund, scenario, residence) arrives as a parameter from settings.js. Only public facts stay in code:
// Portuguese tax law (the rates, in residencia.js, and the exclusion by holding period) and the facts in instruments.js.
//
// The model M, as the CSV import and the demo build it:
//   { ref: 'YYYY-MM-DD' (last movement), precos: { ISIN: { p, d, h? (HH:MM of a quote), src } }, nomes: { ISIN: name },
//     classes: { ISIN: asset_class of the export (FUND, STOCK, DERIVATIVE...) }, absent in data read before 2026-12-22,
//     tx:  [{ d, t: 'B' | 'S', isin, un, amt (total, costs included), fee, tax, ent? (the type of a row that brought
//           units without a buy: saveback, an offer, a transfer in) }],  in a sale amt is gross and fee includes tax
//     mov: [{ d, t: 'DEP' | 'LEV' | 'JUR' | 'DIV' | other, v (signed euros), isin? (of what paid a DIV) }] }
//   depLiq, the money put in: deposits less withdrawals, plus every other movement of the account (a card payment takes
//   money out, a refund puts it back), so that only the investments and the interest make the return.

import { CONTINENTE } from './residencia.js';

export const IRS = CONTINENTE.mais; // autonomous rate on capital gains and interest in mainland Portugal

// Numbers in pt-PT: 1.234,56 (no grouping library, so every browser and Node give the same text). Rounded on the
// decimal value, half away from zero (1,005 is 1,01, which toFixed alone writes 1,00), and a value that rounds to zero
// has no sign.
export function fmt(n, d = 0) {
  const k = 10 ** d, a = Math.round(Number((Math.abs(n) * k).toPrecision(15))) / k;
  const s = a.toFixed(d).split('.');
  s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 && a !== 0 ? '-' : '') + s.join(',');
}
export const pct = (v, d = 1) => fmt(v, d) + '%';
export const sg = (v) => (v >= 0 ? '+' : '') + fmt(v, 2);
export function dt(iso) { const p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
export function r2(x) { return Math.round(x * 100 + (x >= 0 ? 1e-7 : -1e-7)) / 100; }
export function addY(iso, y, d = 0) { const p = iso.split('-'); return new Date(Date.UTC(+p[0] + y, +p[1] - 1, +p[2] + d)).toISOString().slice(0, 10); }
export function addM(iso, m) { const p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1 + m, Math.min(+p[2], 28))).toISOString().slice(0, 10); }
const MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
export function mLab(iso, add = 0) {
  const p = iso.split('-'), k = (+p[1] - 1) + add, y = +p[0] + Math.floor(k / 12);
  return MONTHS[((k % 12) + 12) % 12] + ' ' + y;
}
export function days(a, b) {
  const p = a.split('-'), q = b.split('-');
  return Math.round((Date.UTC(+q[0], +q[1] - 1, +q[2]) - Date.UTC(+p[0], +p[1] - 1, +p[2])) / 86400000);
}
export function isoToday(now = new Date()) {
  return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
}

// Exclusion by holding period (Portuguese law for gains on securities held long): 10% after 2 years (purchase date
// + 2 years + 1 day), 20% after 5 and 30% after 8, on the exact date. Only for securities admitted to trading and units
// of open funds (CIRS art. 43, no. 5, on the gains of art. 10, no. 1, b)): sx, a lot outside it, gets none.
// The export's asset classes that keep it; any other one (DERIVATIVE, ETC, a class not known yet) does not. A position
// without a class (data read before the classes were kept, the demo) keeps it.
export const COM_EXCL = new Set(['FUND', 'ETF', 'STOCK', 'BOND']);
export const semExcl = (ac) => !!ac && !COM_EXCL.has(String(ac).toUpperCase());
export function excl(dAq, d, sx = false) { if (sx) return 0; if (d >= addY(dAq, 8)) return 0.3; if (d >= addY(dAq, 5)) return 0.2; if (d >= addY(dAq, 2, 1)) return 0.1; return 0; }

// Account balance up to a date, inclusive; without a date, to the end.
export function saldoAte(M, ate) {
  let c = 0;
  M.mov.forEach((m) => { if (!ate || m.d <= ate) c += m.v; });
  M.tx.forEach((t) => { if (!ate || t.d <= ate) c += t.t === 'B' ? -t.amt : t.amt - (t.fee || 0); });
  return r2(c);
}

// The return a year that counts when each euro went in or out (TIR, the rate XIRR gives in a spreadsheet): the yearly
// rate at which the money put in (every movement of the account except interest and dividends, as in depLiq) grows into
// the total T on the date d. A fraction; null with less than a year since the first movement, because a few months made
// into a year say nothing, and when no rate, or more than one, solves it.
export function tir(mov, T, d) {
  const day = {}; // by day: an account used for card payments has thousands
  mov.forEach((m) => { if (m.t !== 'JUR' && m.t !== 'DIV' && m.v && m.d <= d) day[m.d] = (day[m.d] || 0) + m.v; });
  const fl = Object.keys(day).sort().map((k) => [days(k, d) / 365, day[k]]);
  if (!fl.length || fl[0][0] < 1) return null;
  const g = (x) => fl.reduce((a, [y, v]) => a + v * Math.exp(x * y), -T); // x = ln(1 + rate)
  const LO = Math.log(0.001), HI = Math.log(11), N = 160, at = (i) => LO + (HI - LO) * i / N; // from -99,9% to +1000%
  let k = -1;
  for (let i = 0; i < N; i++) if (g(at(i)) < 0 !== g(at(i + 1)) < 0) { if (k >= 0) return null; k = i; }
  if (k < 0) return null;
  let a = at(k), b = at(k + 1);
  const neg = g(a) < 0;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (g(m) < 0 === neg) a = m; else b = m; }
  return Math.exp((a + b) / 2) - 1;
}

// Positions by FIFO lots, values at the latest prices, cash, deposits, interest, gains and the latent tax.
// inst(isin, name) gives the instrument facts (instruments.js).
// taxas: the rates of the user's residence (residencia.js taxasDe); they go with the result, as C.taxas.
export function calc(M, inst, taxas = CONTINENTE) {
  const tx = M.tx.map((t, i) => ({ ...t, i }));
  // FIFO per ISIN; on the same day, buys before sells. Of each sale (venda), the part of each lot: aq has the costs of
  // buying in it (cAq, apart, for the IRS form).
  tx.sort((a, b) => { if (a.d !== b.d) return a.d < b.d ? -1 : 1; if (a.t !== b.t) return a.t === 'B' ? -1 : 1; return a.i - b.i; });
  const open = {}, lots = [], realized = [], short = [], cls = M.classes || {};
  let n = 0;
  tx.forEach((t) => {
    if (t.t === 'B') { n++; const L = { n, d: t.d, isin: t.isin, sx: semExcl(cls[t.isin]), un: t.un, custo: t.amt, fee: t.fee || 0, un0: t.un, custos: (t.fee || 0) + (t.tax || 0) }; lots.push(L); (open[t.isin] = open[t.isin] || []).push(L); return; }
    let q = t.un;
    (open[t.isin] || []).forEach((L) => {
      if (q <= 1e-9 || L.un <= 1e-9) return;
      const take = Math.min(q, L.un), cost = L.custo * take / L.un, k = take / t.un;
      realized.push({ d: t.d, ano: t.d.slice(0, 4), n: L.n, isin: t.isin, un: take, dAq: L.d, aq: cost, rea: t.amt * k, fee: (t.fee || 0) * k, excl: excl(L.d, t.d, L.sx), sx: L.sx, venda: t.i, cAq: L.custos * take / L.un0 });
      L.custo -= cost; L.un -= take; q -= take;
      if (L.un < 1e-9) { L.un = 0; L.custo = 0; }
    });
    if (q > 1e-6) short.push({ d: t.d, isin: t.isin, un: q });
  });
  const openLots = lots.filter((L) => L.un > 1e-9);
  const pos = {}, order = [];
  openLots.forEach((L) => {
    if (!pos[L.isin]) { pos[L.isin] = { isin: L.isin, un: 0, custo: 0, lots: [] }; order.push(L.isin); }
    pos[L.isin].un += L.un; pos[L.isin].custo += L.custo; pos[L.isin].lots.push(L);
  });
  const ps = order.map((isin) => {
    const p = pos[isin], I = inst(isin, (M.nomes || {})[isin]);
    let pr = (M.precos || {})[isin];
    if (!pr) tx.forEach((t) => { if (t.isin === isin && t.t === 'B') pr = { p: t.amt / t.un, d: t.d, src: 'compra (com custos)' }; });
    const valor = r2(p.un * pr.p);
    p.lots.forEach((L) => { L.valor = valor * L.un / p.un; });
    return { isin, tk: I.tk, nome: I.nome, classe: I.classe, acao: !!I.acao, ac: cls[isin] || '', sx: semExcl(cls[isin]), eua: I.eua, ter: I.ter, auto: I.auto || '', un: p.un, custo: r2(p.custo), preco: pr.p, pd: pr.d, ph: pr.h || null, psrc: pr.src, valor, lots: p.lots };
  });
  ps.sort((a, b) => (a.classe === 'Ações' ? 0 : 1) - (b.classe === 'Ações' ? 0 : 1));
  const posBy = {};
  ps.forEach((p) => { posBy[p.isin] = p; });
  let dep = 0, lev = 0, jur = 0, div = 0, out = 0;
  const jm = {};
  M.mov.forEach((m) => {
    if (m.t === 'DEP') dep += m.v; else if (m.t === 'LEV') lev -= m.v; else if (m.t === 'JUR') { jur += m.v; const k = m.d.slice(0, 7); jm[k] = (jm[k] || 0) + m.v; } else if (m.t === 'DIV') div += m.v; else out += m.v;
  });
  let cash = saldoAte(M);
  let AC = 0, DV = 0, eqCost = 0, dvCost = 0, usac = 0, usEst = false;
  ps.forEach((p) => {
    if (p.classe === 'Ações') { AC += p.valor; eqCost += p.custo; if (p.eua === null) usEst = true; usac += p.valor * (p.eua === null ? 60 : p.eua) / 100; }
    else { DV += p.valor; dvCost += p.custo; }
  });
  cash = r2(cash); AC = r2(AC); DV = r2(DV);
  const T = r2(AC + DV + cash), ref = M.ref;
  // Valuation date: the oldest price in use, never before the last movement. Values are of that date, so the latent
  // tax and the exclusion by holding period are too.
  let av = null;
  ps.forEach((p) => { if (av === null || p.pd < av) av = p.pd; });
  if (av === null || av < ref) av = ref;
  let taxable = 0;
  openLots.forEach((L) => { taxable += (L.valor - L.custo) * (1 - excl(L.d, av, L.sx)); });
  const jurMes = Object.keys(jm).sort().map((k) => ({ k, lab: mLab(k + '-01', 0), v: r2(jm[k]) }));
  return {
    ref, av, pos: ps, posBy, lots, openLots, tx, realized, short,
    temAcoes: tx.some((t) => !!inst(t.isin, (M.nomes || {})[t.isin]).acao), // shares of companies, held or sold since
    AC, DV, CASH: cash, T, dep: r2(dep), lev: r2(lev), depLiq: r2(dep - lev + out), jur: r2(jur), div: r2(div), out: r2(out),
    eqCost: r2(eqCost), dvCost: r2(dvCost), eqGain: r2(AC - eqCost), dvGain: r2(DV - dvCost), gain: r2(AC + DV - eqCost - dvCost),
    taxable, taxas, irs: Math.max(0, taxas.mais * taxable), usac, usEst, jurMes, tir: tir(M.mov, T, av),
  };
}

// Month by month projection from today's values. Each month every class grows at its scenario return, then the
// monthly amount goes in: while the plan has a first phase and the defensive class is below its target, all of it
// goes to the defensive class; otherwise it is split by the profile's targets.
//   cfg = { mensal, ra, rd, rc (yearly returns, fractions), fase1 (boolean), alvoDef (fraction), split: { a, d, c } }
export function projM(C, cfg, nM) {
  const tm = (r) => Math.pow(1 + r, 1 / 12) - 1;
  const ma = tm(cfg.ra), md = tm(cfg.rd), mc = tm(cfg.rc), ref = cfg.mensal;
  let A = C.AC, D = C.DV, K = C.CASH;
  const pts = [{ A, D, C: K, T: A + D + K }];
  for (let m = 1; m <= nM; m++) {
    A = A * (1 + ma); D = D * (1 + md); K = K * (1 + mc);
    if (cfg.fase1 && D < cfg.alvoDef * (A + D + K + ref)) { D += ref; }
    else { A += ref * cfg.split.a; D += ref * cfg.split.d; K += ref * cfg.split.c; }
    pts.push({ A, D, C: K, T: A + D + K });
  }
  return pts;
}

// The buys of the one-off reinforcements the user recorded (settings `pontuais`: { d, v, compras: { ISIN: euros } }).
// For each ETF, the buys from a week before the record to a month after it whose sum is the nearest to the amount
// recorded, within 10% (or 5 €): so a monthly buy of the plan is not taken for it, and an order made in two parts is
// found. fora: the set of those buys; lista: per record, whether all or some of it was bought.
export function comprasPontuais(tx, pontuais) {
  const fora = new Set();
  const lista = (pontuais || []).map((p) => {
    const de = addY(p.d, 0, -7), ate = addY(p.d, 0, 31), feitas = Object.entries(p.compras).map(([isin, v]) => {
      const c = tx.filter((t) => t.t === 'B' && !t.ent && t.isin === isin && t.d >= de && t.d <= ate && !fora.has(t))
        .sort((a, b) => Math.abs(days(p.d, a.d)) - Math.abs(days(p.d, b.d))).slice(0, 10);
      let best = null;
      for (let m = 1; m < 1 << c.length; m++) {
        const b = c.filter((_, i) => m >> i & 1), dif = Math.abs(b.reduce((a, t) => a + t.amt, 0) - v);
        if (dif <= Math.max(5, v * 0.1) && (!best || dif < best.dif - 0.005)) best = { b, dif };
      }
      if (best) best.b.forEach((t) => fora.add(t));
      return !!best;
    });
    return { todas: feitas.every(Boolean), alguma: feitas.some(Boolean) };
  });
  return { fora, lista };
}

// How the plan has gone since it started, measured in the transactions: what went to the defensive ETF and to shares
// against what the plan foresaw for each, deposits and withdrawals in the period. The plan is read month by month:
//   - in phase 1 (fase1, while the defensive class is under its target) all of the amount goes to the defensive ETF;
//     otherwise it is split by the targets of the profile (pf), and the account's part needs no buy;
//   - the weight that decides the phase is the one before the month's buys, at today's prices. Within 3 points of the
//     target (about what a 20% move in shares does to it) the prices of that day could tell otherwise, so the month
//     counts as the phase its buys fit best;
//   - the month under way, and a first month that starts after day 1, count only for what they already show.
// In line: no class short of its amount, shares not above theirs and none outside the plan's ETF. More than planned in
// the defensive ETF is not a deviation. 1 € a month is allowed for the cost of an order. Without the profile there is
// no split to compare with (ok and prev are null), unless the plan has a phase 1. The buys of a one-off reinforcement the
// user recorded (pontuais) are no part of the plan: they count for the weights only.
//   plano = { inicio, mensal, defIsin, acoesIsin, fase1 }; conta = months that count; fase1 = all of them in phase 1
export function planExec(C, M, plano, inst, pf, pontuais) {
  const r = { def: 0, eq: {}, eqTot: 0, fora: [], dep: 0, lev: 0, nMes: 0, conta: 0, prev: 0, prevEq: 0, fase1: !!(plano && plano.fase1), ok: null, txt: '' };
  if (!plano || !plano.inicio || C.ref < plano.inicio) return r;
  const a = C.ref.split('-'), b = plano.inicio.split('-'), by = {};
  r.nMes = (+a[0] - +b[0]) * 12 + (+a[1] - +b[1]) + 1;
  const fora = comprasPontuais(C.tx, pontuais).fora;
  let pont = 0;
  C.tx.forEach((t) => {
    if (t.t !== 'B' || t.ent || t.d < plano.inicio) return; // units that came without a buy are no contribution
    if (fora.has(t)) { pont += t.amt; return; }
    const I = inst(t.isin, (M.nomes || {})[t.isin]), k = t.d.slice(0, 7), m = (by[k] = by[k] || { d: 0, e: 0 });
    if (t.isin === plano.defIsin) { r.def += t.amt; m.d += t.amt; }
    else if (I.classe === 'Ações') { r.eq[I.tk] = (r.eq[I.tk] || 0) + t.amt; r.eqTot += t.amt; m.e += t.amt; if (t.isin !== plano.acoesIsin && r.fora.indexOf(I.tk) < 0) r.fora.push(I.tk); }
  });
  M.mov.forEach((m) => { if (m.d >= plano.inicio) { if (m.t === 'DEP') r.dep += m.v; else if (m.t === 'LEV') r.lev -= m.v; } });

  // The weight of the defensive class before a date, in %, at the prices in use.
  const px = {};
  C.tx.forEach((t) => { if (t.t === 'B') px[t.isin] = t.amt / t.un; });
  Object.keys(px).forEach((i) => { const p = (M.precos || {})[i]; if (p) px[i] = p.p; });
  const pesoDef = (d) => {
    let D = 0, A = 0;
    C.tx.forEach((t) => { if (t.d < d) { const v = (t.t === 'B' ? 1 : -1) * t.un * (px[t.isin] || 0); if (inst(t.isin, (M.nomes || {})[t.isin]).classe === 'Ações') A += v; else D += v; } });
    const T = A + D + saldoAte(M, addY(d, 0, -1));
    return T > 0 ? D / T * 100 : 0;
  };

  const V = plano.mensal, vD = pf ? V * pf.defensivo.alvo / 100 : 0, vA = pf ? V * pf.acoes.alvo / 100 : 0;
  let n1 = 0, n2 = 0, falta = '';
  for (let i = 0; i < r.nMes; i++) {
    const m01 = addM(plano.inicio.slice(0, 8) + '01', i), c = by[m01.slice(0, 7)] || { d: 0, e: 0 };
    const curso = i === r.nMes - 1, aberto = curso || (i === 0 && b[2] !== '01');
    let f1 = !!plano.fase1;
    if (f1 && pf) {
      const w = pesoDef(i ? m01 : plano.inicio), alvo = pf.defensivo.alvo;
      f1 = w < alvo;
      if (Math.abs(w - alvo) <= 3 && (c.d || c.e)) {
        const dif = (v, x) => (aberto && !x ? 0 : Math.abs(x - v));
        f1 = Math.abs(c.d - V) + c.e <= dif(vD, c.d) + dif(vA, c.e);
      }
    }
    if (!f1 && !pf) { if (!aberto || c.d || c.e) { n2++; r.conta++; } continue; }
    const todo = !aberto || c.d + c.e >= (f1 ? 0.01 : vD + vA - 1); // the month's buys are all there
    const temD = todo || c.d > 0, temE = todo || c.e > 0;
    if (curso && !c.d && !c.e) falta = ' O reforço de ' + mLab(m01) + ' ainda não aparece no CSV.';
    else if (curso && !f1 && ((vD && !temD) || (vA && !temE))) falta = ' O reforço de ' + mLab(m01) + ' ainda só aparece em parte no CSV.';
    if (!temD && !temE) continue;
    r.conta++;
    if (f1) { n1++; r.prev += V; } else { n2++; if (temD) r.prev += vD; if (temE) r.prevEq += vA; }
  }
  const semPerfil = !pf && !plano.fase1, tol = r.conta + 0.005;
  if (semPerfil) r.prev = r.prevEq = null;
  else if (r.conta) r.ok = r.def >= r.prev - tol && Math.abs(r.eqTot - r.prevEq) <= tol && !r.fora.length;
  r.fase1 = !!plano.fase1 && !n2;

  const tkDef = inst(plano.defIsin).tk, tkEq = inst(plano.acoesIsin).tk, eur = (v) => fmt(v, 2) + ' €', meses = (n) => n + (n === 1 ? ' mês' : ' meses');
  const eqTxt = Object.keys(r.eq).map((k) => k + ' ' + eur(r.eq[k])).join(', ');
  r.txt = 'Desde ' + dt(plano.inicio) + ' (' + r.nMes + (r.nMes === 1 ? ' mês iniciado' : ' meses iniciados') + '): ' + eur(r.def) + ' em ' + tkDef + (semPerfil ? '' : ', para ' + eur(r.prev) + ' previstos' + (r.fase1 ? ' na fase 1' : '')) +
    (r.eqTot || r.prevEq ? '; ' + eur(r.eqTot) + ' em ações' + (eqTxt ? ' (' + eqTxt + ')' : '') + (r.prevEq ? ', para ' + eur(r.prevEq) + ' previstos em ' + tkEq + (r.fora.length ? '; ' + r.fora.join(', ') + ' fora do ETF de reforço' : '') : r.fora.length ? ', fora do ETF de reforço (' + tkEq + ')' : '') : '') + '.' +
    (semPerfil ? ' Define o perfil em Dados para ver o previsto.' : plano.fase1 && n2 ? (n1 ? ' Contam ' + meses(n1) + ' da fase 1 e ' + n2 : n2 === 1 ? ' Conta 1 mês' : ' Contam ' + meses(n2)) + ' com o reforço dividido pelos alvos.' : '') + falta +
    (pont ? ' À parte, ' + eur(pont) + ' de reforços pontuais registados.' : '') +
    ' Depósitos no período: ' + eur(r.dep) + (r.lev ? '; levantamentos: ' + eur(r.lev) : '') + '.';
  return r;
}
