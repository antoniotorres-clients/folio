// Choosing aggregation instead of the 28% (site/js/englobamento.js): the brackets against the law's own average rates,
// the comparison against sums made by hand, and what Fiscalidade says. Fictional incomes, on the demo or on made-up sales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, IRS } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { fiscVM, renderFisc } from '../site/js/fiscalidade.js';
import { ESCALOES } from '../site/js/factos.js';
import { TOPO, coletaDe, limiteDe, ganhoMax, compara, opcaoVM } from '../site/js/englobamento.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-21T12:00:00Z'));
const inst = makeInst({}), C = calc(M, inst), X = 'IE00B5BMR087', V = 'IE00BK5BQT80';
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b);
// A sale made on d of what cost 10.001 € on bought, and, with latent, a lot still held with that gain.
const run = (v, { sold = 13000, bought = '2024-01-05', d = '2026-10-05', ano = 2026, latent = null, ref = '2026-12-16' } = {}) => {
  const m = { v: 1, ref, nomes: {}, precos: { [V]: { p: 140, d: ref, src: 'teste' } }, mov: [{ d: '2023-01-02', t: 'DEP', v: 30000 }],
    tx: [{ d: bought, t: 'B', isin: X, un: 20, amt: 10001, fee: 1, tax: 0 }, { d, t: 'S', isin: X, un: 20, amt: sold, fee: 1 }] };
  if (latent !== null) m.tx.push({ d: '2026-11-02', t: 'B', isin: V, un: 10, amt: 1400 - latent, fee: 1, tax: 0 });
  const c = calc(m, inst);
  return opcaoVM(c, { rendimento: { ano, v } }, c.av);
};

test('the brackets of 2026 give the average rates published with them', () => {
  const media = [12.2, 13.212, 15.416, 17.277, 20.136, 24.732, 26.103, 34.658]; // Decreto-Lei 212/2026, column B
  media.forEach((m, i) => { const lim = ESCALOES[2026][i][0]; near((coletaDe(lim, 2026) - Math.max(0, lim - 80000) * 0.025) / lim * 100, m, 0.00051); });
  assert.deepEqual(TOPO, { 2026: 86634, 2027: 89995 });
  for (const a of [2026, 2027]) ESCALOES[a].forEach(([l, t], i, e) => { if (i) assert.ok(l > e[i - 1][0] && t > e[i - 1][1]); });
});

test('the tax adds up by hand, solidarity rate included', () => {
  assert.equal(coletaDe(0, 2026), 0);
  near(coletaDe(10000, 2026), 8342 * 0.122 + 1658 * 0.152, 1e-9);
  near(coletaDe(300000, 2026) - coletaDe(250000, 2026), 50000 * (0.48 + 0.05), 1e-6);
  near(coletaDe(86000, 2026) - coletaDe(80000, 2026), 6000 * (0.446 + 0.025), 1e-6);
  // 12.000 + 3.000: 587 at 15,2% and 2.413 at 20,7%.
  assert.deepEqual(compara(12000, 3000, 2026), { autonoma: 840, englobada: 588.72, poupa: 251.28 });
});

test('from 23.089 € of income the option never pays; below it, up to a gain that matches a search', () => {
  assert.deepEqual([limiteDe(2026), limiteDe(2027)], [23089, 23985]);
  for (const ano of [2026, 2027]) {
    for (let R = limiteDe(ano); R < 300000; R += 1911) for (const g of [1, 900, 60000]) assert.ok(coletaDe(R + g, ano) - coletaDe(R, ano) > IRS * g);
    for (let R = 0; R < limiteDe(ano); R += 611) {
      const m = ganhoMax(R, ano), p = (g) => IRS * g - (coletaDe(R + g, ano) - coletaDe(R, ano));
      assert.ok(m > 0 && p(m - 0.5) > 0 && p(m + 0.5) < 0, ano + ' ' + R);
    }
    assert.equal(ganhoMax(limiteDe(ano), ano), 0);
  }
});

