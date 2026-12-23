// The residence for tax (site/js/residencia.js): the rates of the mainland, the Azores and Madeira, against sums made by
// hand, and no page naming another residence's rate. Fictional incomes, on the demo or on made-up lots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, fmt, IRS } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { RESIDENCIAS, CONTINENTE, taxasDe, taxaConta, taxaTxt, retidoTxt } from '../site/js/residencia.js';
import { check, contaLiq } from '../site/js/settings.js';
import { makeBackup, readBackup } from '../site/js/backup.js';
import { ESCALOES } from '../site/js/factos.js';
import { escaloesDe, limiteDe, ganhoMax, compara, coletaDe } from '../site/js/englobamento.js';
import { fiscVM, renderFisc } from '../site/js/fiscalidade.js';
import { vendaVM } from '../site/js/venda.js';
import { fusao, semVM } from '../site/js/semelhancas.js';
import { taxSim } from '../site/js/projecao.js';
import { posVM } from '../site/js/posicoes.js';
import { resumoVM } from '../site/js/resumo.js';

const D = '2026-12-21', { model: M, settings: S } = demoModel(new Date(D + 'T12:00:00Z')), inst = makeInst({});
const { continente: CO, acores: AC, madeira: MA } = RESIDENCIAS;
const de = (r, mais = {}) => { const s = { ...S, residencia: r, ...mais }; return { s, C: calc(M, inst, taxasDe(s)) }; };
const near = (a, b, tol = 0.006) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b);

test('the rates of each residence, and the mainland without a choice or with one that is not known', () => {
  assert.deepEqual([CO, AC, MA].map((r) => [r.mais, r.retido]), [[0.28, 0.28], [0.196, 0.196], [0.28, 0.196]]);
  for (const s of [undefined, null, {}, { residencia: '' }, { residencia: 'lisboa' }, { residencia: 'constructor' }]) assert.equal(taxasDe(s), CONTINENTE);
  assert.equal(taxasDe({ residencia: 'acores' }), AC);
  assert.equal(IRS, 0.28);
  assert.deepEqual([0.28, 0.252, 0.224, 0.196, 0.1764, 0.1568, 0.1372].map(taxaTxt), ['28%', '25,2%', '22,4%', '19,6%', '17,64%', '15,68%', '13,72%']);
  assert.deepEqual([CO, AC, MA].map(retidoTxt), ['', '', '19,6% com retenção em Portugal']);
});

test('the setting is checked, and a backup brings it back', () => {
  for (const r of Object.keys(RESIDENCIAS)) assert.deepEqual(check({ residencia: r }), []);
  for (const r of ['', 'lisboa', 'toString', 1, null]) assert.equal(check({ residencia: r }).length, 1, String(r));
  const kept = { 'money.settings.v1': JSON.stringify({ ...S, v: 1, residencia: 'madeira' }) };
  const back = readBackup(JSON.stringify(makeBackup((k) => kept[k] ?? null, new Date(D + 'T12:00:00Z'))));
  assert.match(JSON.stringify(back), /residencia[\\]*":[\\]*"madeira/);
});

test('the account earns its rate less what the residence pays, withheld here or declared from Germany', () => {
  const liq = (residencia, sucursal) => contaLiq({ conta: { bruta: 2 }, residencia, sucursal });
  [[undefined, '2025-11-10', 1.44], ['continente', 'alema', 1.44], ['acores', '2025-11-10', 1.608], ['acores', 'alema', 1.608], ['madeira', '2025-11-10', 1.608], ['madeira', undefined, 1.608], ['madeira', 'alema', 1.44]]
    .forEach(([r, s, v]) => near(liq(r, s), v, 1e-9));
  assert.equal(taxaConta({ residencia: 'madeira', sucursal: 'alema' }), 0.28);
});

test('the brackets of Madeira in 2026 are the table of its own law, and those of 2027 are not guessed', () => {
  const lei = [8.54, 10.64, 14.49, 16.52, 21.42, 24.22, 30.17, 31.22, 33.6]; // DLR 17/2026/M, column A
  const media = [8.54, 9.248, 10.791, 12.094, 14.095, 17.313, 18.272, 24.261]; // column B
  assert.deepEqual(escaloesDe(2026, MA).map(([, t]) => t), lei);
  assert.deepEqual(escaloesDe(2026, MA).map(([l]) => l), ESCALOES[2026].map(([l]) => l));
  media.forEach((m, i) => { const l = ESCALOES[2026][i][0]; near((coletaDe(l, 2026, MA) - Math.max(0, l - 80000) * 0.025) / l * 100, m, 0.00051); });
  assert.equal(escaloesDe(2027, MA), null);
  assert.equal(escaloesDe(2027, AC).length, 9);
  assert.equal(escaloesDe(2026), ESCALOES[2026]);
});

test('aggregation, by hand: 30.000 € of income and 5.000 € of gain, all in the sixth bracket', () => {
  // 5.000 × 34,6% = 1.730; in the islands 5.000 × 24,22% = 1.211
  assert.deepEqual([CO, AC, MA].map((r) => { const x = compara(30000, 5000, 2026, r); return [x.autonoma, x.englobada, x.poupa]; }), [[1400, 1730, -330], [980, 1211, -231], [1400, 1211, 189]]);
  assert.deepEqual([CO, AC, MA].map((r) => limiteDe(2026, r)), [23089, 23089, 43090]);
  for (const r of [CO, AC, MA]) for (const R of [0, 9000, 20000, 30000, 43000]) {
    const m = ganhoMax(R, 2026, r), p = (g) => r.mais * g - (coletaDe(R + g, 2026, r) - coletaDe(R, 2026, r));
    if (R >= limiteDe(2026, r)) { assert.equal(m, 0); assert.ok(p(100) < 0); } else { near(p(m), 0, 0.01); assert.ok(p(m * 0.9) > 0 && p(m * 1.1) < 0); }
  }
});

