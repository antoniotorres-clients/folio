// The dated tax facts (site/js/factos.js) and the check that says which are due (tools/factos.mjs), on fixed dates only:
// what is due today is for the scheduled workflow, so that a late law never stops a fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { ESCALOES, ORIGEM, ULTIMO, porPublicar } from '../site/js/factos.js';
import { RESIDENCIAS, taxasDe } from '../site/js/residencia.js';
import { anoEscaloes, limiteDe } from '../site/js/englobamento.js';
import { fiscVM, renderFisc } from '../site/js/fiscalidade.js';
import { atrasos } from '../tools/factos.mjs';

const T = [[1, 1], [Infinity, 2]];
const F = (mais = {}) => ({ escaloes: { 2030: T }, impresso: 2030, porPublicar: () => false, residencias: [{ nome: 'Madeira', porConfirmar: [] }], ...mais });

test('every year has its brackets and where they come from', () => {
  assert.deepEqual(Object.keys(ESCALOES), Object.keys(ORIGEM));
  assert.equal(ULTIMO, +Object.keys(ESCALOES).at(-1));
  for (const a of Object.keys(ORIGEM)) if (porPublicar(a)) for (const k of ['votado', 'visto']) assert.match(ORIGEM[a][k], /^\d{4}-\d{2}-\d{2}$/);
});

test('the brackets of a year are due when it starts, and of the next one from 16 December', () => {
  assert.deepEqual(atrasos('2030-12-15', F()), []);
  assert.match(atrasos('2030-12-16', F()).join(), /brackets of 2031 are missing/);
  assert.match(atrasos('2031-01-01', F({ impresso: 2031 })).join(), /brackets of 2031 are missing/);
});

test('a budget not published, a region not confirmed and old forms are due on their own days', () => {
  const por = F({ porPublicar: () => true });
  assert.deepEqual(atrasos('2030-01-15', por), []);
  assert.match(atrasos('2030-01-16', por).join(), /still marked as not published/);
  const reg = F({ impresso: 2029, residencias: [{ nome: 'Madeira', porConfirmar: [2030] }] });
  assert.deepEqual(atrasos('2030-03-31', reg), []);
  const L = atrasos('2030-04-01', reg);
  assert.equal(L.length, 2);
  assert.match(L[0], /2030 for Madeira/);
  assert.match(L[1], /forms followed are those of 2029/);
});

test('the limit shown is that of the year of the prices, or of the newest year known', () => {
  const MA = RESIDENCIAS.madeira;
  assert.deepEqual(['2025-05-01', '2026-12-31', '2027-01-01', '2040-01-01'].map((d) => anoEscaloes(d)), [2026, 2026, 2027, ULTIMO]);
  assert.equal(anoEscaloes('2027-01-01', MA), MA.porConfirmar.includes(2027) ? 2026 : 2027);
  for (const [d, ano] of [['2026-12-21', 2026], ['2027-02-15', 2027]]) {
    const { model, settings } = demoModel(new Date(d + 'T12:00:00Z')), s = { ...settings, rendimento: undefined }, el = {};
    const vm = fiscVM(calc(model, makeInst({}), taxasDe(s)), model, s, { tax: 0 });
    assert.deepEqual([vm.limite, vm.limiteAno], [limiteDe(ano), ano]);
    renderFisc(el, vm);
    assert.match(el.innerHTML, new RegExp('€ \\(em ' + ano + '\\)'));
  }
});
