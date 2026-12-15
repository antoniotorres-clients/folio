// The Plano tab (site/js/plano.js) and the rules setting, on the invented demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { planoVM } from '../site/js/plano.js';
import { check } from '../site/js/settings.js';

const today = '2026-12-14';
const { model: M, settings: S } = demoModel(new Date(today + 'T12:00:00Z'));
const inst = makeInst({}), C = calc(M, inst);

test('the phases split the monthly amount by the profile, with the tickers of the plan', () => {
  const v = planoVM(C, M, S, inst, today, 0);
  assert.equal(v.fases.mensal, '800');
  assert.deepEqual(v.fases.parts.map((p) => p.lab), ['440 € VWCE', '240 € XEON', '120 € conta']); // 55/30/15
  assert.equal(v.classes.length, 3);
  assert.match(v.classes[0].inst, /\(reforços em VWCE\)$/);
  assert.equal(v.regras.length, 3);
  assert.equal(v.falta, '');
});

test('the slider walks the base scenario month by month, from the reference date', () => {
  const v0 = planoVM(C, M, S, inst, today, 0), v12 = planoVM(C, M, S, inst, today, 12);
  assert.equal(v0.prog.tag, 'Data de referência');
  assert.equal(v0.prog.top, 35); // target 30% + 5
  assert.ok(Number(v12.prog.pct.replace(',', '.').replace('%', '')) > Number(v0.prog.pct.replace(',', '.').replace('%', '')));
  assert.equal(planoVM(C, M, S, inst, today, 99).prog.mes, 12);
});

test('without the plan or the scenario the tab names what is missing and invents nothing', () => {
  const v = planoVM(C, M, { ...S, plano: undefined, cenario: undefined, regras: undefined }, inst, today, 3);
  assert.equal(v.fases, null);
  assert.equal(v.exec, null);
  assert.equal(v.prog, null);
  assert.deepEqual(v.regras, []);
  assert.equal(v.falta, 'Por definir em Dados: o plano de reforço e o cenário base.');
  const w = planoVM(C, M, { ...S, plano: { ...S.plano, fase1: false } }, inst, today, 2);
  assert.equal(w.fases.fase1, false);
  assert.equal(w.prog.tag, 'Plano');
});

test('a phase 1 that does not reach the target in 10 years is not shown as done', () => {
  const m = JSON.parse(JSON.stringify(M));
  m.mov.push({ d: '2026-11-01', t: 'DEP', v: 190000 });
  m.tx.push({ d: '2026-11-02', t: 'B', isin: 'IE00B5BMR087', un: 300, amt: 190001, fee: 1, tax: 0 });
  const v = planoVM(calc(m, inst), m, { ...S, plano: { ...S.plano, mensal: 100 } }, inst, today, 0);
  assert.equal(v.fases.f1Chip, 'não termina em 10 anos (estimativa)');
  assert.equal(v.fases.f2Chip, 'depois de 10 anos (estimativa)');
});

test('rules: up to 8 short lines', () => {
  assert.deepEqual(check({ regras: ['a', 'b'] }), []);
  assert.equal(check({ regras: Array(9).fill('x') }).length, 1);
  assert.equal(check({ regras: ['x'.repeat(201)] }).length, 1);
  assert.equal(check({ regras: [''] }).length, 1);
});
