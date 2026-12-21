// The portfolio against one world ETF (site/js/indice.js). The market here is fictional and known day by day, so that the
// replay, which only sees month ends and the prices paid, can be held against the truth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, addY, r2, tir } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { indiceVM, renderIndice, nivelDe, MARGEM, MARGEM_SEM } from '../site/js/indice.js';

const inst = makeInst({}), VWCE = 'IE00BK5BQT80', SXR8 = 'IE00B5BMR087', IWDA = 'IE00B4L5Y983', XEON = 'LU0290358497', OUTRO = 'IE00BKM4GZ66';
const M0 = 2020 * 12 + 11, N = 71, DIA = 864e5; // the series: 01/2021 to 11/2026
let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
// One market a day for the whole world, and each ETF with a part of its own on top.
const iso = (n) => new Date(n * DIA).toISOString().slice(0, 10), dn = (d) => Date.parse(d + 'T00:00:00Z') / DIA, d0 = dn('2020-12-31');
const P = { [VWCE]: [100], [SXR8]: [400], [IWDA]: [70], [XEON]: [130], [OUTRO]: [30] };
for (let n = 1; n <= dn('2026-12-31') - d0; n++) {
  const m = 0.0003 + (rnd() - 0.5) * 0.03, own = () => (rnd() - 0.5) * 0.006;
  for (const [i, x] of [[VWCE, m], [SXR8, m + own()], [IWDA, m + own()], [XEON, 0.00006], [OUTRO, m + 4 * own()]]) P[i].push(P[i][n - 1] * (1 + x));
}
const px = (i, d) => P[i][dn(d) - d0], fim = (i) => { const m = M0 + i; return iso(Date.UTC(Math.floor(m / 12), m % 12 + 1, 0) / DIA); };
const serie = (i) => Array.from({ length: N }, (_, k) => px(i, fim(k + 1)) / px(i, fim(k)) - 1);
const D = { m0: M0, r: { aw: serie(VWCE), sp: serie(SXR8), wd: serie(IWDA), eu: serie(VWCE), ca: serie(XEON), ob: serie(XEON) } };
const F = Object.fromEntries(Object.keys(P).map((i) => [i, Object.fromEntries([N - 2, N - 1, N].map((k) => [fim(k).slice(0, 7), px(i, fim(k))]))]));
const REF = '2026-12-10', E = '2026-11-30';
const compra = (d, isin, v, preco = px(isin, d)) => ({ d, t: 'B', isin, un: v / preco, amt: v + 1, fee: 1, tax: 0 });
const venda = (d, isin, un) => ({ d, t: 'S', isin, un, amt: un * px(isin, d), fee: 1, tax: 0 });
const dep = (d, v, t = 'DEP') => ({ d, t, v });
const carteira = (tx, mov, ref = REF) => ({ ref, nomes: {}, precos: {}, tx, mov });
const ver = (m, s = D, f = F, i = inst) => indiceVM(calc(m, i), m, i, s, f);
const verdade = (l) => l.reduce((a, [d, v]) => a + v / px(VWCE, d) * px(VWCE, E), 0);

test('who only has the world ETF gets back their own portfolio, whatever the day of each buy', () => {
  const m = carteira([compra('2024-03-13', VWCE, 3000), compra('2025-04-08', VWCE, 1500), venda('2025-10-21', VWCE, 5), compra('2026-02-28', VWCE, 700)], [dep('2024-03-13', 3001), dep('2025-04-08', 2500), dep('2026-02-28', 701)]);
  const v = ver(m);
  assert.equal(v.E, E);
  assert.ok(Math.abs(v.idx - v.acoes) < 0.02, v.idx + ' against ' + v.acoes);
  assert.equal(v.igual, true);
  assert.equal(v.margem, MARGEM);
  assert.ok(Math.abs(v.tudo - verdade(m.mov.map((x) => [x.d, x.v]))) < 0.02);
  assert.match(renderIndice(v), /praticamente o mesmo/);
});

