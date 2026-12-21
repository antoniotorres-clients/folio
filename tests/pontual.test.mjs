// The one-off reinforcement of Plano (site/js/pontual.js) against the engine and a grid of every split, and the
// recorded ones in the plan's execution (comprasPontuais and planExec in engine.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, planExec, comprasPontuais } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { check, MAX_PONTUAIS } from '../site/js/settings.js';
import { makeBackup } from '../site/js/backup.js';
import { divide, pontualVM, renderPontual } from '../site/js/pontual.js';

const D = '2026-12-21', inst = makeInst({}), { model: M, settings: S } = demoModel(new Date(D + 'T12:00:00Z')), C = calc(M, inst);
const EQ = S.plano.acoesIsin, DF = S.plano.defIsin;
const ver = (X, s = S, naConta = false, c = C, m = M) => pontualVM(c, m, s, inst, { txt: String(X), valor: X, naConta });
const partes = (v) => v.linhas.map((l) => l.v);
// The portfolio after the buys, written as transactions; fee: the order's cost, inside the amount.
const depois = (compras, dep, d = D) => ({ ...M, ref: d > M.ref ? d : M.ref, mov: dep ? [...M.mov, { d, t: 'DEP', v: dep }] : M.mov,
  tx: [...M.tx, ...Object.entries(compras).map(([isin, v]) => ({ d, t: 'B', isin, un: (v - 1) / C.posBy[isin].preco, amt: v, fee: 1, tax: 0 }))] });
const pesos = (c) => [c.AC, c.DV, c.CASH].map((v) => v / c.T * 100);
let seed = 9;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

test('no other split ends nearer to the targets', () => {
  const dist = (V, x, t) => { const T = V.reduce((a, v, i) => a + v + x[i], 0); return Math.hypot(...V.map((v, i) => (v + x[i]) / T * 100 - t[i])); };
  for (let k = 0; k < 400; k++) {
    const V = [rnd() * 30000, rnd() * 20000, rnd() * 10000], a = Math.round(rnd() * 90), d = Math.round(rnd() * (100 - a)), t = [a, d, 100 - a - d], X = 50 + rnd() * 15000, x = divide(V, X, t), G = 40;
    assert.ok(Math.abs(x.reduce((s, v) => s + v, 0) - X) < 1e-6 && Math.min(...x) >= 0);
    for (let i = 0; i <= G; i++) for (let j = 0; j <= G - i; j++) assert.ok(dist(V, [X * i / G, X * j / G, X * (G - i - j) / G], t) > dist(V, x, t) - 1e-9);
  }
  assert.deepEqual(divide([0, 0, 0], 1000, [55, 30, 15]).map(Math.round), [550, 300, 150]);
});

test('the demo: the amounts, and the weights the engine gives after the same buys', () => {
  assert.deepEqual([1500, 5000, 10000].map((X) => partes(ver(X))), [[0, 1500, 0], [0, 4632, 368], [2626, 6194, 1180]]);
  for (const [X, naConta] of [[500, false], [5000, false], [10000, false], [20000, false], [3000, true], [6000, true]]) {
    const v = ver(X, S, naConta), w = pesos(calc(depois(v.registo.compras, naConta ? 0 : X), inst));
    assert.ok(Math.abs(partes(v).reduce((a, b) => a + b, 0) - X) < 0.005);
    v.linhas.forEach((l, i) => assert.ok(Math.abs(l.depois - w[i]) < 0.01, `${X} ${l.nome}: ${l.depois} and ${w[i]}`));
  }
  assert.match(ver(1500).frase, /^Compra 1\.500 € de XEON\. .*seriam precisos cerca de 5\.226 €\.$/);
  assert.match(ver(10000).frase, /^Compra 2\.626 € de VWCE e 6\.194 € de XEON; 1\.180 € ficam na conta\. A carteira fica nos alvos/);
});

test('money already in the account is not counted twice, and cannot be more than the account has', () => {
  assert.deepEqual(partes(ver(3000, S, true)), [0, 1757, 1243]);
  assert.match(ver(7000, S, true).erro, /^A conta só tem 6\.300,00 €/);
});

test('the emergency fund missing in the account comes first', () => {
  const s = { ...S, fora: [], fundo: { despesas: 1500, meses: 6 } }, v = ver(4000, s); // 9.000 € needed, 6.300 € there
  assert.equal(v.linhas[2].v, 2700);
  assert.match(v.notas[0], /faltavam 2\.700 € na conta, e só o resto/);
  assert.match(ver(1000, s).notas[0], /ainda faltam 1\.700 €/);
  assert.deepEqual(ver(1000, s).registo, null);
  assert.deepEqual(ver(1500).notas, []); // the demo's fund is outside Trade Republic
});

