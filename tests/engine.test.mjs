// The calculations (site/js/engine.js), the demo and the settings check, on fictional data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmt, excl, calc, projM, planExec, mLab, saldoAte, tir } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check, DEMO } from '../site/js/settings.js';
import { resumoVM } from '../site/js/resumo.js';
import { evoVM } from '../site/js/evolucao.js';

const inst = makeInst();
const A = 'IE00BK5BQT80', D = 'LU0290358497';

test('numbers are written in pt-PT', () => {
  assert.equal(fmt(39867, 2), '39.867,00');
  assert.equal(fmt(-1234.5, 1), '-1.234,5');
  assert.equal(fmt(0.07, 2), '0,07');
  // Half a cent goes up, as on paper, and a value that rounds to zero has no sign.
  assert.equal(fmt(1.005, 2), '1,01');
  assert.equal(fmt(2.675, 2), '2,68');
  assert.equal(fmt(50.025, 2), '50,03');
  assert.equal(fmt(1.45, 1), '1,5');
  assert.equal(fmt(-2.675, 2), '-2,68');
  assert.equal(fmt(-0.004, 2), '0,00');
  assert.equal(fmt(-0.04, 1), '0,0');
  assert.equal(fmt(1234567.891, 2), '1.234.567,89');
  assert.equal(mLab('2026-11-15', 2), 'jan. 2027');
});

test('the return a year counts the day of each movement, as XIRR does', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' is not ' + b);
  near(tir([{ d: '2025-12-21', t: 'DEP', v: 1000 }], 1100, '2026-12-21'), 0.1);
  // The example in Excel's own help for XIRR: 37,3362535%.
  near(tir([{ d: '2008-01-01', t: 'DEP', v: 10000 }, { d: '2008-03-01', t: 'LEV', v: -2750 }, { d: '2008-10-30', t: 'LEV', v: -4250 }, { d: '2009-02-15', t: 'LEV', v: -3250 }], 2750, '2009-04-01'), 0.373362535);
  // Interest and dividends are gains, not money put in; another movement of the account is.
  const two = [{ d: '2024-12-21', t: 'DEP', v: 1000 }, { d: '2025-06-01', t: 'JUR', v: 50 }, { d: '2025-07-01', t: 'DIV', v: 20 }];
  near(tir(two, 1210, '2026-12-21'), 0.1);
  assert.ok(tir(two.concat({ d: '2026-01-01', t: 'OUT', v: -100 }), 1210, '2026-12-21') > 0.1);
  near(tir([{ d: '2024-12-21', t: 'DEP', v: 1000 }], 810, '2026-12-21'), -0.1);
});

test('no return a year with less than a year, with nothing left, or when no single rate solves it', () => {
  assert.equal(tir([{ d: '2025-12-22', t: 'DEP', v: 1000 }], 1100, '2026-12-21'), null);
  assert.equal(tir([], 0, '2026-12-21'), null);
  assert.equal(tir([{ d: '2024-12-21', t: 'DEP', v: 1000 }], 0, '2026-12-21'), null);
  assert.equal(tir([{ d: '2024-12-21', t: 'DEP', v: 1000 }, { d: '2025-12-21', t: 'LEV', v: -2300 }, { d: '2026-12-21', t: 'DEP', v: 1320 }], 0, '2026-12-21'), null, 'both 10% and 20%');
});

test('Resumo and Evolução show the return a year, and only after a year', () => {
  const now = new Date('2026-12-21T12:00:00Z'), { model, settings, fechos } = demoModel(now), C = calc(model, inst);
  assert.equal(fmt(C.tir * 100, 1), '6,6');
  assert.match(resumoVM(C, model, settings, inst, '2026-12-21').tiles[1].sub, /^\+9,2% sobre depósitos líquidos; \+6,6% por ano \(TIR\)$/);
  assert.match(evoVM(model, C, inst, fechos).resumo, /rendeu \+6,6% por ano \(TIR\)\.$/);
  const young = { ...model, mov: [{ d: '2026-03-01', t: 'DEP', v: 40000 }], tx: [] }, Y = calc(young, inst);
  assert.equal(Y.tir, null);
  assert.doesNotMatch(resumoVM(Y, young, settings, inst, '2026-12-21').tiles[1].sub + evoVM(young, Y, inst, fechos).resumo, /TIR/);
});

test('the exclusion grows with the holding period, on the exact dates', () => {
  assert.equal(excl('2024-03-10', '2026-03-10'), 0);
  assert.equal(excl('2024-03-10', '2026-03-11'), 0.1);
  assert.equal(excl('2024-03-10', '2029-03-10'), 0.2);
  assert.equal(excl('2024-03-10', '2032-03-10'), 0.3);
});

test('FIFO: a sale takes the oldest lot first, and the cash follows every movement', () => {
  const M = {
    ref: '2026-06-01', precos: { [A]: { p: 120, d: '2026-06-01', src: 't' } }, nomes: {},
    tx: [
      { d: '2026-01-10', t: 'B', isin: A, un: 10, amt: 1001, fee: 1 },
      { d: '2026-02-10', t: 'B', isin: A, un: 10, amt: 1101, fee: 1 },
      { d: '2026-05-10', t: 'S', isin: A, un: 15, amt: 1800, fee: 1 },
    ],
    mov: [{ d: '2026-01-01', t: 'DEP', v: 3000 }, { d: '2026-03-01', t: 'JUR', v: 5 }],
  };
  const C = calc(M, inst);
  assert.equal(C.realized.length, 2);
  assert.equal(C.realized[0].un, 10);
  assert.equal(C.realized[1].un, 5);
  assert.equal(C.pos[0].un, 5);
  assert.equal(C.pos[0].custo, 550.5);
  assert.equal(C.AC, 600);
  assert.equal(C.CASH, 3000 + 5 - 1001 - 1101 + 1800 - 1);
  assert.equal(saldoAte(M, '2026-02-28'), 3000 - 1001 - 1101);
  assert.equal(C.T, C.AC + C.CASH);
});