test('the latent tax and the tax of a sale follow the residence', () => {
  const [a, b, c] = ['continente', 'acores', 'madeira'].map((r) => de(r));
  near(a.C.irs, 0.28 * a.C.taxable); near(b.C.irs, 0.196 * a.C.taxable); assert.equal(c.C.irs, a.C.irs);
  assert.equal(calc(M, inst).irs, a.C.irs);
  const irs = ({ C, s }) => vendaVM(C, s, { txt: '5000', valor: 5000 }, D).linhas;
  for (const l of irs(b)) { // what is left is what was asked, after the tax at 19,6% and the orders
    const fica = l.g - l.usa.length - l.irs;
    assert.ok(fica >= 5000 - 0.011 && fica < 5000.03, l.nome + ' leaves ' + fica);
  }
  const de1 = (xs, n) => xs.find((l) => l.nome === n).irs;
  for (const n of ['IWDA', 'VWCE', 'SXR8']) { assert.ok(de1(irs(b), n) < de1(irs(a), n) * 0.7 + 0.01); assert.equal(de1(irs(c), n), de1(irs(a), n)); }
  const f = taxSim(a.C, a.s); taxSim(b.C, a.s).forEach((x, i) => near(x.irs, f[i].irs * 0.7)); // now and in 2, 5, 8 and 10 years
  assert.equal(f.length, 5);
  const lots = [{ d: '2026-06-01', un: 10, custo: 1000, valor: 1500 }];
  near(fusao(lots, 0.2, 0.1, { av: D, mais: AC.mais }).irs0, 98); near(fusao(lots, 0.2, 0.1, { av: D }).irs0, 140);
});

test('every page says the rates of the residence and no other', () => {
  const pagina = (r, mais) => { const { s, C } = de(r, mais), el = {}; renderFisc(el, fiscVM(C, M, s, { tax: 0 })); return el.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); };
  const semP = (t) => t.replace(/Se reteve 28%[^.]*\./, '');
  const a = pagina('acores'), m = pagina('madeira'), c = pagina('continente'), n = pagina(undefined);
  assert.doesNotMatch(semP(a), /28%|25,2%|22,4%/);
  for (const x of ['19,6% até 2 anos', '17,64% mais de 2 anos', '15,68% 5 a 8 anos', '13,72% 8 anos ou mais', 'Taxas de quem reside nos Açores.', '196 €', '176,40 €', 'saber que resides nos Açores']) assert.ok(a.includes(x), x);
  for (const x of ['28% até 2 anos', '19,6% 8 anos ou mais', 'Taxas de quem reside na Madeira: 28% nas mais-valias, 19,6% com retenção em Portugal', '43.090 €']) assert.ok(pagina('madeira', { rendimento: undefined }).includes(x), x);
  assert.match(m, /Alterar em Dados/);
  assert.match(c, /Taxas de quem reside em Portugal continental\. Alterar em Dados/);
  assert.match(n, /Taxas de quem reside em Portugal continental\. Se resides nos Açores ou na Madeira, indica-o em Dados/);
  assert.equal(n.replace(/Se resides nos Açores ou na Madeira, indica-o em Dados : as taxas são outras\./, 'Alterar em Dados'), c);
  for (const t of [a, m, c, n]) assert.doesNotMatch(t, /\$\{|undefined|NaN/);
});

test('dividends: declared from Germany or withheld here, and no code left in the text', () => {
  const Md = { ...M, mov: [...M.mov, { d: '2026-06-30', t: 'DIV', v: 25 }] };
  const texto = (r) => { const s = { ...S, residencia: r }, C = calc(Md, inst, taxasDe(s)), el = {}; assert.ok(C.div > 0); renderFisc(el, fiscVM(C, Md, s, { tax: 0 })); return el.innerHTML; };
  assert.match(texto('continente'), /pagam IRS a 28% no ano/);
  assert.match(texto('acores'), /pagam IRS a 19,6% no ano/);
  assert.match(texto('madeira'), /pagam IRS a 28% \(19,6% com retenção em Portugal\) no ano/);
  for (const r of Object.keys(RESIDENCIAS)) assert.doesNotMatch(texto(r), /\$\{|undefined|NaN/);
});

test('the other pages take the same rates', () => {
  const { s, C } = de('acores'), base = de('continente');
  const conta = fmt(contaLiq(s), 1) + '% líquido';
  assert.ok(JSON.stringify(resumoVM(C, M, s, inst, D)).includes(conta));
  assert.ok(JSON.stringify(posVM(C, M, s, inst)).includes(conta));
  assert.notEqual(conta, fmt(contaLiq(base.s), 1) + '% líquido');
  const sem = (x) => JSON.stringify(semVM(x.C, M, x.s, inst, null, null, {}));
  assert.doesNotMatch(sem(de('acores')), /28% de IRS/);
});
