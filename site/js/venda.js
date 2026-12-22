// The partial sale of Fiscalidade: which ETF to sell to be left with X euros after tax. Each ETF alone, and the mixture
// that pays the least IRS when it saves something. The tax is the page's own (the residence's rate, oldest lots first, exclusion by
// holding period, on top of the sales already made in the year), at the prices in use and with today's date for the
// age of the lots. Nothing is withheld at the sale: the IRS is paid with the return of the following year, so it is
// added to what has to be sold. The amount typed is kept for the visit only.
import { fmt, pct, dt, addY, excl, r2, IRS } from './engine.js';
import { fundoNaTR } from './fora.js';
import { ORDEM } from './semelhancas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eur = (v) => fmt(v, 2) + ' €';
const joinE = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a.join(''));
const tax = (t, mais) => Math.max(0, mais * t);
const MIN = 0.01; // euros: less than this is no sale
const POUPA = 1; // euros: a mixture, or a later day, is worth saying from here on

export const UI = { txt: '', valor: null };

// A position as running sums over its lots, oldest first, for sales on the day d: G the value, R the taxable gain, E the
// part of the value that is not excluded (the cost of the order is shared by the lots, and excluded with them).
function fila(p, d) {
  const G = [0], R = [0], E = [0];
  p.lots.forEach((l) => {
    if (!(l.valor > 0)) return;
    const k = 1 - excl(l.d, d, l.sx), n = G.length - 1;
    G.push(G[n] + l.valor); R.push(R[n] + (l.valor - l.custo) * k); E.push(E[n] + l.valor * k);
  });
  return { G, R, E, top: G[G.length - 1] };
}
// The taxable gain of selling g euros of it.
function trib(q, g) {
  if (g < MIN) return 0;
  let a = 0, b = q.G.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (q.G[m] < g) a = m; else b = m; }
  const f = Math.min(1, (g - q.G[a]) / (q.G[b] - q.G[a]));
  return q.R[a] + f * (q.R[b] - q.R[a]) - ORDEM * (q.E[a] + f * (q.E[b] - q.E[a])) / g;
}
// The IRS a taxable gain t adds to a year whose sales already made tr, at the rate mais: negative when a loss lowers it.
const irsDe = (t, tr, mais) => tax(tr + t, mais) - tax(tr, mais);
// What a sale leaves in hand: a lower tax on the year's other sales is not money of this one.
const resta = (g, t, o, tr, mais) => g - o * ORDEM - Math.max(0, irsDe(t, tr, mais));

// How much to sell of the queue m, with the others already chosen (v), to be left with X. null when it is not enough, or
// when the others already leave more: selling more than was asked, to reach a lot with a loss, is no answer.
function falta(Q, v, m, X, tr, mais) {
  let g = 0, t = 0, o = 0;
  v.forEach((x, i) => { if (i !== m && x >= MIN) { g += x; t += trib(Q[i], x); o++; } });
  const ja = resta(g, t, o, tr, mais);
  if (ja >= X) return ja > X + MIN ? null : 0;
  const net = (x) => resta(g + x, t + trib(Q[m], x), o + 1, tr, mais);
  if (net(Q[m].top) < X) return null;
  let a = 0, b = Q[m].top;
  for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (net(c) < X) a = c; else b = c; }
  return b;
}
// The IRS and the cost of the orders of a choice.
function conta(Q, v, tr, mais) {
  let t = 0, o = 0;
  v.forEach((x, i) => { if (x >= MIN) { t += trib(Q[i], x); o++; } });
  const irs = irsDe(t, tr, mais);
  return { v, irs, c: irs + o * ORDEM };
}