test('the demo: a sale today, with a low income and with its own', () => {
  const low = opcaoVM(C, { ...S, rendimento: { ano: 2026, v: 12000 } }, C.av).linhas;
  assert.equal(low.length, 1);
  assert.equal(low[0].chip, 'englobamento compensa');
  assert.equal(low[0].txt, 'Vender hoje toda a carteira daria 2.886,90 € de mais-valia tributável: 808,33 € de IRS a 28%, 565,30 € com englobamento, menos 243,03 €. Compensa até 25.359 € de mais-valia tributável no ano.');
  const own = fiscVM(C, M, S, { tax: 0 }).opcao;
  assert.equal(own.linhas[0].chip, '28% sai mais barato');
  assert.match(own.linhas[0].txt, /998,87 € com englobamento, mais 190,54 €\. Com um rendimento coletável de 23\.089 € ou mais, nunca compensa\.$/);
  assert.match(own.nota, /numa declaração individual\. .*confirma no simulador/);
});

test('the sales made count with the exclusion by holding period, alone and with a sale today', () => {
  const v = run(12000, { latent: 500 }).linhas; // 2.998 over 2 years: 2.698,20 taxable
  assert.match(v[0].txt, /^As vendas já feitas em 2026 deram 2\.698,20 € de mais-valia tributável: 755,50 € de IRS a 28%/);
  assert.match(v[1].txt, /^Vender hoje toda a carteira, com as vendas já feitas em 2026 daria 3\.198,20 €/);
  assert.match(run(18000, { sold: 30000 }).linhas[0].txt, /Só compensaria até 12\.304 €/); // 12.304,90, rounded down
  assert.equal(run(22000, { sold: 13280 }).linhas[0].chip, 'dá quase o mesmo');
});

test('the year of the income decides: last year\'s sales while its return is due, another year\'s not', () => {
  const v = run(12000, { ref: '2027-03-01', latent: 500 }).linhas;
  assert.equal(v.length, 1);
  assert.match(v[0].txt, /^As vendas já feitas em 2026/);
  assert.equal(run(12000, { ano: 2025 }), null);
  const y27 = run(23500, { ano: 2027, d: '2027-02-01', ref: '2027-03-01' });
  assert.equal(y27.linhas[0].chip, '28% sai mais barato');
  assert.match(y27.nota, /escalões de 2027, votados no Orçamento e ainda por publicar/);
  assert.equal(run(12000, { ano: 2025, d: '2025-10-06', ref: '2025-12-16' }).linhas[0].chip, 'escalões por confirmar');
});

test('a year with a loss: the option keeps it for five years', () => {
  const v = run(32000, { sold: 8502, bought: '2026-01-05' }).linhas[0]; // 8.501 - 10.001 = -1.500
  assert.equal(v.chip, 'guarda a menos-valia');
  assert.match(v.txt, /menos-valia de 1\.500,00 €.*não aumenta o IRS dos ETF e guarda-a por 5 anos.*até 420,00 €/);
});

test('with mandatory aggregation there is nothing to compare; without an income, only the limit', () => {
  assert.equal(run(85000, { bought: '2026-01-05' }).linhas[0].chip, 'sem escolha');
  assert.equal(run(85000).linhas[0].chip, '28% sai mais barato'); // held over 365 days: not mandatory
  assert.equal(opcaoVM(C, {}, C.av), null);
  const html = (s) => { const el = {}; renderFisc(el, fiscVM(C, M, s, { tax: 0 })); return el.innerHTML; };
  const sem = html({ ...S, rendimento: undefined });
  assert.match(sem, /só pode compensar com menos de 23\.089 € \(em 2026\)/);
  assert.doesNotMatch(sem, /Escolher o englobamento compensa\?/);
  assert.match(html(S), /Escolher o englobamento compensa\?.*28% sai mais barato/s);
});
