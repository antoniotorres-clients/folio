// The Fiscalidade tab (site/js/fiscalidade.js), on the invented demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, fmt } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { fiscVM } from '../site/js/fiscalidade.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({});
const C = calc(M, inst);

test('lots on the timeline, the bands of the exclusion and the sale moments with the plan', () => {
  const v = fiscVM(C, M, S, { tax: 4 });
  assert.equal(v.lotes.length, C.openLots.length);
  assert.deepEqual(v.bands.map((b) => b.irs1k), [280, 252, 224, 196]);
  assert.deepEqual(v.pills.map((p) => p.lab.split(' (')[0]), ['Hoje', 'Ano 2', 'Ano 5', 'Ano 8', 'Ano 10']);
  assert.match(v.chip, /800 €\/mês/);
  assert.ok(v.lotes.every((l) => l.x0 >= 0 && l.x0 < l.x1 && l.x1 < l.x2 && l.x2 < l.x3 && l.x3 <= 100));
  assert.match(v.fx[0], /^2024$/); // the demo's first lot is 26 months back
});

test('without the plan only a sale today, which is the engine\'s latent tax', () => {
  const v = fiscVM(C, M, { ...S, plano: undefined }, { tax: 4 });
  assert.equal(v.pills.length, 1);
  assert.equal(v.sim.irs, fmt(C.irs));
  assert.match(v.chip, /^só hoje/);
  assert.doesNotMatch(v.fisc365, /plano/);
});

test('sales grouped by year, and the yearly obligations from the CSV', () => {
  const m = JSON.parse(JSON.stringify(M));
  m.tx.push({ d: m.ref, t: 'S', isin: 'IE00B5BMR087', un: 2, amt: 1300, fee: 1, tax: 0 });
  const v = fiscVM(calc(m, inst), m, S, { tax: 0 });
  assert.equal(v.vendas.length, 1);
  assert.equal(v.vendas[0].ano, m.ref.slice(0, 4));
  assert.match(v.obrig, /pelo CSV: 2024, 2025 e 2026/);
  assert.match(v.obrig, /no CSV: 2025, /);
  assert.match(v.obrig, /Remuneração da conta: 2,0% bruto, 1,4% líquido de 28%\./);
  assert.equal(v.prazo, 'Prazo do IRS de 2026: 30/06/2027');
});
