// The calculations of the "Carteira TR" tool, ported with the same arithmetic so that the same data gives the same
// numbers. Pure functions: no DOM, no storage. Nothing personal lives here: every choice of the user (profile, plan,
// emergency fund, scenario) arrives as a parameter from settings.js. Only public facts stay in code: Portuguese tax law
// (28%, exclusion by holding period) and the instrument facts in instruments.js.
//
// The model M, as the CSV import and the demo build it:
//   { ref: 'YYYY-MM-DD' (last movement), precos: { ISIN: { p, d, h? (HH:MM of a quote), src } }, nomes: { ISIN: name },
//     tx:  [{ d, t: 'B' | 'S', isin, un, amt (total, costs included), fee, tax }],
//     mov: [{ d, t: 'DEP' | 'LEV' | 'JUR' | 'DIV' | other, v (signed euros) }] }
//   depLiq, the money put in: deposits less withdrawals, plus every other movement of the account (a card payment takes
//   money out, a refund puts it back), so that only the investments and the interest make the return.

export const IRS = 0.28; // autonomous rate on capital gains and interest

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
// + 2 years + 1 day), 20% after 5 and 30% after 8, on the exact date.
export function excl(dAq, d) { if (d >= addY(dAq, 8)) return 0.3; if (d >= addY(dAq, 5)) return 0.2; if (d >= addY(dAq, 2, 1)) return 0.1; return 0; }

// Account balance up to a date, inclusive; without a date, to the end.
export function saldoAte(M, ate) {
  let c = 0;
  M.mov.forEach((m) => { if (!ate || m.d <= ate) c += m.v; });
  M.tx.forEach((t) => { if (!ate || t.d <= ate) c += t.t === 'B' ? -t.amt : t.amt - (t.fee || 0); });
  return r2(c);
}

// Positions by FIFO lots, values at the latest prices, cash, deposits, interest, gains and the latent tax.
// inst(isin, name) gives the instrument facts (instruments.js).
export function calc(M, inst) {
  const tx = M.tx.map((t, i) => ({ ...t, i }));
  // FIFO per ISIN; on the same day, buys before sells.
  tx.sort((a, b) => { if (a.d !== b.d) return a.d < b.d ? -1 : 1; if (a.t !== b.t) return a.t === 'B' ? -1 : 1; return a.i - b.i; });
  const open = {}, lots = [], realized = [], short = [];
  let n = 0;
  tx.forEach((t) => {
    if (t.t === 'B') { n++; const L = { n, d: t.d, isin: t.isin, un: t.un, custo: t.amt, fee: t.fee || 0 }; lots.push(L); (open[t.isin] = open[t.isin] || []).push(L); return; }
    let q = t.un;
    (open[t.isin] || []).forEach((L) => {
      if (q <= 1e-9 || L.un <= 1e-9) return;
      const take = Math.min(q, L.un), cost = L.custo * take / L.un, k = take / t.un;
      realized.push({ d: t.d, ano: t.d.slice(0, 4), n: L.n, isin: t.isin, un: take, dAq: L.d, aq: cost, rea: t.amt * k, fee: (t.fee || 0) * k, excl: excl(L.d, t.d) });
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
    return { isin, tk: I.tk, nome: I.nome, classe: I.classe, eua: I.eua, ter: I.ter, auto: I.auto || '', un: p.un, custo: r2(p.custo), preco: pr.p, pd: pr.d, ph: pr.h || null, psrc: pr.src, valor, lots: p.lots };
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
  openLots.forEach((L) => { taxable += (L.valor - L.custo) * (1 - excl(L.d, av)); });
  const jurMes = Object.keys(jm).sort().map((k) => ({ k, lab: mLab(k + '-01', 0), v: r2(jm[k]) }));
  return {
    ref, av, pos: ps, posBy, lots, openLots, tx, realized, short,
    AC, DV, CASH: cash, T, dep: r2(dep), lev: r2(lev), depLiq: r2(dep - lev + out), jur: r2(jur), div: r2(div), out: r2(out),
    eqCost: r2(eqCost), dvCost: r2(dvCost), eqGain: r2(AC - eqCost), dvGain: r2(DV - dvCost), gain: r2(AC + DV - eqCost - dvCost),
    taxable, irs: Math.max(0, IRS * taxable), usac, usEst, jurMes,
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

// How the plan has gone since it started, measured in the transactions: what went to the defensive ETF against what
// the plan foresaw, equity bought outside the plan's equity ETF, deposits and withdrawals in the period.
//   plano = { inicio, mensal, defIsin, acoesIsin, fase1 }
export function planExec(C, M, plano, inst) {
  const r = { def: 0, eq: {}, eqTot: 0, fora: [], dep: 0, lev: 0, nMes: 0, prev: 0, txt: '' };
  if (!plano || !plano.inicio || C.ref < plano.inicio) return r;
  const a = C.ref.split('-'), b = plano.inicio.split('-');
  r.nMes = (+a[0] - +b[0]) * 12 + (+a[1] - +b[1]) + 1;
  r.prev = plano.mensal * r.nMes;
  C.tx.forEach((t) => {
    if (t.t !== 'B' || t.d < plano.inicio) return;
    const I = inst(t.isin, (M.nomes || {})[t.isin]);
    if (t.isin === plano.defIsin) r.def += t.amt;
    else if (I.classe === 'Ações') { r.eq[I.tk] = (r.eq[I.tk] || 0) + t.amt; r.eqTot += t.amt; if (t.isin !== plano.acoesIsin && r.fora.indexOf(I.tk) < 0) r.fora.push(I.tk); }
  });
  M.mov.forEach((m) => { if (m.d >= plano.inicio) { if (m.t === 'DEP') r.dep += m.v; else if (m.t === 'LEV') r.lev -= m.v; } });
  r.ok = r.def >= r.prev - 0.005 && !r.eqTot;
  const tkDef = inst(plano.defIsin).tk, tkEq = inst(plano.acoesIsin).tk;
  const eqTxt = Object.keys(r.eq).map((k) => k + ' ' + fmt(r.eq[k], 2) + ' €').join(', ');
  r.txt = 'Desde ' + dt(plano.inicio) + ' (' + r.nMes + (r.nMes === 1 ? ' mês iniciado' : ' meses iniciados') + '): ' + fmt(r.def, 2) + ' € em ' + tkDef + ', para ' + fmt(r.prev, 2) + ' € previstos' + (plano.fase1 ? ' na fase 1' : '') +
    (r.eqTot ? '; ' + fmt(r.eqTot, 2) + ' € em ações (' + eqTxt + ')' + (r.fora.length ? ', fora do ETF de reforço (' + tkEq + ')' : '') : '') + '. Depósitos no período: ' + fmt(r.dep, 2) + ' €' + (r.lev ? '; levantamentos: ' + fmt(r.lev, 2) + ' €' : '') + '.';
  return r;
}
