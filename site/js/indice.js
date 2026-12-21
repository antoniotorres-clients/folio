// The portfolio against one world ETF, in Evolução: the same share buys made in the FTSE All-World, and every deposit put
// in it, valued at the end of the last month that has the index series of Histórico and the close of every ETF held. The
// series are monthly and the movements have a day, so a buy's own price says where in its month the market was: with the
// month ends alone the error reaches 12% on one deposit of March 2020, with the buy prices about 2% at worst (99% within
// 1,2%, on random portfolios at real closes). Nothing is asked from anyone: it uses what the browser already has.
import { fmt, dt, addY, r2, tir, saldoAte } from './engine.js';
import { histMap } from './historico.js';
import { mktAt } from './evolucao.js';

// A difference within this part of the replay's value is the calculation's own error, so no winner is named. The second
// is for when less than half of the share buys is in ETFs with an index series of their own.
export const MARGEM = 0.015, MARGEM_SEM = 0.03;
const SALTO = 0.25; // a price this far from the month's own line is not a market price (free units, a corporate action)
const SERIES_ACOES = new Set(['sp', 'aw', 'wd', 'eu']);

const DIA = 864e5, dn = (d) => Date.parse(d + 'T00:00:00Z') / DIA;
const eom = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10);

// The index's level on any day from the first whole month of the series: known at each month end, and on the day of each
// buy or sale of an ETF with its own series, from the price paid; in between, at an even pace. usado(t): whether that
// trade's price was used.
export function nivelDe(D, txs, F) {
  const V = {}, N = D.r.aw.length;
  const lev = (k) => { if (!V[k]) { V[k] = [1]; D.r[k].forEach((x, i) => V[k].push(V[k][i] * (1 + x))); } return V[k]; };
  const ix = (d) => +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1 - D.m0, aw = lev('aw');
  const reta = (a, b, x) => (b[0] === a[0] ? a[1] : a[1] * (b[1] / a[1]) ** ((x - a[0]) / (b[0] - a[0])));
  const mes = (d) => { const i = ix(d), fim = eom(d.slice(0, 7)), e = dn(fim); return [[e - +fim.slice(8), aw[i - 1]], [e, aw[i]]]; };
  const dias = {}, usados = new Set();
  txs.forEach((t) => {
    const h = histMap(t.isin, 'Ações'), i = ix(t.d);
    if (!h.own || !SERIES_ACOES.has(h.k) || !D.r[h.k] || i < 1 || i > N) return;
    const f = F[t.isin] || {}, m = Object.keys(f).filter((q) => f[q] > 0 && ix(q) >= 1 && ix(q) <= N).sort().at(-1);
    if (!m) return;
    // The ETF's price at the end of the month of the trade: a known close, taken there by its own series.
    const v = lev(h.k), fim = f[m] * v[i] / v[ix(m)], p = (t.t === 'B' ? t.amt - (t.fee || 0) - (t.tax || 0) : t.amt) / t.un, n = aw[i] * p / fim, [a, b] = mes(t.d);
    if (!(n > 0) || Math.abs(n / reta(a, b, dn(t.d)) - 1) > SALTO) return;
    (dias[t.d] = dias[t.d] || []).push(n);
    usados.add(t);
  });
  const porMes = {};
  Object.keys(dias).sort().forEach((d) => { (porMes[d.slice(0, 7)] = porMes[d.slice(0, 7)] || []).push([dn(d), dias[d].reduce((s, x) => s + x, 0) / dias[d].length]); });
  const nivel = (d) => {
    const x = dn(d);
    let [a, b] = mes(d);
    for (const k of porMes[d.slice(0, 7)] || []) { if (k[0] <= x) a = k; else { b = k; break; } }
    return reta(a, b, x);
  };
  return { nivel, usado: (t) => usados.has(t), ix, N, fimDe: (i) => aw[i] };
}

