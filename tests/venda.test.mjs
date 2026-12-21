// The partial sale of Fiscalidade (site/js/venda.js), against the engine, every possible choice, and the edge cases.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, excl, addY, r2, IRS } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { vendaVM, renderVenda } from '../site/js/venda.js';

const inst = makeInst({}), D = '2026-12-21', IS = ['IE00B5BMR087', 'IE00BK5BQT80', 'IE00B4L5Y983', 'LU0290358497'];
const { model: M, settings: S } = demoModel(new Date(D + 'T12:00:00Z')), C = calc(M, inst);
const ver = (c, X, s = S, hoje = D) => vendaVM(c, s, { txt: String(X), valor: X }, hoje);
const doAno = (c, y) => c.realized.filter((r) => r.ano === y).reduce((a, r) => a + (r.rea - r.fee - r.aq) * (1 - r.excl), 0);
const tax = (t) => Math.max(0, IRS * t);
// What the engine says: the sale written as transactions, its IRS read from the sales of the year.
const antes = new Map();
const motor = (m, usa, d) => {
  const c = calc({ ...m, ref: d > m.ref ? d : m.ref, tx: [...m.tx, ...usa.map((u) => ({ d, t: 'S', isin: u.isin, un: u.un, amt: u.g, fee: 1, tax: 0 }))] }, inst), y = d.slice(0, 4);
  if (!antes.has(m)) antes.set(m, calc(m, inst));
  return tax(doAno(c, y)) - tax(doAno(antes.get(m), y));
};
const comIsin = (c, l) => l.usa.map((u) => ({ ...u, isin: c.pos.find((p) => p.tk === u.tk).isin }));
// lots: per ETF, [day, units, cost as a part of today's price of 100 €]
const carteira = (lots, extra = {}) => {
  const tx = [], precos = {};
  lots.forEach((ls, k) => { precos[IS[k]] = { p: 100, d: D }; ls.forEach(([d, un, c]) => tx.push({ d, t: 'B', isin: IS[k], un, amt: un * 100 * c, fee: 1, tax: 0 })); });
  return { ref: D, nomes: {}, precos, tx: tx.concat(extra.tx || []), mov: extra.mov || [] };
};
let seed = 11;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const aoCalhas = (n, k) => carteira(Array.from({ length: n }, () => Array.from({ length: 1 + Math.floor(rnd() * k) }, () => [addY(D, 0, -1 - Math.floor(rnd() * 3300)), 5 + rnd() * 40, 0.55 + rnd() * 0.6])));

test('the demo: each sale leaves what was asked, and the engine gives the same IRS now and on the day to wait for', () => {
  const v = ver(C, 5000);
  assert.deepEqual(v.linhas.filter((l) => !l.mista).map((l) => [l.nome, l.irs]), [['XEON', 36.05], ['IWDA', 216.3], ['VWCE', 220.19], ['SXR8', 283.8]]);
  for (const l of v.linhas) {
    const usa = comIsin(C, l);
    assert.ok(Math.abs(motor(M, usa, D) - l.irs) < 0.011, l.nome);
    const fica = l.g - l.usa.length - l.irs;
    assert.ok(fica >= 5000 - 0.011 && fica < 5000.03, l.nome + ' leaves ' + fica);
    if (l.espera) assert.ok(Math.abs(motor(M, usa, l.espera.d) - l.espera.irs) < 0.011, l.nome + ' later');
  }
  assert.deepEqual(v.linhas.find((l) => l.nome === 'VWCE').espera, { d: '2026-12-22', irs: 204.03, menos: 16.16 });
});

test('the least tax is within 1 € of the best of every possible choice', () => {
  // At most one ETF stops in the middle of a lot: every other one is tried at the end of each of its lots. Selling more
  // than was asked, to reach a lot with a loss, does not count.
  const minimo = (c, X) => {
    const T = (p, g) => { let left = g, t = 0; for (const l of p.lots) { if (left <= 1e-9) break; const x = Math.min(left, l.valor); t += (x - l.custo * x / l.valor - x / g) * (1 - excl(l.d, D)); left -= x; } return t; };
    let best = Infinity;
    c.pos.forEach((p, m) => (function go(i, g, t, o) {
      if (i === c.pos.length) {
        const net = (x) => g + x - o - (x > 0.01 ? 1 : 0) - tax(t + (x > 0.01 ? T(p, x) : 0));
        if (net(p.valor) < X || net(0) > X + 0.01) return;
        let a = 0, b = p.valor;
        if (net(0) >= X) b = 0; else for (let k = 0; k < 40; k++) { const h = (a + b) / 2; if (net(h) < X) a = h; else b = h; }
        best = Math.min(best, tax(t + (b > 0.01 ? T(p, b) : 0)) + o + (b > 0.01 ? 1 : 0));
        return;
      }
      if (i === m) { go(i + 1, g, t, o); return; }
      let a = 0;
      go(i + 1, g, t, o);
      for (const l of c.pos[i].lots) { a += l.valor; go(i + 1, g + a, t + T(c.pos[i], a), o + 1); }
    })(0, 0, 0, 0));
    return best;
  };
  let n = 0;
  for (let k = 0; k < 60; k++) {
    const c = calc(aoCalhas(2 + k % 3, 3), inst), X = r2(c.pos.reduce((a, p) => a + p.valor, 0) * (0.05 + rnd() * 0.75)), e = minimo(c, X), v = ver(c, X, {});
    if (e === Infinity) { assert.match(v.erro, /^Nem vendendo tudo/); continue; }
    n++;
    for (const l of v.linhas) { const mais = l.g - l.usa.length - l.irs - X; assert.ok(mais > -0.011 && mais < 0.06, `${X}: ${l.nome} leaves ${mais} more`); }
    // A mixture is only shown when it saves 1 € or more, and its search may stop 1 € short.
    assert.ok(v.linhas[0].custo - e < 2.02 && v.linhas[0].custo - e > -0.02, `${X}: ${v.linhas[0].custo} against ${e}`);
  }
  assert.ok(n > 40);
  assert.equal(ver(C, 10000).linhas[0].irs, 109.7); // the ETFs of least IRS per euro first would pay 119,59
});

