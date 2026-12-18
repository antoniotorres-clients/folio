// The Posições tab (site/js/posicoes.js), on the fictional demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { posVM } from '../site/js/posicoes.js';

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
