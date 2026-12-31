// The page Aprender (site/js/aprender.js) and what it keeps (aprender-escolhas.js), with fictional companies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aprenderVM, renderAprender } from '../site/js/aprender.js';
import { APR_KEY, VAZIO, checkApr, loadApr, saveApr } from '../site/js/aprender-escolhas.js';
import { prepara } from '../site/js/empresas.js';
import { EMPRESAS } from './fixtures/empresas.mjs';

const B = prepara(EMPRESAS), ATE = B.E.get('EXA').ate, NOTA = { EXA: { x: 'Porque sim.', d: '2026-12-31' } };
const ver = (feitos = {}, notas = {}, t = 'EXA') => aprenderVM(B, { t, feitos: t ? { [t]: feitos } : {} }, notas), estados = (vm) => vm.passos.map((p) => p.feito);
const html = (vm) => { const el = {}; renderAprender(el, vm); return el.innerHTML; };

test('without a company: only the first step has a way, and nothing is done', () => {
  const vm = ver({}, NOTA, '');
  assert.deepEqual([vm.t, vm.n, vm.frase.t], ['', 0, 'Escolhe uma empresa para começar.']);
  assert.deepEqual(vm.passos.map((p) => p.href), ['#descobrir', '', '', '', '']);
  assert.doesNotMatch(html(vm), /data-marca|aprTira|undefined/);
  assert.equal(aprenderVM(B, { t: 'GONE', feitos: { GONE: {} } }, {}).t, '', 'a company that left the list');
});

test('with a company: the first and the last are known from what was done, the others are marked', () => {
  assert.deepEqual(estados(ver()), [true, false, false, false, false]);
  assert.equal(ver().frase.t, 'Exemplo Azul: 1 de 5 passos feitos. A seguir: ler as contas.');
  assert.deepEqual(ver().passos.map((p) => p.href), ['#descobrir', '#empresas/EXA', '#empresas/EXA/lado', '#empresas/EXA/preco', '#empresas/EXA/nota']);
  assert.deepEqual(estados(ver({ lado: ATE }, NOTA)), [true, false, true, false, true]);
  assert.deepEqual(estados(ver({}, { EXV: NOTA.EXA })), [true, false, false, false, false], 'the note of another company does not count');
  const vm = ver({ contas: ATE, lado: ATE, preco: ATE }, NOTA);
  assert.deepEqual([vm.n, vm.frase.t, vm.passos.some((p) => p.seguinte)], [5, 'Exemplo Azul: os 5 passos feitos.', false]);
});

test('new accounts ask again for the accounts and the price, and not for the comparison', () => {
  const velho = '2020-03-31', vm = ver({ contas: velho, lado: velho, preco: velho }, NOTA);
  assert.deepEqual(vm.passos.map((p) => p.novas), [false, true, false, true, false]);
  assert.deepEqual(estados(vm), [true, false, true, false, true]);
  assert.equal(vm.frase.t, 'Exemplo Azul: há contas novas desde a última vez. A seguir: ler as contas.');
  assert.match(html(vm), /<span class="state warn">há contas novas<\/span>/);
  assert.equal(ver({ contas: ATE, preco: velho }).frase.t, 'Exemplo Azul: 2 de 5 passos feitos. A seguir: compará-la com outras do mesmo ramo.', 'said only when it is the next one');
});

test('the companies being studied: by name, each with its own progress', () => {
  const vm = aprenderVM(B, { t: 'EXV', feitos: { EXV: {}, EXA: { contas: ATE }, GONE: {} } }, NOTA);
  assert.deepEqual(vm.outras, [{ t: 'EXA', nome: 'Exemplo Azul', sel: false, n: 3 }, { t: 'EXV', nome: 'Exemplo Verde', sel: true, n: 1 }]);
  assert.match(html(vm), /data-apr="EXA" aria-pressed="false">Exemplo Azul, 3 de 5</);
  assert.doesNotMatch(html(ver()), /data-apr/, 'one alone needs no shortcut');
});

test('text from the file is never read as HTML', () => {
  const mau = prepara({ ...EMPRESAS, empresas: [{ ...EMPRESAS.empresas[0], nome: '<img src=x>' }, EMPRESAS.empresas[1]] });
  assert.doesNotMatch(html(aprenderVM(mau, { t: 'EXA', feitos: { EXA: {}, EXV: {} } }, {})), /<img/);
});

test('what is kept: read back as it was, and nothing when it is not good', () => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, o = { t: 'EXA', feitos: { EXA: { contas: ATE }, 'BRK-B': {} } };
  assert.deepEqual(loadApr(store), VAZIO());
  assert.equal(saveApr(o, store), true);
  assert.deepEqual(loadApr(store), o);
  for (const x of [null, [], { v: 2, t: '', feitos: {} }, { v: 1, t: 'exa', feitos: {} }, { v: 1, t: '', feitos: [] }, { v: 1, t: '', feitos: { '<b>': {} } }, { v: 1, t: '', feitos: { EXA: { outro: ATE } } }, { v: 1, t: '', feitos: { EXA: { contas: '2026-13-45' } } }, { v: 1, t: '', feitos: { EXA: null } }]) {
    assert.equal(checkApr(x).length, 1, JSON.stringify(x));
    m.set(APR_KEY, JSON.stringify(x));
    assert.deepEqual(loadApr(store), VAZIO());
  }
  assert.equal(saveApr(o, { setItem() { throw new Error('QuotaExceededError'); } }), false);
});