test('small buys join the other one, cents stay in the account, and parts not set are not guessed', () => {
  const v = ver(5290); // the shares would get less than 100 €
  assert.equal(v.linhas[0].v, 0);
  assert.equal(ver(1234.56).linhas[1].v, 1234);
  assert.equal(ver(1234.56).linhas[2].v, 0.56);
  const s = { ...S, plano: undefined }, w = ver(10000, s);
  assert.match(w.frase, /^Compra 2\.626 € em ações e 6\.194 € no defensivo/);
  assert.equal(w.registo, null);
  assert.equal(ver(10000, { ...S, perfil: undefined }), null);
  assert.match(pontualVM(C, M, S, inst, { txt: 'x', valor: null, naConta: false }).erro, /maior do que zero/);
  assert.match(renderPontual(pontualVM(C, M, S, inst, { txt: '"><b>', valor: null, naConta: false })), /value="&quot;&gt;&lt;b&gt;"/);
});

test('a recorded reinforcement does not turn the execution of the plan into a deviation', () => {
  const v = ver(10000), p = [{ d: D, ...v.registo }], m = depois(v.registo.compras, 10000), c = calc(m, inst), run = (x) => planExec(c, m, S.plano, inst, S.perfil, x), antes = planExec(C, M, S.plano, inst, S.perfil);
  assert.equal(run(undefined).ok, false);
  assert.equal(run(p).ok, true);
  assert.equal(run(p).def, antes.def);
  assert.equal(run(p).eqTot, 0);
  assert.match(run(p).txt, /À parte, 8\.820,00 € de reforços pontuais registados\./);
  // With none recorded, or one not bought yet, everything reads as before.
  for (const x of [undefined, [], p]) assert.deepEqual(planExec(C, M, S.plano, inst, S.perfil, x), antes);
  assert.equal(ver(10000, { ...S, pontuais: p }).registado, true);
  assert.equal(ver(10000, { ...S, pontuais: p }).registos[0].chip, 'ainda não aparece no CSV');
  assert.equal(ver(10000, { ...S, pontuais: p }, false, c, m).registos[0].chip, 'comprado');
});

test('the buys of a reinforcement are told from the monthly ones, by amount and date', () => {
  const b = (d, amt, isin = DF) => ({ d, t: 'B', isin, un: 1, amt, fee: 0, tax: 0 }), p = [{ d: '2026-12-10', v: 3000, compras: { [DF]: 3000 } }];
  const fora = (tx, q = p) => [...comprasPontuais(tx, q).fora].map((t) => t.amt);
  assert.deepEqual(fora([b('2026-12-08', 800), b('2026-12-12', 2990), b('2027-01-08', 800)]), [2990]);
  assert.deepEqual(fora([b('2026-12-08', 800), b('2026-12-12', 1400), b('2026-12-14', 1600)]), [1400, 1600]);
  assert.deepEqual(fora([b('2026-12-08', 800), b('2027-01-08', 800)]), []);
  assert.deepEqual(fora([b('2026-11-20', 3000), b('2027-02-01', 3000), b('2026-12-11', 3000, EQ)]), []);
  assert.deepEqual(fora([b('2026-12-12', 3000)], [p[0], p[0]]), [3000]); // two records never share a buy
});

test('the records are checked as the other settings, and go in the backup', () => {
  const ok = { d: D, v: 100, compras: { [DF]: 100 } };
  assert.deepEqual(check({ ...S, pontuais: [ok] }), []);
  for (const x of [{ ...ok, d: 'x' }, { ...ok, v: 0 }, { ...ok, compras: {} }, { ...ok, compras: { abc: 1 } }, { ...ok, compras: { [DF]: '1' } }, null]) assert.equal(check({ ...S, pontuais: [x] }).length, 1);
  assert.equal(check({ ...S, pontuais: Array(MAX_PONTUAIS + 1).fill(ok) }).length, 1);
  const kept = JSON.stringify({ ...S, v: 1, pontuais: [ok] });
  assert.deepEqual(makeBackup((k) => (k === 'money.settings.v1' ? kept : null), D + 'T10:00:00Z').partes.preferencias.pontuais, [ok]);
});