test('the projection fills the defensive class first while the plan has a first phase', () => {
  const C = { AC: 6000, DV: 1000, CASH: 3000 };
  const cfg = { mensal: 1000, ra: 0, rd: 0, rc: 0, fase1: true, alvoDef: 0.25, split: { a: 0.6, d: 0.25, c: 0.15 } };
  const p = projM(C, cfg, 2);
  assert.equal(p[1].D, 2000); // all of it to the defensive class
  assert.equal(p[1].A, 6000);
  const q = projM(C, { ...cfg, fase1: false }, 1);
  assert.equal(q[1].A, 6600); // split by the targets
  assert.equal(q[1].D, 1250);
  assert.equal(q[1].C, 3150);
});

test('the plan counts what went to the defensive ETF since it started, and equity outside the plan', () => {
  const M = {
    ref: '2026-03-20', precos: {}, nomes: {},
    tx: [
      { d: '2026-01-05', t: 'B', isin: D, un: 5, amt: 700 }, { d: '2026-02-05', t: 'B', isin: D, un: 5, amt: 700 },
      { d: '2026-03-05', t: 'B', isin: 'IE00B5BMR087', un: 1, amt: 600 },
    ],
    mov: [{ d: '2026-01-02', t: 'DEP', v: 2500 }],
  };
  const r = planExec(calc(M, inst), M, { inicio: '2026-01-01', mensal: 700, defIsin: D, acoesIsin: A, fase1: true }, inst);
  assert.equal(r.nMes, 3);
  assert.equal(r.def, 1400);
  assert.equal(r.prev, 2100);
  assert.deepEqual(r.fora, ['SXR8']);
  assert.equal(r.ok, false);
  assert.match(r.txt, /fora do ETF de reforço \(VWCE\)/);
});

test('the demo portfolio adds up to the totals in its description, whatever the day', () => {
  for (const day of ['2026-12-14', '2027-03-01', '2028-07-31']) {
    const { model, settings } = demoModel(new Date(day + 'T12:00:00'));
    const C = calc(model, makeInst(settings.instrumentos));
    assert.equal(C.T, 39867, day);
    assert.equal(C.AC, 24801, day);
    assert.equal(C.DV, 8766, day);
    assert.equal(C.CASH, 6300, day);
    assert.equal(C.jur, 400, day);
    assert.ok(model.mov.every((m) => m.d <= model.ref) && model.tx.every((t) => t.d <= model.ref), day);
    assert.deepEqual(check(settings), [], day);
  }
});

test('the settings check names what is wrong, in words for the user', () => {
  assert.deepEqual(check({}), []);
  const s = structuredClone(DEMO);
  s.perfil.acoes.alvo = 70;
  assert.match(check(s).join(' '), /alvo de Ações tem de estar dentro da banda/);
  s.perfil.acoes = { alvo: 50, min: 40, max: 60 };
  assert.match(check(s).join(' '), /somam 95%/);
  assert.match(check({ plano: { mensal: 0 } }).join(' '), /data de início/);
});

test('without settings the Resumo still shows the figures and says what is missing', () => {
  const { model } = demoModel(new Date('2026-12-14T12:00:00'));
  const vm = resumoVM(calc(model, inst), model, {}, inst, '2026-12-14');
  assert.equal(vm.patrimonio, '39.867,00');
  assert.equal(vm.bands, null);
  const notes = Object.fromEntries(vm.notes.map(([k, v]) => [k, v]));
  assert.match(notes.Plano, /Ainda sem plano/);
  assert.match(notes['Fundo de emergência'], /Ainda sem fundo/);
  assert.match(vm.tiles[3].sub, /por definir/);
});

test('the tax note of the Resumo follows the funds held and the dividends', () => {
  const { model, settings } = demoModel(new Date('2026-12-14T12:00:00'));
  const note = (m) => Object.fromEntries(resumoVM(calc(m, inst), m, settings, inst, '2026-12-14').notes.map(([k, v]) => [k, v])).Fiscalidade;
  assert.match(note(model), /^sem imposto até à venda \(ETF de acumulação\)\. /);
  const withDiv = { ...model, mov: model.mov.concat([{ d: '2026-06-01', t: 'DIV', v: 12 }]) };
  assert.match(note(withDiv), /^os dividendos pagam IRS \(28%\) no ano em que são recebidos; as mais-valias, só na venda\. /);
  const dist = { ...model, nomes: { ...model.nomes, IE00TEST0001: 'Fictional World UCITS ETF (Dist)' }, tx: model.tx.concat([{ d: '2026-11-02', t: 'B', isin: 'IE00TEST0001', un: 1, amt: 100, fee: 0, tax: 0 }]) };
  assert.match(note(dist), /^os dividendos pagam IRS/);
  const unknown = { ...model, nomes: { ...model.nomes, IE00TEST0002: 'Fictional World UCITS ETF' }, tx: model.tx.concat([{ d: '2026-11-02', t: 'B', isin: 'IE00TEST0002', un: 1, amt: 100, fee: 0, tax: 0 }]) };
  assert.match(note(unknown), /confirma em Posições a política dos outros fundos/);
});