test('random portfolios of three ETFs: close to the day-by-day truth, and never the wrong winner', () => {
  let n = 0, ditos = 0, pior = 0, com = 0, sem = 0;
  for (let k = 0; k < 300; k++) {
    const tx = [], mov = [], ds = Array.from({ length: 1 + Math.floor(rnd() * 25) }, () => addY('2023-01-10', 0, Math.floor(rnd() * 1300))).sort();
    for (const d of ds) { const v = 100 + rnd() * 3000; tx.push(compra(d, [VWCE, SXR8, IWDA][Math.floor(rnd() * 3)], v)); mov.push(dep(d, v + 1)); }
    const m = carteira(tx, mov), v = ver(m), t = verdade(tx.map((x) => [x.d, x.amt - 1]));
    pior = Math.max(pior, Math.abs(v.idx / t - 1));
    com += Math.abs(v.idx / t - 1);
    // The same with the month ends alone.
    const L = nivelDe(D, [], F);
    sem += Math.abs(tx.reduce((a, x) => a + (x.amt - 1) / L.nivel(x.d), 0) * L.fimDe(N) / t - 1);
    if (!v.igual) { ditos++; assert.equal(Math.sign(v.dif), Math.sign(v.acoes - t)); }
    n++;
  }
  assert.equal(n, 300);
  assert.ok(ditos > 50, String(ditos));
  assert.ok(pior < 0.02, 'worst ' + pior);
  assert.ok(sem > 2 * com, 'the buy prices are what makes it close: ' + com / n + ' against ' + sem / n);
});

test('the three rows: the account and the defensive stay as they are, and each return counts the days', () => {
  const m = carteira([compra('2024-06-05', SXR8, 4000), compra('2025-01-15', XEON, 2000)], [dep('2024-06-01', 8000), dep('2025-07-01', 150, 'JUR'), dep('2026-01-10', -500, 'LEV')]);
  const v = ver(m), din = 8000 - 4001 - 2001 + 150 - 500, un = 2000 / px(XEON, '2025-01-15');
  assert.equal(v.dep, 7500);
  assert.ok(Math.abs(v.fora - (din + un * px(XEON, E))) < 0.02);
  assert.ok(Math.abs(v.total - v.acoes - v.fora) < 0.02 && Math.abs(v.mesmo - v.idx - v.fora) < 0.02);
  assert.deepEqual(v.linhas.map((l) => l.v), [v.total, v.mesmo, v.tudo]);
  for (const l of v.linhas) assert.ok(Math.abs(l.tir - tir(m.mov, l.v, E)) < 1e-5, l.nome);
  assert.equal(v.custo, r2(v.tudo - v.mesmo));
});

test('a dividend counts once: it is in the account, so it leaves the index', () => {
  const tx = [compra('2025-03-04', VWCE, 5000)], sem = ver(carteira(tx, [dep('2025-03-01', 5001)])), com = ver(carteira(tx, [dep('2025-03-01', 5001), dep('2026-03-02', 80, 'DIV')]));
  assert.ok(Math.abs(sem.idx - com.idx - verdade([['2026-03-02', 80]])) < 1);
  assert.equal(com.tudo, sem.tudo);
  assert.equal(com.dep, sem.dep);
});

test('the month: the last one whole, with the series and every close', () => {
  const m = (ref) => carteira([compra('2025-03-04', SXR8, 1000)], [dep('2025-03-01', 1001)], ref);
  assert.equal(ver(m('2026-11-30')).E, '2026-11-30');
  assert.equal(ver(m('2026-11-29')).E, '2026-10-31');
  assert.equal(ver(m(REF), { ...D, r: Object.fromEntries(Object.entries(D.r).map(([k, s]) => [k, s.slice(0, -1)])) }).E, '2026-10-31');
  assert.equal(ver(m(REF), D, { [SXR8]: { '2026-09': F[SXR8]['2026-09'] } }).E, '2026-09-30');
});

