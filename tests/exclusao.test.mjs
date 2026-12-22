// The exclusion by holding period only for securities admitted to trading and units of open funds (CIRS art. 43, no. 5):
// a derivative, a certificate (an ETC) or a class not known pays the rate on the whole gain. Fictional lots and files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, excl, semExcl } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { csvParse, merge, oldReading, oldReadingMsg, OLD_READING_3, READING } from '../site/js/csv.js';
import { fiscVM } from '../site/js/fiscalidade.js';
import { posVM } from '../site/js/posicoes.js';
import { calVM } from '../site/js/calendario.js';
import { fusao } from '../site/js/semelhancas.js';
import { resumoVM } from '../site/js/resumo.js';
import { eventos } from '../site/js/ics.js';
import { checkData } from '../site/js/store.js';

const D = '2026-12-21', inst = makeInst({}), { settings: S } = demoModel(new Date(D + 'T12:00:00Z'));
const ETF = 'IE00BK5BQT80', TURBO = 'DE000TEST001';
const near = (a, b, tol = 0.006) => assert.ok(Math.abs(a - b) <= tol, a + ' is not ' + b);
// Two lots bought in 2016 (more than 8 years held), each with 1.000 € of gain; the turbo sold in part in 2020.
const modelo = (classes) => ({
  v: 1, ref: D, nomes: { [TURBO]: 'Fictional Turbo Long' }, classes,
  precos: { [ETF]: { p: 200, d: D, src: 'teste' }, [TURBO]: { p: 20, d: D, src: 'teste' } },
  tx: [{ d: '2016-01-04', t: 'B', isin: ETF, un: 10, amt: 1000, fee: 0 }, { d: '2016-01-04', t: 'B', isin: TURBO, un: 150, amt: 1500, fee: 0 },
    { d: '2020-01-06', t: 'S', isin: TURBO, un: 50, amt: 800, fee: 0 }],
  mov: [{ d: '2016-01-04', t: 'DEP', v: 3000 }],
});

test('the classes of the export that keep the exclusion, and the ones that do not', () => {
  for (const ac of [undefined, '', 'FUND', 'ETF', 'STOCK', 'BOND', 'fund']) assert.equal(semExcl(ac), false, String(ac));
  for (const ac of ['DERIVATIVE', 'ETC', 'ETN', 'ETP', 'WARRANT', 'PRIVATE_FUND']) assert.equal(semExcl(ac), true, ac);
  assert.deepEqual(['2018-01-05', '2021-01-04', '2024-01-04'].map((d) => excl('2016-01-04', d)), [0.1, 0.2, 0.3]);
  assert.deepEqual(['2018-01-05', '2021-01-04', '2024-01-04'].map((d) => excl('2016-01-04', d, true)), [0, 0, 0]);
});

test('a derivative pays the rate on the whole gain, held or sold, and a fund keeps its 30%', () => {
  const C = calc(modelo({ [ETF]: 'FUND', [TURBO]: 'DERIVATIVE' }), inst);
  // Latent: 1.000 € × 70% of the fund + 1.000 € of the turbo.
  near(C.irs, 0.28 * (700 + 1000));
  assert.deepEqual(C.openLots.map((l) => [l.isin, l.sx]), [[ETF, false], [TURBO, true]]);
  assert.deepEqual(C.realized.map((r) => [r.isin, r.excl, r.sx]), [[TURBO, 0, true]]);
  assert.equal(C.posBy[TURBO].sx, true);
  // Without classes (data read before they were kept), every lot keeps the exclusion, as before.
  near(calc(modelo(undefined), inst).irs, 0.28 * 0.7 * 2000);
  assert.equal(calc(modelo(undefined), inst).realized[0].excl, 0.1);
  // Semelhanças: a lot without the exclusion has no date on which its sale costs less.
  const f = fusao([{ d: '2025-06-02', valor: 2000, custo: 1000, sx: true }], 0.2, 0.1, { av: D });
  near(f.irs0, 280);
  assert.deepEqual(f.datas, []);
  assert.equal(fusao([{ d: '2025-06-02', valor: 2000, custo: 1000 }], 0.2, 0.1, { av: D }).datas.length, 3);
});

