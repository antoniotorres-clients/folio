// The sales of a year as the lines of the IRS return (site/js/vendasirs.js), against the engine. All sales are fictional.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, addY, r2 } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { linhasIrs, vendasIrsVM, renderVendasIrs, paraCopiar, paraCsv, tabela } from '../site/js/vendasirs.js';

const inst = makeInst({}), D = '2026-12-21', SXR8 = 'IE00B5BMR087', IWDA = 'IE00B4L5Y983', XEON = 'LU0290358497';
const { model: M, settings: S } = demoModel(new Date(D + 'T12:00:00Z'));
const op = (t, d, isin, un, amt, fee = 1, tax = 0) => ({ d, t, isin, un, amt, fee, tax });
const com = (tx, base = M) => ({ ...base, ref: D, tx: [...base.tx, ...tx] });
const so = (tx, nomes = {}) => ({ ref: D, nomes, precos: {}, tx, mov: [{ d: '2019-12-01', t: 'DEP', v: 1e6 }] });
const ver = (m, s = S, ui = {}) => vendasIrsVM(calc(m, inst), m, s, inst, ui);
const linhas = (m, s = S) => linhasIrs(calc(m, inst), m, s, inst);
const soma = (l, f) => l.reduce((a, x) => a + f(x), 0);
const perto = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol + 1e-9, (m || '') + ' ' + a + ' against ' + b);

test('no sale, no card', () => {
  assert.equal(ver(M), null);
  assert.equal(renderVendasIrs(null), '');
});

test('each sale by lots, in the annex of its day, with the costs of buying and selling apart', () => {
  // The demo moved to the branch on 2026-09-01.
  const L = linhas(com([op('S', '2026-07-15', IWDA, 10, 1080), op('S', '2026-11-10', SXR8, 6, 3780)]));
  assert.deepEqual(L.map((l) => [l.anexo, l.tk, l.fonte, l.codigo, l.d, l.rea, l.dAq, l.aq, l.desp, l.contra, l.aberto]), [
    ['J', 'IWDA', '372', 'G20', '2026-07-15', 1080, '2025-02-21', 933, 1.33, '276', 'Sim'],
    ['G', 'SXR8', '372', 'G22', '2026-11-10', 3150, '2024-10-21', 2399, 1.83, '620', 'Sim'],
    ['G', 'SXR8', '372', 'G22', '2026-11-10', 630, '2025-04-21', 549.75, 0.42, '620', 'Sim'],
  ]);
});

test('a lot sold in parts gives back exactly what it cost, with its fee and its tax', () => {
  const L = linhas(so([op('B', '2024-01-10', SXR8, 3, 1003.5, 1, 2.5), op('S', '2025-02-01', SXR8, 1, 400), op('S', '2026-02-01', SXR8, 0.7, 300), op('S', '2026-03-01', SXR8, 1.3, 600)]), { sucursal: 'alema' });
  assert.equal(L.length, 3);
  perto(soma(L, (l) => l.aq), 1000, 0.015);
  perto(soma(L, (l) => l.desp), 3.5 + 3, 0.015);
});

test('two sales of the same fund on the same day stay two sales, whatever the order in the file', () => {
  const m = so([op('S', '2026-03-01', SXR8, 1, 500, 1), op('S', '2026-03-01', SXR8, 1, 510, 2), op('B', '2025-01-02', SXR8, 3, 1201)]);
  assert.deepEqual(linhas(m, { sucursal: 'alema' }).map((l) => [l.rea, r2(l.desp)]), [[500, 1.33], [510, 2.33]]);
});

test('random sales: the cents of a sale add up to it, and the gain is the engine\'s', () => {
  let seed = 31, vendas = 0;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 400; k++) {
    const tx = [], n = 1 + Math.floor(rnd() * 15), q = 1 + Math.floor(rnd() * 3);
    let have = 0;
    for (let i = 0; i < n; i++) { const un = Math.round(rnd() * 5e6) / 1e6 + 0.01; have += un; tx.push(op('B', addY('2020-01-05', 0, i * 130), SXR8, un, r2(un * (300 + rnd() * 300) + 1))); }
    for (let i = 0; i < q; i++) { const un = Math.floor(have / q * (0.3 + rnd() * 0.6) * 1e6) / 1e6; tx.push(op('S', addY('2026-02-01', 0, i * 60), SXR8, un, r2(un * (400 + rnd() * 200)))); }
    const m = so(tx), C = calc(m, inst), L = linhasIrs(C, m, S, inst);
    assert.equal(L.length, C.realized.length);
    for (const t of tx.filter((x) => x.t === 'S')) {
      const l = L.filter((x) => x.d === t.d), r = C.realized.filter((x) => x.d === t.d);
      perto(soma(l, (x) => x.rea), t.amt, 0, 'the sale');
      perto(soma(l, (x) => x.rea - x.aq - x.desp), soma(r, (x) => x.rea - x.fee - x.aq), 0.0101, 'the gain');
      assert.ok(l.every((x) => x.rea >= 0 && x.aq >= 0 && x.desp >= 0));
      vendas++;
    }
  }
  assert.ok(vendas > 600);
});