// D: the series (historico.js prepare); F: the monthly closes, { ISIN: { 'YYYY-MM': close } }. null when there is nothing
// to compare: no series, no month with every close, no share buy, or units sold that the CSV never bought.
export function indiceVM(C, M, inst, D, F) {
  if (!D || !D.r || !D.r.aw || !F || !C.tx.length) return null;
  const nomes = M.nomes || {}, eq = (isin) => inst(isin, nomes[isin]).classe === 'Ações';
  // The last whole month up to the last movement, as in Evolução, with the series and every close.
  const mk = (i) => { const m = D.m0 + i; return Math.floor(m / 12) + '-' + String(m % 12 + 1).padStart(2, '0'); };
  const ref = addY(C.ref, 0, 1), first = C.tx[0].d;
  let e = Math.min(D.r.aw.length, +ref.slice(0, 4) * 12 + +ref.slice(5, 7) - 1 - D.m0 - 1);
  while (e > 0 && eom(mk(e)) >= first && mktAt(C.tx, mk(e), F) === null) e--;
  if (e <= 0 || eom(mk(e)) < first) return null;
  const ym = mk(e), E = eom(ym), tx = C.tx.filter((t) => t.d <= E), mov = M.mov.filter((m) => m.d <= E).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const L = nivelDe(D, tx, F);
  if (L.ix(first) < 1 || (mov.length && L.ix(mov[0].d) < 1) || C.short.some((s) => s.d <= E) || !tx.some((t) => t.t === 'B' && eq(t.isin))) return null;

  // The same share trades and the dividends they paid (a sale, or they would count twice: they are in the account).
  const passos = tx.filter((t) => eq(t.isin)).map((t) => [t.d, t.t === 'B' ? t.amt - (t.fee || 0) - (t.tax || 0) : -t.amt]).concat(mov.filter((m) => m.t === 'DIV').map((m) => [m.d, -m.v]));
  // The value at the end of a list of [day, euros], in units of the index; null when it sells what it does not have.
  const replay = (l) => { let u = 0; for (const [d, v] of l.slice().sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : b[1] - a[1]))) { const n = L.nivel(d); u += v / n; if (u * n < -1) return null; } return Math.max(0, u) * L.fimDe(e); };
  const idx = replay(passos), tudo = replay(mov.filter((m) => m.t !== 'JUR' && m.t !== 'DIV').map((m) => [m.d, m.v]));
  let acoes = 0, def = 0;
  const un = {};
  tx.forEach((t) => { un[t.isin] = (un[t.isin] || 0) + (t.t === 'B' ? t.un : -t.un); });
  for (const [isin, u] of Object.entries(un)) if (u > 1e-9) { if (eq(isin)) acoes += u * F[isin][ym]; else def += u * F[isin][ym]; }
  const din = saldoAte(M, E), dep = r2(mov.reduce((s, m) => s + (m.t === 'JUR' || m.t === 'DIV' ? 0 : m.v), 0)), total = r2(acoes + def + din);
  if ((idx === null || idx < 1) && (tudo === null || tudo < 1)) return null;

  const buys = tx.filter((t) => t.t === 'B' && eq(t.isin)), soma = (l) => l.reduce((s, t) => s + t.amt, 0);
  const margem = soma(buys.filter(L.usado)) >= soma(buys) / 2 ? MARGEM : MARGEM_SEM;
  const linha = (nome, v) => ({ nome, v: r2(v), g: r2(v - dep), tir: tir(mov, v, E) });
  const vm = { E, dep, total, margem, acoes: r2(acoes), fora: r2(def + din), idx: idx === null || idx < 1 ? null : r2(idx), linhas: [linha('A tua carteira', total)] };
  if (vm.idx !== null) { const mesmo = idx + def + din; vm.mesmo = r2(mesmo); vm.linhas.push(linha('As mesmas compras de ações, num só ETF mundial', mesmo)); vm.dif = r2(acoes - idx); vm.igual = Math.abs(vm.dif) <= margem * idx; }
  if (tudo !== null && tudo >= 1) { vm.tudo = r2(tudo); vm.linhas.push(linha('Tudo o que depositaste, nesse ETF', tudo)); if (vm.idx !== null) { vm.custo = r2(tudo - vm.mesmo); vm.perto = Math.abs(vm.custo) <= margem * tudo; } }
  return vm;
}

const eur = (v) => fmt(v, 0) + ' €', taxa = (v) => (v === null ? 'n/d' : (v >= 0 ? '+' : '') + fmt(v * 100, 1) + '%');

export function renderIndice(vm) {
  if (!vm) return '';
  const f = [];
  if (vm.idx !== null) f.push('Os teus ETF de ações valem ' + eur(vm.acoes) + '; as mesmas compras num só ETF mundial valeriam ' + eur(vm.idx) + ': ' + (vm.igual ? 'praticamente o mesmo.' : '<b>' + eur(Math.abs(vm.dif)) + ' a ' + (vm.dif > 0 ? 'mais' : 'menos') + '</b> com a tua escolha.'));
  if (vm.custo !== undefined && vm.fora >= 1) f.push(vm.perto ? 'Ter dinheiro no defensivo e na conta, em vez de tudo em ações, deu quase o mesmo neste período.'
    : vm.custo > 0 ? 'Ter dinheiro no defensivo e na conta, em vez de tudo em ações, deu ' + eur(vm.custo) + ' a menos. É o preço de cair menos numa crise, e o fundo de emergência não deve estar em ações.'
      : 'Ter dinheiro no defensivo e na conta, em vez de tudo em ações, deu ' + eur(-vm.custo) + ' a mais: neste período protegeu-te.');
  const semTir = vm.linhas.every((l) => l.tir === null);
  return `<section class="hcard" id="eIndice"><div class="hh"><h2>Face a um só ETF mundial</h2><span class="state none">a ${dt(vm.E)}</span></div>
${f.map((t) => `<p class="hint">${t}</p>`).join('')}
<div class="htbl"><table class="n"><thead><tr><th>Carteira</th><th class="r">Valor</th><th class="r">Face aos depósitos</th><th class="r">Por ano (TIR)</th></tr></thead><tbody>
${vm.linhas.map((l, i) => `<tr><td>${i ? l.nome : '<b>' + l.nome + '</b>'}</td><td class="r">${eur(l.v)}</td><td class="r">${l.g >= 0 ? '+' : ''}${eur(l.g)}</td><td class="r">${taxa(l.tir)}</td></tr>`).join('')}</tbody></table></div>
<p class="fine">Simulação com o índice FTSE All-World, com o custo anual do ETF descontado, no fim do último mês com todos os dados. Antes de IRS${vm.tudo !== undefined ? '; a última linha não conta custos de ordem' : ''}. Uma diferença até ${fmt(vm.margem * 100, 1)}% cabe no erro do cálculo.${semTir ? ' A TIR precisa de um ano de movimentos.' : ''}</p></section>`;
}