test('the pages leave the derivative out of the bands and dates, and say why', () => {
  const M = modelo({ [ETF]: 'FUND', [TURBO]: 'DERIVATIVE' }), C = calc(M, inst), tk = C.posBy[TURBO].tk;
  const vm = fiscVM(C, M, S, { tax: 0 });
  assert.equal(vm.lotes.length, 1);
  // The bands are of age: the turbo, held 10 years, is in none of them, and the fund is in the 8 years.
  assert.deepEqual(vm.bands.map((b) => b.tip.lines.find((l) => l[0] === 'Lotes nesta faixa hoje')[1]), ['0', '0', '0', '1']);
  assert.match(vm.lotBox, new RegExp('1 lote de ' + tk + ' \\(DERIVATIVE\\) não tem exclusão.*28% sobre todo o ganho'));
  const p = posVM(C, M, S, inst), linha = JSON.stringify(p);
  assert.ok(linha.includes('IRS se vendesse hoje","280,00 €'), 'Posições: the turbo taxed on the whole gain');
  assert.ok(linha.includes('IRS se vendesse hoje","196,00 €'), 'Posições: the fund with 30% excluded');
  // A turbo bought now: the Calendário shows 365 days for it, never the 2, 5 or 8 years; no page or file gives it a
  // day on which its rate goes down. The same lot as a fund has them all.
  const novo = (cl) => ({ ...M, classes: { [TURBO]: cl }, tx: [{ d: '2026-06-01', t: 'B', isin: TURBO, un: 10, amt: 100, fee: 0 }], mov: [{ d: '2026-06-01', t: 'DEP', v: 200 }] });
  const ver = (m) => { const c = calc(m, inst); return { cal: JSON.stringify(calVM(c, m, S, inst)), res: JSON.stringify(resumoVM(c, m, S, inst, D)), tiles: fiscVM(c, m, S, { tax: 0 }).tiles.map((t) => t.b), ics: eventos(c, S, null, D).filter((e) => /^lote-/.test(e.uid)).length }; };
  const d = ver(novo('DERIVATIVE')), f = ver(novo('FUND'));
  assert.match(d.cal, /365 dias/);
  assert.doesNotMatch(d.cal, /2 anos|5 anos|8 anos/);
  assert.match(f.cal, /Passa os 2 anos/);
  assert.doesNotMatch(d.res, /mais de 2 anos/);
  assert.match(f.res, /Primeiros lotes com mais de 2 anos a 02\/06\/2028/);
  assert.ok(!d.tiles.includes('a próxima taxa a baixar') && f.tiles.includes('a próxima taxa a baixar'));
  assert.deepEqual([d.ics, f.ics], [0, 1]); // the file holds the next ANOS_ICS years: the fund's 2 years only
});

// A file of the official export: the class of each ISIN is kept, merged, and the products without the exclusion said.
const H = 'datetime,date,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,transaction_id';
const row = (id, d, type, ac, isin, sh, px, amt) => [d + 'T10:00:00Z', d, 'TRADING', type, ac, 'Fictional', isin, sh, px, amt, '-1.00', '', 'EUR', id].join(',');
const FILE = [H, [D + 'T09:00:00Z', '2026-01-05', 'CASH', 'CUSTOMER_INBOUND', '', '', '', '', '', '5000.00', '', '', 'EUR', 'x0'].join(','),
  row('x1', '2026-01-06', 'BUY', 'FUND', ETF, '10', '100', '-1000.00'), row('x2', '2026-01-06', 'BUY', 'DERIVATIVE', TURBO, '100', '5', '-500.00'),
  row('x3', '2026-01-07', 'BUY', 'ETC', 'DE000TSTETC1', '10', '50', '-500.00')].join('\n') + '\n';

test('the import keeps the class of each ISIN and says which products have no exclusion', () => {
  const P = csvParse(FILE);
  assert.deepEqual(P.classes, { [ETF]: 'FUND', [TURBO]: 'DERIVATIVE', DE000TSTETC1: 'ETC' });
  const aviso = P.warn.find((w) => /sem a exclusão/.test(w));
  assert.ok(aviso && aviso.includes(TURBO + ' (DERIVATIVE)') && aviso.includes('DE000TSTETC1 (ETC)') && !aviso.includes(ETF), aviso);
  assert.match(aviso, /artigo 43\.º, n\.º 5/);
  const M = merge({ tx: [], mov: [], precos: {}, nomes: {}, classes: { IE00TEST0009: 'STOCK' }, ref: null }, P, 'a.csv', D);
  assert.equal(M.imp, READING);
  assert.deepEqual(M.classes, { IE00TEST0009: 'STOCK', [ETF]: 'FUND', [TURBO]: 'DERIVATIVE', DE000TSTETC1: 'ETC' });
  assert.equal(calc(M, inst).posBy.DE000TSTETC1.sx, true);
});

test('data read before the classes were kept asks for the file again only with a product that is not a known ETF', () => {
  const M = merge(null, csvParse(FILE), 'a.csv', D);
  const antes = (m) => { const o = { ...m, imp: 3 }; delete o.classes; return o; };
  assert.equal(oldReading(M), false);
  assert.equal(oldReading(antes(M)), true);
  assert.equal(oldReadingMsg(antes(M)), OLD_READING_3);
  const soEtf = antes({ ...M, tx: M.tx.filter((t) => t.isin === ETF) });
  assert.equal(oldReading(soEtf), false);
  // Data of the first reading (no mark): flagged for the classes too, with the message that fits.
  const primeira = { ...antes(M), imp: undefined, mov: [] };
  assert.equal(oldReading(primeira), true);
  assert.equal(oldReadingMsg(primeira), OLD_READING_3);
  assert.equal(oldReading({ ...primeira, tx: primeira.tx.filter((t) => t.isin === ETF) }), false);
});

test('a kept portfolio or a backup with classes that are not text is refused', () => {
  const M = modelo({ [ETF]: 'FUND' });
  assert.deepEqual(checkData(M), []);
  for (const classes of [[], 'FUND', { [ETF]: 1 }, { [ETF]: { a: 1 } }]) assert.deepEqual(checkData({ ...M, classes }), ['as classes dos produtos não são válidas'], JSON.stringify(classes));
});
