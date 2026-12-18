// The Fiscalidade tab (site/js/fiscalidade.js), on the fictional demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, fmt } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { fiscVM, ptDesde } from '../site/js/fiscalidade.js';
import { check } from '../site/js/settings.js';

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

test('the move to the Portuguese branch comes from Dados, else from the MIGRATION rows, else it is asked for', () => {
  const o = (S2, M2 = M) => fiscVM(calc(M2, inst), M2, S2, { tax: 0 }).obrig;
  // The demo's fictional date, set in Dados: interest until the day before goes to Anexo J.
  assert.match(o(S), /entidade alemã da Trade Republic \(até 31\/08\/2026\)/);
  assert.match(o(S), /Desde 01\/09\/2026 \(indicado em Dados\) a sucursal portuguesa retém 28%/);
  const all = M.mov.filter((m) => m.t === 'JUR' && m.d.startsWith('2026')).reduce((a, m) => a + m.v, 0);
  const before = M.mov.filter((m) => m.t === 'JUR' && m.d.startsWith('2026') && m.d < '2026-09-01').reduce((a, m) => a + m.v, 0);
  assert.ok(before < all);
  assert.match(o(S), new RegExp('2026, ' + fmt(before, 2).replace('.', '\\.') + ' €'));
  // No date anywhere: no split by year, and the page asks for it.
  const none = { ...S, sucursal: undefined }, M0 = { ...M, mig: [] }; // the demo has MIGRATION rows on the day of the move
  assert.equal(ptDesde(M0, none), null);
  assert.match(o(none, M0), /Indica em Dados, em Conta, desde quando a tua conta está na sucursal portuguesa/);
  assert.doesNotMatch(o(none, M0), /no CSV: 20/);
  // From the CSV: the first MIGRATION row.
  const mig = { ...M, mig: [{ d: '2026-07-21', isin: 'IE00BK5BQT80', un: 1 }, { d: '2026-07-21', isin: 'IE00BK5BQT80', un: -1 }] };
  assert.deepEqual(ptDesde(mig, none), { d: '2026-07-21', alema: false, src: 'CSV' });
  assert.match(o(none, mig), /Desde 21\/07\/2026 \(migração registada no CSV\)/);
  // Still in the German entity: every year's interest is declared.
  assert.match(o({ ...S, sucursal: 'alema' }), new RegExp('2026, ' + fmt(all, 2).replace('.', '\\.') + ' €\\. A conta ainda está na entidade alemã'));
  assert.deepEqual(check({ sucursal: '2026-02-30' }), ['Conta: indica a data em que passou para a sucursal portuguesa, ou que ainda está na entidade alemã.']);
  assert.deepEqual(check({ sucursal: 'alema' }), []);
});
