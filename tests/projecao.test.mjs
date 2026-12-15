// The Projeção tab (site/js/projecao.js), on the invented demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { projVM, taxSim, withRates } from '../site/js/projecao.js';
import { check, contaLiq } from '../site/js/settings.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const C = calc(M, makeInst({}));
const ui = { reforco: null, ano: 10, rP: null, rB: null, rF: null };

test('three scenarios from the settings, ordered prudent < base < favourable, with the plan\'s amount', () => {
  const v = projVM(C, S, ui, null);
  assert.equal(v.ref, S.plano.mensal);
  assert.equal(v.hasP && v.hasF, true);
  const n = (s) => Number(s.replace(/\./g, ''));
  const y10 = v.tabela[4];
  assert.ok(n(y10.pru) < n(y10.bas) && n(y10.bas) < n(y10.fav));
  assert.equal(n(v.tabela[0].inv), Math.round(C.T + 12 * S.plano.mensal));
  assert.match(v.intro, /Retorno do defensivo: 1,5% \/ 2,3% \/ 3,0%; conta: 1,4% líquido nos 3 cenários/); // the account's 2,0% gross, less 28%
  assert.equal(v.projInfl, ''); // without the Histórico data
});

test('the gain of each year carries its own sign: a negative return shows a loss', () => {
  const up = projVM(C, S, ui, null).tabela[4];
  assert.match(up.ganho, /^\+\d/);
  assert.equal(up.ganhoTone, 'ok');
  const neg = { ...S, conta: { bruta: 0, desde: null }, cenario: { ...S.cenario, acoes: -3, defensivo: -1, prudente: { acoes: -6, defensivo: -2 }, favoravel: { acoes: 1, defensivo: 0 } } };
  const down = projVM(C, neg, ui, null).tabela[0];
  assert.match(down.ganho, /^-\d/);
  assert.equal(down.ganhoTone, 'bad');
});

test('the account earns its own gross rate less 28%; older settings keep their net rate in the scenario', () => {
  assert.equal(contaLiq(S), 2 * 0.72);
  assert.equal(contaLiq({ cenario: { acoes: 7, defensivo: 2.3, conta: 1.8 } }), 1.8);
  assert.equal(contaLiq({ cenario: { acoes: 7, defensivo: 2.3 } }), 0);
  assert.deepEqual(check({ ...S, cenario: { acoes: 7, defensivo: 2.3 } }), []);
  assert.match(projVM(C, { ...S, conta: undefined, cenario: { ...S.cenario, conta: 1.8 } }, ui, null).intro, /conta: 1,8% líquido/);
});

test('only the base without the other two scenarios; nothing without plan, profile or scenario', () => {
  const b = projVM(C, { ...S, cenario: { acoes: 7, defensivo: 2.3, conta: 1.8 } }, ui, null);
  assert.equal(b.hasP || b.hasF, false);
  assert.equal(b.tabela[0].pru, '');
  assert.equal(b.chart.area, '');
  assert.match(b.intro, /Define os cenários prudente e favorável em Dados/);
  assert.equal(projVM(C, { ...S, plano: undefined }, ui, null).falta, 'Para projetar, define em Dados o plano de reforço.');
});

test('the page controls: amount, year and equity returns, for the visit and for Histórico', () => {
  const v = projVM(C, S, { ...ui, reforco: 1200, ano: 3, rB: 5 }, null);
  assert.equal(v.refFmt, '1.200');
  assert.equal(v.tabela.filter((r) => r.sel).length, 0); // year 3 is not a row of the table
  assert.equal(projVM(C, S, { ...ui, ano: 5 }, null).tabela.find((r) => r.sel).ano.startsWith('Ano 5'), true);
  const w = withRates(S, { rP: 2, rB: 5, rF: null });
  assert.deepEqual([w.cenario.prudente.acoes, w.cenario.acoes, w.cenario.favoravel.acoes], [2, 5, S.cenario.favoravel.acoes]);
  assert.equal(S.cenario.acoes, 7); // the settings stay as they were
});

test('the sale simulation grows the tax with time, and the scenarios are checked', () => {
  const t = taxSim(C, S);
  assert.deepEqual(t.map((x) => x.n), [0, 2, 5, 8, 10]);
  assert.ok(t[4].irs > t[1].irs);
  assert.deepEqual(check({ cenario: { acoes: 7, defensivo: 2, conta: 1, prudente: { acoes: 4 } } }), ['Cenário prudente: indica o retorno das ações e do defensivo.']);
});