test('nothing to compare, no card', () => {
  const b = compra('2025-03-04', SXR8, 1000), mov = [dep('2025-03-01', 1001)];
  assert.equal(ver(carteira([b], mov), null), null, 'no series');
  assert.equal(ver(carteira([b], mov), D, {}), null, 'no close');
  assert.equal(ver(carteira([compra('2025-03-04', XEON, 1000)], mov)), null, 'no shares');
  assert.equal(ver(carteira([b, venda('2025-06-02', SXR8, 50)], mov)), null, 'units sold that were never bought');
  assert.equal(ver(carteira([compra('2026-12-02', SXR8, 1000)], [dep('2026-12-01', 1001)])), null, 'bought after the last whole month');
  assert.equal(ver(carteira([{ ...b, d: '2020-06-01' }], mov)), null, 'before the series');
  assert.equal(renderIndice(null), '');
});

test('withdrawals beyond what the index would hold leave that row out, not the others', () => {
  const v = ver(carteira([compra('2025-03-04', SXR8, 1000)], [dep('2025-03-01', 1001), dep('2025-05-05', 300, 'JUR'), dep('2025-05-06', 5000, 'JUR'), dep('2025-06-02', -4000, 'LEV')]));
  assert.equal(v.tudo, undefined);
  assert.equal(v.linhas.length, 2);
  assert.doesNotMatch(renderIndice(v), /última linha|undefined|NaN/);
});

test('an ETF without a series of its own: the wider margin; units that came free do not move the market', () => {
  const a = ver(carteira([compra('2025-03-04', OUTRO, 1000)], [dep('2025-03-01', 1001)]));
  assert.equal(a.margem, MARGEM_SEM);
  const b = compra('2025-03-04', SXR8, 1000), livre = { d: '2025-03-04', t: 'B', isin: SXR8, un: 1, amt: 0, fee: 0, tax: 0 };
  assert.equal(ver(carteira([b, livre], [dep('2025-03-01', 1001)])).idx, ver(carteira([b], [dep('2025-03-01', 1001)])).idx);
});

test('the class the user set decides what is a share', () => {
  const m = carteira([compra('2025-03-04', SXR8, 1000), compra('2025-03-05', IWDA, 1000)], [dep('2025-03-01', 2002)]);
  assert.ok(ver(m, D, F, makeInst({ [IWDA]: { classe: 'Defensivo' } })).acoes < ver(m).acoes * 0.7);
});

test('the words: more, less, the same, and no return a year before one year', () => {
  const v = { E, dep: 100, total: 110, margem: 0.015, acoes: 60, fora: 50, idx: 50, mesmo: 100, dif: 10, igual: false, tudo: 130, custo: 30, perto: false, linhas: [{ nome: 'A', v: 110, g: 10, tir: null }] };
  assert.match(renderIndice(v), /<b>10 € a mais<\/b> com a tua escolha[\s\S]*deu 30 € a menos[\s\S]*n\/d[\s\S]*precisa de um ano/);
  assert.match(renderIndice({ ...v, dif: -10, custo: -30 }), /10 € a menos<\/b>[\s\S]*deu 30 € a mais/);
  assert.match(renderIndice({ ...v, igual: true, perto: true }), /praticamente o mesmo[\s\S]*quase o mesmo/);
});

test('a CSV with thousands of card payments is compared at once', () => {
  const mov = [dep('2023-01-02', 90000)];
  for (let i = 0; i < 6000; i++) mov.push(dep(addY('2023-01-03', 0, i % 1350), -5, 'OUT'));
  const tx = Array.from({ length: 200 }, (_, i) => compra(addY('2023-01-05', 0, i * 6), SXR8, 50)), t0 = performance.now();
  assert.ok(ver(carteira(tx, mov)).tudo > 0);
  assert.ok(performance.now() - t0 < 1000);
});

test('the demo\'s movements go through whole, on fictional series', () => {
  const { model: m, settings: s, fechos } = demoModel(new Date('2026-12-21T12:00:00Z')), i = makeInst(s.instrumentos), v = indiceVM(calc(m, i), m, i, D, fechos);
  assert.equal(v.linhas.length, 3);
  assert.doesNotMatch(renderIndice(v), /NaN|undefined|Infinity/);
});