test('a sale that moves the portfolio away from the profile is said, with the least that does not', () => {
  const v = ver(C, 5000), o = v.linhas.find((l) => !l.pior.length);
  assert.deepEqual(v.linhas[0].pior, ['acoes', 'defensivo']);
  assert.match(v.frase, /vender XEON: 36,05 € de IRS\. Mas afasta a carteira do teu perfil/);
  assert.match(o.mista, /não afasta/);
  // Every split of the defensive ETF with one of the others, in steps of 25 €: none keeps to the profile for less.
  const P = S.perfil, fora = (w, b) => Math.max(0, w - b.max, b.min - w), hoje = [C.AC / C.T * 100, C.DV / C.T * 100], X = C.pos.find((p) => p.tk === 'XEON');
  for (const p of C.pos.filter((q) => q.classe === 'Ações')) for (let d = 25; d < 5000; d += 25) {
    const usa = (g) => [{ isin: X.isin, g: d, un: d / X.preco }, { isin: p.isin, g, un: g / p.preco }];
    let g = 5000 - d; for (let k = 0; k < 4; k++) g = 5002 - d + motor(M, usa(g), D);
    const t = C.T - d - g, w = [(C.AC - g) / t * 100, (C.DV - d) / t * 100];
    if (fora(w[0], P.acoes) > fora(hoje[0], P.acoes) + 0.05 || fora(w[1], P.defensivo) > fora(hoje[1], P.defensivo) + 0.05) continue;
    assert.ok(motor(M, usa(g), D) > o.irs - 1, `${p.tk} with ${d} € of XEON`);
  }
  // 2.000 €: no sale brings the shares under their maximum, and there is an answer all the same.
  assert.match(ver(C, 2000).frase, /Sem a afastar, a mais barata/);
  assert.match(ver(C, 5000, {}).frase, /Define o perfil em Dados/);
});

test('waiting into another year loses the losses of this one', () => {
  // 800 € lost this year in one ETF; the other has a gain of 1.000 € that reaches 2 years in February.
  const m = carteira([[['2025-02-21', 50, 0.8]], [['2026-01-05', 20, 1.4]]], { tx: [{ d: '2026-06-01', t: 'S', isin: IS[1], un: 20, amt: 2001, fee: 1, tax: 0 }] });
  const l = ver(calc(m, inst), 4900, {}).linhas[0];
  assert.ok(l.irs < 80);
  assert.equal(l.espera, null, 'later it would pay on the whole gain');
  const sem = carteira([[['2025-02-21', 50, 0.8]]]);
  assert.equal(ver(calc(sem, inst), 4500, {}).linhas[0].espera.d, '2027-02-22');
});

test('a loss that lowers the tax of the year is not money of the sale', () => {
  const m = carteira([[['2026-02-21', 50, 1.2]], [['2026-01-05', 20, 0.4]]], { tx: [{ d: '2026-06-01', t: 'S', isin: IS[1], un: 20, amt: 2801, fee: 1, tax: 0 }] });
  const v = ver(calc(m, inst), 3000, {}), l = v.linhas[0];
  assert.ok(l.irs < -100);
  assert.equal(l.g, 3001);
  assert.match(v.frase, /sem IRS, e baixa em .* o das vendas já feitas em 2026/);
  assert.match(v.notas.join(' '), /vendas já feitas em 2026/);
});

test('the age of the lots is of today, whatever the date of the prices', () => {
  const l = ver(C, 5000, S, '2026-12-28').linhas.find((x) => x.nome === 'VWCE');
  assert.equal(l.irs, 203.59); // 10% of the gain is out since the 22nd
  assert.ok(Math.abs(motor(M, comIsin(C, l), '2026-12-28') - l.irs) < 0.011);
  assert.ok(l.espera.d > '2026-12-28');
});

test('too much, nothing typed, a wrong amount, and the money in the account', () => {
  assert.match(ver(C, 40000).erro, /^Nem vendendo tudo chegas a 40\.000,00 €: ficarias no máximo com 32\.7/);
  const vazio = vendaVM(C, S, { txt: '', valor: null }, D);
  assert.equal(vazio.linhas, null);
  assert.equal(vazio.erro + vazio.frase, '');
  assert.match(vazio.conta, /^Na conta tens 6\.300,00 €, livres do fundo de emergência/);
  assert.match(vendaVM(C, { ...S, fora: [] }, { txt: '', valor: null }, D).conta, /900,00 € acima do fundo de emergência/);
  assert.match(vendaVM(C, S, { txt: 'abc', valor: null }, D).erro, /maior do que zero/);
  assert.match(renderVenda(vendaVM(C, S, { txt: '"><b>', valor: null }, D)), /value="&quot;&gt;&lt;b&gt;"/);
});

test('six years of monthly buys in four ETFs are answered at once', () => {
  const c = calc(carteira(IS.map((_, e) => Array.from({ length: 72 }, (__, i) => [addY(D, 0, -2180 + i * 30), 2, 0.6 + 0.4 * i / 72 + (rnd() - 0.5) * (e === 3 ? 0.01 : 0.15)]))), inst), t = performance.now();
  assert.ok(ver(c, 9000).linhas.length);
  assert.ok(performance.now() - t < 1500, 'a second and a half is far above what it takes');
});
