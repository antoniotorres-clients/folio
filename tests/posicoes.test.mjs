// The Posições tab (site/js/posicoes.js), on the fictional demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { posVM, renderPos, custosDe } from '../site/js/posicoes.js';
import { csvParse } from '../site/js/csv.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({});
const C = calc(M, inst);

test('one row per ETF, then the account and the total', () => {
  const V = posVM(C, M, S, inst);
  assert.deepEqual(V.rows.map((r) => r.tk), ['SXR8', 'VWCE', 'IWDA', 'XEON']);
  assert.equal(V.total.valor, '39.867,00');
  assert.equal(V.conta.valor, '6.300,00');
  assert.deepEqual(V.dist.map((s) => s.lab), ['SXR8', 'VWCE', 'IWDA', 'XEON', 'Conta']);
});

test('units lose trailing zeros only', () => {
  const V = posVM(C, M, S, inst);
  assert.equal(V.rows.find((r) => r.tk === 'VWCE').unidades, '60');
  assert.equal(V.rows.find((r) => r.tk === 'SXR8').unidades, '12,5');
});

test('the short name drops the fund wrapper, the full name stays', () => {
  const r = posVM(C, M, S, inst).rows.find((x) => x.tk === 'SXR8');
  assert.equal(r.curto, 'iShares Core S&P 500');
  assert.equal(r.nome, 'iShares Core S&P 500 UCITS ETF USD (Acc)');
});

test('without settings the account tip says what is missing, and no plan is named', () => {
  const V = posVM(C, M, {}, inst);
  assert.equal(V.conta.tip.note, 'Taxa da conta por definir em Dados.');
  assert.equal(V.conta.tip.lines.some(([k]) => /fundo/i.test(k)), false);
  assert.equal(V.plano, '');
  assert.equal(posVM(C, M, S, inst).plano, 'Pelo teu plano, os reforços de ações vão para VWCE.');
});

const mais = (...tx) => ({ ...M, tx: M.tx.concat(tx) });
const de = (m, i = inst) => { const c = calc(m, i); return { K: custosDe(c, m, i), V: posVM(c, m, S, i) }; };

test('what the portfolio costs: each ETF\'s TER on its value, the average weighted by it, and the commissions', () => {
  const { K, V } = de(M);
  assert.deepEqual(C.pos.map((p) => Math.round(K.por[p.isin] * 100) / 100), [5.6, 12.51, 15.73, 8.77]);
  assert.ok(Math.abs(K.ano - C.pos.reduce((a, p) => a + p.valor * Number(p.ter.replace('%', '').replace(',', '.')) / 100, 0)) < 1e-9);
  assert.equal(V.total.ter, '0,13%');
  assert.equal(V.custos, 'A carteira custa cerca de 42,60 € por ano (TER média de 0,13%), já descontados no preço dos ETF. Em comissões de ordens pagaste ' + M.tx.length + ',00 €, em ' + M.tx.length + ' ordens: 0,05% do que compraste.');
  assert.ok(V.rows[0].tip.lines.some(([k, v]) => k === 'Custo por ano (TER de 0,07%)' && v === '5,60 €'));
  const el = {}; renderPos(el, V);
  assert.match(el.innerHTML, /data-l="TER média">0,13%</);
  assert.match(el.innerHTML, /id="pCustos"/);
});

test('an ETF with no known TER stays out of the average and is named, until the user writes it', () => {
  const X = 'IE00XXXXXXX1', m = mais({ d: M.ref, t: 'B', isin: X, un: 100, amt: 5001, fee: 1, tax: 0 });
  const a = de(m);
  assert.equal(a.V.total.ter, '0,13%');
  assert.deepEqual(a.K.sem, [X]);
  assert.match(a.V.custos, /Não conta com IE00XXXXXXX1, sem TER conhecida: escreve-a em Dados\./);
  assert.ok(!a.V.rows.find((r) => r.isin === X).tip.lines.some(([k]) => /Custo por ano/.test(k)));
  const b = de(m, makeInst({ [X]: { ter: 1 } }));
  assert.ok(b.K.ano > a.K.ano + 49 && !b.K.sem.length);
  // A TER of zero is a known one.
  assert.deepEqual(de(m, makeInst({ [X]: { ter: 0 } })).K.sem, []);
  const so = { ...M, tx: [{ d: M.ref, t: 'B', isin: X, un: 1, amt: 100, fee: 0, tax: 0 }] }, v = de(so).V;
  assert.equal(v.total.ter, '');
  assert.equal(v.custos, 'Falta a TER de IE00XXXXXXX1: escreve-a em Dados. As tuas ordens não tiveram comissão.');
});

test('the commissions of sales leave the tax withheld out, and older imports say they may hold some', () => {
  const s = { d: M.ref, t: 'S', isin: 'IE00BK5BQT80', un: 1, amt: 150, fee: 29 }, base = de(M).K.com;
  const a = de(mais({ ...s, tax: 28 }));
  assert.equal(Math.round((a.K.com - base) * 100), 100);
  assert.match(a.V.custos, /do que compraste e vendeste\.$/);
  const b = de(mais(s));
  assert.equal(b.K.com - base, 29);
  assert.match(b.V.custos, /Inclui 29,00 € de 1 venda, que pode ter imposto retido: importa o CSV completo outra vez para o separar\.$/);
  // Nothing else moves with the new field.
  for (const k of ['T', 'CASH', 'gain', 'irs', 'depLiq']) assert.equal(calc(mais({ ...s, tax: 28 }), inst)[k], calc(mais(s), inst)[k], k);
  // All sold: no TER to pay, the commissions stay.
  const tudo = { ...M, tx: [{ d: '2026-01-05', t: 'B', isin: s.isin, un: 1, amt: 101, fee: 1, tax: 0 }, { ...s, fee: 1, tax: 0 }] }, v = de(tudo).V;
  assert.equal(v.custos, 'Em comissões de ordens pagaste 2,00 €, em 2 ordens: 0,80% do que compraste e vendeste.');
});

test('free orders and units that came without a buy: told apart from the charged ones', () => {
  const g = { d: M.ref, t: 'B', isin: 'IE00BK5BQT80', un: 1, amt: 100, fee: 0, tax: 0 };
  assert.match(de(mais(g, g)).V.custos, new RegExp('em ' + M.tx.length + ' das ' + (M.tx.length + 2) + ' ordens'));
  assert.equal(de(mais({ ...g, ent: 'SAVEBACK' })).K.n, M.tx.length);
});

test('the import keeps the tax of a sale apart, inside the costs the account paid', () => {
  const H = 'datetime,date,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,transaction_id\n', l = (d, type, sh, px, amt, tax, id) => `${d}T10:00:00Z,${d},TRADING,${type},FUND,Fictional,IE00BK5BQT80,${sh},${px},${amt},-1.00,${tax},EUR,${id}\n`;
  const P = csvParse(H + l('2025-01-06', 'BUY', '20', '100', '-2000.00', '', 'a') + l('2026-05-04', 'SELL', '-5', '130', '650.00', '-42.00', 'b'));
  assert.deepEqual(P.tx[1], { d: '2026-05-04', t: 'S', isin: 'IE00BK5BQT80', un: 5, amt: 650, fee: 43, tax: 42 });
});