// The least taxable gain for each value sold, in N steps of h euros, among the queues ix: f[s], and the choice behind it.
const N = 300;
function passos(Q, ix, h, mais) {
  let f = Array(N + 1).fill(Infinity);
  f[0] = 0;
  const from = ix.map((i) => {
    const q = Q[i], K = Math.floor(q.top / h + 1e-9), T = Array.from({ length: K + 1 }, (_, k) => (k ? trib(q, k * h) + ORDEM / mais : 0));
    const nf = Array(N + 1).fill(Infinity), w = Array(N + 1).fill(0);
    for (let s = 0; s <= N; s++) if (f[s] < Infinity) for (let k = 0; k <= K && s + k <= N; k++) if (f[s] + T[k] < nf[s + k]) { nf[s + k] = f[s] + T[k]; w[s + k] = k; }
    f = nf;
    return w;
  });
  const escolha = (s) => { const v = Q.map(() => 0); for (let j = ix.length - 1, x = s; j >= 0; j--) { v[ix[j]] = from[j][x] * h; x -= from[j][x]; } return v; };
  return { f, escolha };
}

// The mixture that pays the least. In steps first, then improved: inside a lot the tax is a straight line, so at most
// one ETF stops in the middle of one; each is moved to the end of each of its lots and another makes up the rest, until
// nothing gets better. tests/venda.test.mjs compares it with every possible choice.
//   regra: { grupos: [ix, ix], ok(v) }, for the least among the mixtures that ok accepts: the split between the two
//   groups (shares and defensive) is tried step by step, since the rule may stop both in the middle of a lot.
export function menosIrs(Q, X, tr, regra = null, mais = IRS) {
  const h = Math.min(Q.reduce((a, q) => a + q.top, 0), X * 1.4 + 20) / N, ok = regra ? regra.ok : () => true;
  let best = null;
  const tenta = (v, m) => {
    const x = falta(Q, v, m, X, tr, mais);
    if (x === null) return false;
    const w = v.map((y, i) => (i === m ? x : y)), r = conta(Q, w, tr, mais);
    if ((best && r.c > best.c - 0.005) || !ok(w)) return false;
    best = r;
    return true;
  };
  const starts = [Q.map(() => 0), Q.map((q) => q.top)];
  if (!regra) {
    const p = passos(Q, Q.map((_, i) => i), h, mais), all = [];
    p.f.forEach((t, s) => { if (t < Infinity) { const v = p.escolha(s), q = conta(Q, v, tr, mais); all.push({ v, d: Math.abs(s * h - (q.c - q.irs) - Math.max(0, q.irs) - X) }); } });
    starts.push(...all.sort((a, b) => a.d - b.d).slice(0, 3).map((s) => s.v));
  } else {
    const [a, b] = regra.grupos.map((ix) => passos(Q, ix, h, mais));
    for (let s = 0; s <= N; s++) {
      if (a.f[s] === Infinity) continue;
      // The other group's value that leaves the nearest to X.
      let e = null;
      for (let k = Math.max(0, Math.floor(X / h) - s - 1); k <= N; k++) {
        if (b.f[k] === Infinity) continue;
        const irs = Math.max(0, irsDe(a.f[s] + b.f[k], tr, mais));
        if ((s + k) * h - irs >= X - h) { e = k; break; }
      }
      if (e !== null) { const u = b.escolha(e); starts.push(a.escolha(s).map((x, i) => x + u[i])); }
    }
  }
  for (const v of starts) Q.forEach((_, m) => tenta(v, m));
  for (let go = !!best, k = 0; go && k < 12; k++) {
    go = false;
    const v0 = best.v;
    Q.forEach((q, i) => q.G.forEach((c) => { const v = v0.map((y, j) => (j === i ? c : y)); Q.forEach((_, m) => { if (m !== i && tenta(v, m)) go = true; }); }));
  }
  return best;
}

