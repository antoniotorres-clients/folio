// Wealth outside Trade Republic (site/js/fora.js) and where it shows: Resumo, Risco and Plano, on the fictional demo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check } from '../site/js/settings.js';
import { patrimonio, patrimonioVM, fundoFora, fundoNaTR, perdaNoPatrimonio, reforcoVM } from '../site/js/fora.js';
import { riscoVM } from '../site/js/risco.js';
import { resumoVM } from '../site/js/resumo.js';
import { planoVM } from '../site/js/plano.js';

const now = new Date('2026-12-14T12:00:00Z');
const { model: M, settings: S } = demoModel(now);
const inst = makeInst({});
const C = calc(M, inst); // total 39.867 €: shares 24.801 €, defensive 8.766 €, account 6.300 €
const without = { ...S, fora: undefined, poupanca: undefined };

test('the demo settings with the lines outside pass the check', () => {
  assert.deepEqual(check(S), []);
});

test('the net worth: Trade Republic plus the lines outside, less the debts; with and without the house', () => {
  const P = patrimonio(S, C.T);
  assert.equal(P.contas, 16000);
  assert.equal(P.inv, 8500);
  assert.equal(P.imoveis, 210000);
  assert.equal(P.dividas, 132000);
  assert.equal(Math.round(P.liq * 100) / 100, 142367);
  assert.equal(Math.round(P.semCasa * 100) / 100, 64367);
  assert.equal(P.antigo.nome, 'Casa'); // seen 5 months ago
  assert.equal(patrimonio(without, C.T), null);
  const vm = patrimonioVM(S, C.T);
  assert.deepEqual(vm.rows.map((r) => r.k), ['Trade Republic', 'Contas e depósitos', 'PPR e outros investimentos', 'Imóveis', 'Dívidas', 'Património líquido', 'Sem a casa e o crédito à habitação']);
  assert.equal(vm.rows[5].v, '142.367,00 €');
  assert.match(vm.nota, /^A Trade Republic é 62% do património sem a casa\./);
});

test('no house and no mortgage: no line without the house', () => {
  const vm = patrimonioVM({ fora: [{ nome: 'PPR', tipo: 'ppr', v: 1000 }] }, 1000);
  assert.deepEqual(vm.rows.map((r) => r.k), ['Trade Republic', 'PPR e outros investimentos', 'Património líquido']);
  assert.match(vm.nota, /50% do património líquido\..*não têm data/);
});

test('an account marked as the fund takes it off the Trade Republic account, in whole or in part', () => {
  assert.deepEqual(fundoFora(S), { v: 6000, nomes: 'Conta à ordem (outro banco)' });
  assert.equal(fundoNaTR(S), 0);
  assert.equal(fundoNaTR(without), 5400);
  const part = { ...S, fora: [{ nome: 'Banco X', tipo: 'conta', v: 2000, fundo: true }] };
  assert.equal(fundoNaTR(part), 3400);
  assert.equal(fundoNaTR({ fora: S.fora }), null); // no fund set
});

test('Resumo: the fund note says where the fund is', () => {
  const R = resumoVM(C, M, S, inst, '2026-12-14');
  const note = R.notes.find(([k]) => k === 'Fundo de emergência');
  assert.equal(note[1], 'está fora da Trade Republic, em Conta à ordem (outro banco) (6.000 €), que cobre os 5.400 € (6 meses de despesas fixas de 900 €). A conta da Trade Republic (6.300,00 €) fica toda fora do fundo.');
  assert.ok(R.fora);
  const R0 = resumoVM(C, M, without, inst, '2026-12-14');
  assert.equal(R0.fora, null);
  assert.equal(R0.notes.find(([k]) => k === 'Fundo de emergência')[1], 'a conta (6.300,00 €) cobre os 5.400 € (6 meses de despesas fixas de 900 €).');
  const part = { ...S, fora: [{ nome: 'Banco X', tipo: 'conta', v: 2000, fundo: true }] };
  assert.equal(resumoVM(C, M, part, inst, '2026-12-14').notes.find(([k]) => k === 'Fundo de emergência')[1],
    'Banco X (fora da Trade Republic) tem 2.000 € para 5.400 € (6 meses de despesas fixas de 900 €). A conta da Trade Republic (6.300,00 €) cobre os 3.400,00 € que faltam.');
});

test('Risco: with the fund outside, all the account covers the loss; the loss in the net worth', () => {
  const v = riscoVM(C, S, 50); // loses 12.401 €; defensive and account 15.066 €
  assert.equal(v.coverOk, true);
  assert.equal(v.cover, 'Defensivo e liquidez (15.066 €) chegam para esta perda: não é preciso vender ações. O fundo de emergência está fora da Trade Republic (Conta à ordem (outro banco), 6.000 €) e não conta aqui.');
  assert.equal(v.liq, 'Esta perda é 8,7% do património líquido (142.367 €) e 19,3% sem a casa e o crédito à habitação (64.367 €). O que tens fora da Trade Republic fica igual nesta simulação: a queda aplica-se só às ações daqui.');
  const part = { ...S, fora: [{ nome: 'Banco X', tipo: 'conta', v: 2000, fundo: true }] };
  assert.match(riscoVM(C, part, 50).cover, /acima do fundo de emergência \(11\.666 €\).* Parte do fundo de emergência \(2\.000 €\) está fora da Trade Republic \(Banco X\); aqui conta só o resto, 3\.400 €\.$/);
  assert.match(perdaNoPatrimonio({ fora: [{ nome: 'Crédito', tipo: 'divida', v: 50000 }] }, 1000, 100), /não é positivo/);
});

test('Plano: the monthly plan against the saving', () => {
  assert.deepEqual(reforcoVM(S), { chip: 'cabe na poupança', tone: 'ok', txt: 'O reforço de 800 € por mês usa 67% da poupança mensal de 1.200 €. Ficam 400 € por mês para o resto.' });
  assert.equal(reforcoVM({ ...S, poupanca: 500 }).tone, 'warn');
  assert.equal(reforcoVM(without), null);
  assert.ok(planoVM(C, M, S, inst, '2026-12-14').poup);
  assert.equal(planoVM(C, M, without, inst, '2026-12-14').poup, null);
});

test('the lines outside are checked', () => {
  const bad = check({ fora: [{ nome: '', tipo: 'x', v: -1, d: '2026-13-01', fundo: true }], poupanca: -5 });
  assert.equal(bad.length, 6);
  assert.equal(check({ fora: [{ nome: 'Casa', tipo: 'imovel', v: 1, fundo: true }] }).length, 1);
  assert.equal(check({ fora: Array.from({ length: 13 }, () => ({ nome: 'a', tipo: 'conta', v: 1 })) }).length, 1);
  assert.deepEqual(check({ fora: [{ nome: 'Conta', tipo: 'conta', v: 0, d: null }], poupanca: 0 }), []);
});
