// The chart of what is inside the equity ETFs (site/js/dentro.js), on the fictional portfolio of the demo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { demoAcoes } from '../site/js/demo-acoes.js';
import { dentroVM, renderDentro } from '../site/js/dentro.js';

const AGORA = new Date('2026-12-30T12:00:00Z'), ver = (M, classes) => { const inst = makeInst({}, classes); return dentroVM(calc(M, inst), M, inst); };
const vm = ver(demoModel(AGORA).model);

test('one column for each equity ETF, as wide as it weighs, with regions that add up to 100', () => {
  assert.deepEqual(vm.cols.map((c) => c.tk), ['VWCE', 'SXR8', 'IWDA']);
  assert.ok(Math.abs(vm.cols.reduce((s, c) => s + c.w, 0) - 100) < 1e-9);
  for (const c of vm.cols) assert.ok(Math.abs(c.seg.reduce((s, x) => s + x.v, 0) - 100) < 1e-9, c.tk);
  assert.deepEqual(vm.cols[1].seg.map((x) => [x.lab, x.v.toFixed(2)]), [['EUA', '97.43'], ['Por classificar', '2.57']]);
  // The part in the US is the average of the three by what each is worth.
  const eua = vm.cols.reduce((s, c) => s + c.valor * c.seg.find((x) => x.k === 'us').v, 0) / vm.cols.reduce((s, c) => s + c.valor, 0);
  assert.ok(Math.abs(vm.eua - eua) < 1e-9);
  assert.deepEqual([vm.pares.length, vm.pares[0].a, vm.pares[0].b, Math.round(vm.pares[0].o)], [3, 'VWCE', 'IWDA', 88]);
  assert.ok(vm.pares.every((p, i) => !i || p.o <= vm.pares[i - 1].o));
});

test('a share and the defensive part do not come in', () => {
  const { model } = demoAcoes(AGORA);
  assert.deepEqual(ver(model, model.classes), vm);
});

test('a fund whose index is not known has no regions and is out of the averages; without equity ETFs there is no chart', () => {
  const M = demoModel(AGORA).model, X = 'IE00TEST0001', N = { ...M, nomes: { ...M.nomes, [X]: 'Fictional <b>Robots</b> ETF Acc' }, precos: { ...M.precos, [X]: { p: 100, d: M.ref } }, tx: [...M.tx, { d: M.ref, t: 'B', isin: X, un: 10, amt: 1000, fee: 0, tax: 0 }] }, v = ver(N), h = renderDentro(v);
  assert.equal(v.n, 4);
  assert.deepEqual([v.cols.find((c) => !c.seg).tk, v.sem.length, v.eua], [v.sem[0], 1, vm.eua]);
  assert.match(h, /Sem regiões conhecidas/);
  assert.doesNotMatch(h, /<b>Robots|NaN|undefined/);
  const so = { ...M, tx: M.tx.filter((t) => t.isin === 'LU0290358497') };
  assert.deepEqual([ver(so), renderDentro(ver(so))], [null, '']);
});