export function vendaVM(C, S, ui, hoje) {
  const mais = C.taxas.mais;
  const pos = C.pos.filter((p) => p.valor >= MIN), ano = hoje.slice(0, 4);
  // The year's sales already made, as in the total sale: their balance shares the tax with this one.
  const doAno = (y) => C.realized.filter((r) => r.ano === y).reduce((a, r) => a + (r.rea - r.fee - r.aq) * (1 - r.excl), 0), tr = doAno(ano);
  const naTR = fundoNaTR(S), livre = naTR === null ? null : Math.max(0, r2(C.CASH - naTR));
  const conta0 = C.CASH < MIN ? '' : 'Na conta tens ' + eur(C.CASH) + (livre === null ? '' : livre >= C.CASH ? ', livres do fundo de emergência' : livre > 0 ? ', ' + eur(livre) + ' acima do fundo de emergência' : ', todos no fundo de emergência') +
    '. ' + (livre === 0 ? 'Usar esse dinheiro não paga IRS, mas gasta o fundo.' : 'Usar esse dinheiro não paga IRS; o valor que escreves é o que falta obter com a venda.');
  const vm = { txt: ui.txt, conta: conta0, chip: 'estimativa', linhas: null, frase: '', tom: '', erro: '', notas: [] };
  if (ui.txt && ui.valor === null) { vm.erro = 'Escreve um valor em euros maior do que zero.'; return vm; }
  if (ui.valor === null || !pos.length) return vm;

  const X = ui.valor, Q = pos.map((p) => fila(p, hoje)), P = S.perfil || null, em = {};
  // The same queues on another day, for the sale that waits.
  const noDia = (d) => em[d] || (em[d] = pos.map((p) => fila(p, d)));
  // How many points a class is out of its band.
  const fora = (w, b) => Math.max(0, w - b.max, b.min - w);
  const pesos = (eq, df) => { const T = C.T - eq - df; return T > MIN ? { acoes: (C.AC - eq) / T * 100, defensivo: (C.DV - df) / T * 100 } : null; };
  const antes = pesos(0, 0);
  // The classes a sale takes further out of their bands than they are today.
  const afasta = (eq, df) => { const w = pesos(eq, df); return P && w && antes ? ['acoes', 'defensivo'].filter((k) => fora(w[k], P[k]) > fora(antes[k], P[k]) + 0.05) : []; };
  const ixDe = (eq) => pos.map((p, i) => ((p.classe === 'Ações') === eq ? i : -1)).filter((i) => i >= 0), acoes = ixDe(true), defs = ixDe(false);
  const soma = (v, ix) => ix.reduce((a, i) => a + v[i], 0);

  const linha = (v0) => {
    // To the cent, never below what is needed.
    const v = v0.map((x, i) => (x < MIN ? 0 : Math.min(Q[i].top, Math.ceil(x * 100 - 1e-6) / 100))), irs = r2(conta(Q, v, tr, mais).irs), usa = [];
    let eq = 0, df = 0, curtos = 0;
    v.forEach((x, i) => {
      if (!x) return;
      const p = pos[i], tudo = x > Q[i].top - 0.005;
      usa.push({ tk: p.tk, g: x, un: tudo ? p.un : Math.ceil(x / p.preco * 1e6 - 1e-6) / 1e6, tudo });
      if (p.classe === 'Ações') eq += x; else df += x;
      let a = 0; // lots under 365 days in the sale: their balance decides the mandatory aggregation
      p.lots.forEach((l) => { const q = Math.max(0, Math.min(l.valor, x - a)); if (q >= MIN && addY(l.d, 0, 365) > hoje) curtos += q * (1 - l.custo / l.valor); a += l.valor; });
    });
    const w = pesos(eq, df), pior = afasta(eq, df);
    // The first day on which the same sale pays less. In another year the sales of this one no longer count.
    const dias = new Set();
    pos.forEach((p, i) => { let a = 0; p.lots.forEach((l) => { if (a < v[i] - MIN && !l.sx) for (const d of [addY(l.d, 2, 1), addY(l.d, 5), addY(l.d, 8)]) if (d > hoje) dias.add(d); a += l.valor; }); });
    let espera = null;
    for (const d of [...dias].sort()) {
      const x = r2(conta(noDia(d), v, d.slice(0, 4) === ano ? tr : 0, mais).irs), menos = r2(irs - x);
      if (menos >= POUPA) { espera = { d, irs: x, menos }; break; }
    }
    return { usa, nome: usa.map((u) => u.tk).join(' + '), g: r2(v.reduce((a, x) => a + x, 0)), irs, w, pior, espera, curtos: curtos > 0.005, custo: irs + usa.length * ORDEM };
  };

  const so = Q.map((_, i) => { const x = falta(Q, Q.map(() => 0), i, X, tr, mais); return x === null ? null : linha(Q.map((__, j) => (j === i ? x : 0))); });
  const chega = so.filter(Boolean).sort((a, b) => a.custo - b.custo), mista = menosIrs(Q, X, tr, null, mais);
  if (!mista) {
    const all = Q.map((q) => q.top), t = conta(Q, all, tr, mais);
    vm.erro = 'Nem vendendo tudo chegas a ' + eur(X) + ': ficarias no máximo com ' + eur(resta(all.reduce((a, x) => a + x, 0), all.reduce((a, x, i) => a + trib(Q[i], x), 0), all.length, tr, mais)) + ', depois de ' + eur(Math.max(0, t.irs)) + ' de IRS.';
    return vm;
  }
  const M = linha(mista.v), combina = M.usa.length > 1 && (!chega.length || chega[0].custo - M.custo >= POUPA);
  const todas = (combina ? [{ ...M, mista: 'combinação' }] : []).concat(chega);
  todas.sort((a, b) => a.custo - b.custo);
  // When the least tax moves the portfolio away from the profile: the least that does not, as one more mixture.
  if (todas[0].pior.length) {
    const perto = menosIrs(Q, X, tr, { grupos: [defs, acoes], ok: (v) => !afasta(soma(v, acoes), soma(v, defs)).length }, mais), L = perto && linha(perto.v), o = todas.find((l) => l.w && !l.pior.length);
    if (L && L.usa.length > 1 && !L.pior.length && (!o || o.custo - L.custo >= POUPA)) { todas.push({ ...L, mista: 'combinação que não afasta do perfil' }); todas.sort((a, b) => a.custo - b.custo); }
  }
  vm.linhas = todas;
  // An ETF that is not enough by itself: how far it goes.
  vm.curtas = pos.map((p, i) => (so[i] ? null : { tk: p.tk, max: r2(resta(Q[i].top, trib(Q[i], Q[i].top), 1, tr, mais)) })).filter(Boolean);

  // The answer: the least tax, and, when that sale moves the portfolio away from the profile, the least among the others.
  const b = todas[0], paga = (l) => (l.irs > 0 ? eur(l.irs) + ' de IRS' : l.irs < 0 ? 'sem IRS, e baixa em ' + eur(-l.irs) + ' o das vendas já feitas em ' + ano : 'sem IRS');
  const nomeK = { acoes: 'ações', defensivo: 'defensivo' }, de = (l) => joinE(l.usa.map((u) => u.tk));
  vm.frase = 'Para ficares com ' + eur(X) + ', o que paga menos IRS é vender ' + de(b) + ': ' + paga(b) + '.';
  vm.tom = 'ok';
  if (!P) vm.frase += ' Define o perfil em Dados para veres o efeito nas bandas.';
  else if (b.pior.length) {
    vm.tom = 'warn';
    vm.frase += ' Mas afasta a carteira do teu perfil (' + b.pior.map((k) => nomeK[k] + ' em ' + pct(b.w[k]) + ', banda de ' + P[k].min + ' a ' + P[k].max + '%').join('; ') + ').';
    const o = todas.find((l) => l.w && !l.pior.length);
    vm.frase += o ? ' Sem a afastar, a mais barata destas vendas é ' + (o.mista ? 'a combinação de ' : 'a de ') + de(o) + ': ' + paga(o) + '.' : ' Todas estas vendas o fazem.';
  } else if (b.w) vm.frase += ' Não afasta as ações nem o defensivo das bandas do teu perfil.';

  const curtos = [...new Set(todas.filter((l) => l.curtos).map((l) => l.nome))];
  if (curtos.length) vm.notas.push('Com mais-valia em lotes de menos de 365 dias: ' + curtos.join('; ') + '. Vê a regra do englobamento em «Lotes com menos de 365 dias e englobamento», na informação complementar.');
  if (Math.abs(tr) >= 0.005) vm.notas.push('O IRS conta com as vendas já feitas em ' + ano + ' (saldo tributável de ' + eur(tr) + '); numa espera até outro ano, já não.');
  let pd = null;
  C.pos.forEach((p) => { if (pd === null || p.pd < pd) pd = p.pd; });
  vm.chip = 'estimativa · preços de ' + dt(pd);
  return vm;
}