test('the year: the last one with sales first, the one chosen after, and its sums', () => {
  const m = com([op('S', '2025-06-02', SXR8, 1, 600), op('S', '2026-07-15', IWDA, 10, 1080), op('S', '2026-11-10', SXR8, 6, 3780)]);
  const v = ver(m);
  assert.deepEqual([v.anos, v.ano, v.anexos.map((a) => a.a)], [['2026', '2025'], '2026', ['J', 'G']]);
  for (const a of v.anexos) for (const k of ['rea', 'aq', 'desp']) perto(a[k], soma(a.linhas, (l) => l[k]), 0.001);
  assert.deepEqual([ver(m, S, { ano: '2025' }).ano, ver(m, S, { ano: '1999' }).ano], ['2025', '2026']);
  assert.match(renderVendasIrs(v), /aria-pressed="true">2026/);
  assert.match(renderVendasIrs(v), /Campos do impresso em vigor em 20\d\d; o do ano seguinte/);
});

test('without the day of the move the page asks for it instead of choosing an annex', () => {
  const v = ver({ ...com([op('S', '2026-07-15', IWDA, 10, 1080)]), mig: [] }, { ...S, sucursal: undefined });
  assert.deepEqual([v.semData, v.anexos.length], [true, 0]);
  assert.match(renderVendasIrs(v), /Indica em Dados/);
});

test('under 365 days, the 365th day is no longer marked', () => {
  const um = (d) => linhas(so([op('B', '2025-03-10', SXR8, 1, 401), op('S', d, SXR8, 1, 500)]))[0].curto;
  assert.deepEqual([um('2026-03-09'), um('2026-03-10')], [true, false]);
});

test('what the page cannot know is said, never made up', () => {
  const m = so([op('B', '2024-01-10', 'US0000000001', 1, 101), op('S', '2026-03-01', 'US0000000001', 1, 150), op('B', '2024-01-10', 'XS0000000001', 1, 101), op('S', '2026-03-01', 'XS0000000001', 2, 300)], { US0000000001: 'Empresa Exemplo Inc', XS0000000001: 'Exemplo UCITS (Acc)' });
  const v = ver(m, { sucursal: 'alema' }), [a, b] = v.anexos[0].linhas;
  assert.deepEqual([a.codigo, a.aberto, a.fonte], ['a confirmar', 'a confirmar', '840']);
  assert.deepEqual([b.codigo, b.aberto, b.fonte], ['G20', 'Sim', 'a confirmar']);
  assert.match(v.notas.map((n) => n[1]).join(' '), /não tem a compra de todas as unidades.*não reconhece US0000000001 como fundo/);
  assert.equal(tabela(linhas(com([op('S', D, SXR8, 1, 600)])), 'G')[1][2], '', 'the NIF of the issuer is left empty');
});

test('the copy and the file: the columns of the form, decimal commas, and no formula in a cell', () => {
  const L = linhas(com([op('S', '2026-11-10', SXR8, 6, 3780)]));
  for (const a of ['G', 'J']) for (const r of tabela(L, a)) assert.equal(r.length, a === 'G' ? 15 : 16);
  assert.equal(paraCopiar(L, 'G').split('\n')[1], ['SXR8', SXR8, '', 'G22', '2026', '11', '10', '3150,00', '2024', '10', '21', '2399,00', '1,83', '620', 'Sim'].join('\t'));
  const csv = paraCsv(L, 'G');
  assert.ok(csv.startsWith('\ufeffTítulo;ISIN;NIF da entidade emitente;') && csv.endsWith('\r\n'));
  assert.equal(csv.trim().split('\r\n').length, 3);
  const mau = paraCsv([{ ...L[0], tk: '=1+1;"x"' }], 'G').split('\r\n')[1];
  assert.ok(mau.startsWith("\"'=1+1;\"\"x\"\"\";"), mau);
  assert.doesNotMatch(renderVendasIrs({ ...ver(com([op('S', D, SXR8, 1, 600)])), anexos: [{ a: 'G', titulo: 'x', linhas: [{ ...L[0], tk: '<img>' }], rea: 0, aq: 0, desp: 0 }] }), /<img>/);
});