const un = (v) => fmt(v, 6).replace(/,?0+$/, '');

export function renderVenda(vm) {
  const peso = (l, k) => (l.w ? pct(l.w[k]) : 'n/d');
  const rows = (vm.linhas || []).map((l) => `<tr${l === vm.linhas[0] ? ' class="hi"' : ''}><td class="wrap">${l.usa.map((u) => esc(u.tk)).join('<br>')}${l.mista ? `<br><span class="ind">${l.mista}</span>` : ''}</td><td class="r"><b>${l.irs < 0 ? '-' : ''}${eur(Math.abs(l.irs))}</b></td>
<td class="r">${l.usa.map((u) => `<span data-mask="•••">${un(u.un)}</span>${u.tudo ? ' <span class="ind">tudo</span>' : ''}`).join('<br>')}</td>
<td class="r">${l.usa.length > 1 ? l.usa.map((u) => eur(u.g)).join('<br>') : eur(l.g)}</td>
<td class="r${l.pior.includes('acoes') ? ' warn' : ''}">${peso(l, 'acoes')}</td><td class="r${l.pior.includes('defensivo') ? ' warn' : ''}">${peso(l, 'defensivo')}</td>
<td>${l.espera ? 'a ' + dt(l.espera.d) + ', menos ' + eur(l.espera.menos) : 'não baixa'}</td></tr>`).join('');
  return `<section class="hcard" id="fVenda"><div class="hh"><h2>Simulação: venda parcial</h2><span class="state none">${esc(vm.chip)}</span></div>
<p class="hint">Quanto queres ficar para gastar, já depois do IRS? A página compara o que vender.</p>
<form class="row" id="fvForm"><label class="fld"><span>Valor em euros</span><input class="in n" id="fvAmt" type="text" inputmode="decimal" autocomplete="off" value="${esc(vm.txt)}"${vm.erro ? ' aria-invalid="true" aria-describedby="fvErr"' : ''}></label><button class="btn ghost" type="submit" id="fvBtn">Comparar</button></form>
<div role="status">${vm.erro ? `<p class="hmsg warn" id="fvErr">${esc(vm.erro)}</p>` : ''}${vm.frase ? `<p class="hmsg ${vm.tom}" id="fvFrase">${esc(vm.frase)}</p>` : ''}</div>
${vm.linhas ? `<div class="htbl"><table class="n"><thead><tr><th>Vender</th><th class="r">IRS a pôr de lado</th><th class="r">Unidades</th><th class="r">Valor da venda</th><th class="r">Ações depois</th><th class="r">Defensivo depois</th><th>Se esperares</th></tr></thead><tbody>${rows}</tbody></table></div>
${vm.curtas.length ? `<p class="fine">Sozinhos não chegam: ${esc(vm.curtas.map((c) => c.tk + ' (até ' + eur(c.max) + ')').join(', '))}.</p>` : ''}${vm.notas.map((n) => `<p class="fine">${esc(n)}</p>`).join('')}
<p class="fine">O IRS não é retido na venda: paga-se com a declaração do ano seguinte. Não conta vendas noutras corretoras nem o englobamento por opção, que está em «Lotes com menos de 365 dias e englobamento», na informação complementar.</p>` : ''}
${vm.conta ? `<p class="fine">${esc(vm.conta)}</p>` : ''}</section>`;
}
