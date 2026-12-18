// The CSV import (site/js/csv.js), on fictional files only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvNum, csvRows, csvParse, merge, preview, typedNum, oldReading } from '../site/js/csv.js';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { check } from '../site/js/settings.js';

const H = 'datetime,date,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,transaction_id,counterparty_iban';
const file = (...rows) => [H, ...rows].join('\n');
const inst = makeInst({});

test('numbers follow the decimal convention of the file', () => {
  assert.equal(csvNum('1.234,56', ','), 1234.56);
  assert.equal(csvNum('1,234.56', ';'), 1234.56);
  assert.equal(csvNum('12,5', ','), 12.5);
  assert.equal(csvNum('1.000', ';'), 1000); // one dot and 3 digits, in a semicolon file: thousands
  assert.equal(csvNum('1.000', ','), 1); // the same in a comma file: a decimal dot
  assert.equal(csvNum('-2.410,00 €', ';'), -2410);
  assert.equal(csvNum('abc', ','), null);
  assert.equal(typedNum('2,5'), 2.5);
  assert.equal(typedNum('1.234,5'), 1234.5);
  assert.equal(typedNum('7%'), 7);
  assert.equal(typedNum('1.200'), 1200);
  assert.equal(typedNum('1.200.000'), 1200000);
  assert.equal(typedNum('0.125'), 0.125);
  assert.equal(typedNum('2.5'), 2.5);
});

test('the separator comes from the header, outside quotes', () => {
  assert.equal(csvRows('a;b;"c,d,e"\n1;2;3').delim, ';');
  assert.deepEqual(csvRows('a,b\n"x ""y""",2\r\n').rows, [['a', 'b'], ['x "y"', '2']]);
});

test('a file becomes buys, sells and cash movements, and the rest is counted as ignored', () => {
  const P = csvParse(file(
    '2025-01-03T10:00Z,2025-01-03,CASH,CUSTOMER_INBOUND,,,,,,5000.00,,,EUR,a1,PT50000000000000000000000',
    '2025-01-06T10:00Z,2025-01-06,TRADING,BUY,FUND,Vanguard FTSE All-World,IE00BK5BQT80,20,120.50,-2410.00,-1.00,,EUR,a2,',
    '2025-01-06T10:00Z,2025-01-06,TRADING,BUY,FUND,Vanguard FTSE All-World,IE00BK5BQT80,20,120.50,-2410.00,-1.00,,EUR,a2,',
    '2025-02-01T10:00Z,2025-02-01,CASH,INTEREST_PAYMENT,,,,,,4.12,,-1.15,EUR,a3,',
    '2025-03-10T10:00Z,2025-03-10,TRADING,BUY,CRYPTO,Bitcoin,XF000BTC0017,0.01,80000,-800,-1,,EUR,a4,',
    '2025-03-11T10:00Z,2025-03-11,TRADING,BUY,STOCK,Apple,US0378331005,1,200,-200,-1,,USD,a5,',
    '2025-05-02T10:00Z,2025-05-02,TRADING,SELL,FUND,Vanguard FTSE All-World,IE00BK5BQT80,-5,130.00,650.00,-1.00,,EUR,a6,',
  ));
  assert.ok(P.ok);
  assert.deepEqual(P.cnt, { B: 1, S: 1, DEP: 1, LEV: 0, JUR: 1, DIV: 0, OUT: 0, dup: 1 });
  assert.deepEqual(P.tx[0], { d: '2025-01-06', t: 'B', isin: 'IE00BK5BQT80', un: 20, amt: 2411, fee: 1, tax: 0 });
  // The sale: 5 × 130 = 650 € gross, the 1 € fee apart (the account gets 649 €).
  assert.deepEqual(P.tx[1], { d: '2025-05-02', t: 'S', isin: 'IE00BK5BQT80', un: 5, amt: 650, fee: 1 });
  assert.deepEqual(P.ign, { 'cripto (fora do âmbito)': 1, 'moeda USD': 1 });
  assert.equal(JSON.stringify(P).includes('PT50'), false, 'the IBAN is dropped');
  const C = calc(merge(null, P, 'a.csv', '2025-06-01'), inst);
  // Every row moves the account by amount + fee + tax: the interest is 4,12 - 1,15 and the sale 650 - 1.
  assert.equal(C.CASH, 3240.97); // 5000 - 2411 + 2,97 + 649
  assert.equal(C.posBy.IE00BK5BQT80.un, 15);
});

test('a partial file replaces only the period it covers', () => {
  const first = merge(null, csvParse(file(
    '2025-01-03T10:00Z,2025-01-03,CASH,CUSTOMER_INBOUND,,,,,,1000,,,EUR,b1,',
    '2025-02-03T10:00Z,2025-02-03,CASH,CUSTOMER_INBOUND,,,,,,1000,,,EUR,b2,',
  )), 'a.csv', '2025-03-01');
  const M = merge(first, csvParse(file(
    '2025-02-03T10:00Z,2025-02-03,CASH,CUSTOMER_INBOUND,,,,,,1000,,,EUR,b2,',
    '2025-03-03T10:00Z,2025-03-03,CASH,CUSTOMER_INBOUND,,,,,,500,,,EUR,b3,',
  )), 'b.csv', '2025-04-01');
  assert.equal(M.csv.full, false);
  assert.equal(M.ref, '2025-03-03');
  assert.deepEqual(M.mov.map((m) => m.v), [1000, 1000, 500]);
});

test('the preview blocks a file with errors or sells without lots', () => {
  const bad = preview(file(
    'x,not a date,CASH,CUSTOMER_INBOUND,,,,,,100,,,EUR,c1,',
    '2025-01-06T10:00Z,2025-01-06,CASH,CUSTOMER_INBOUND,,,,,,100,,,EUR,c2,',
  ), 'a.csv', null, inst, '2025-02-01');
  assert.equal(bad.block, true);
  const short = preview(file('2025-01-06T10:00Z,2025-01-06,TRADING,SELL,FUND,VWCE,IE00BK5BQT80,-5,130,650,-1,,EUR,c3,'), 'b.csv', null, inst, '2025-02-01');
  assert.equal(short.block, true);
  assert.match(short.log[0].t, /vendas sem lotes/);
  const notCsv = preview('hello\nworld', 'c.txt', null, inst);
  assert.equal(notCsv.ok, false);
});

// The layout of the official Transaction export (23 columns), with fictional rows.
const COLS = ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'tax', 'currency',
  'original_amount', 'original_currency', 'fx_rate', 'description', 'transaction_id', 'counterparty_name', 'counterparty_iban', 'payment_reference', 'mcc_code'];
const ROWS = [
  { date: '2026-01-05', category: 'CASH', type: 'CUSTOMER_INBOUND', amount: '5000.000000', transaction_id: 'o1' },
  { date: '2026-01-06', category: 'CASH', type: 'CUSTOMER_INPAYMENT', amount: '50.50', fee: '-0.50', transaction_id: 'o2' },
  { date: '2026-01-07', category: 'TRADING', type: 'BUY', asset_class: 'FUND', name: 'FTSE All-World USD (Acc)', symbol: 'IE00BK5BQT80', shares: '20.0000000000', price: '140.000000', amount: '-2800.00', fee: '-1.00', tax: '-0.04', transaction_id: 'o3' },
  { date: '2026-03-02', category: 'TRADING', type: 'SELL', asset_class: 'FUND', name: 'FTSE All-World USD (Acc)', symbol: 'IE00BK5BQT80', shares: '-5.0000000000', price: '150.000000', amount: '750.00', fee: '-1.00', tax: '-0.04', transaction_id: 'o4' },
  { date: '2026-04-01', category: 'CASH', type: 'INTEREST_PAYMENT', amount: '10.000000', tax: '-2.80', transaction_id: 'o5' },
  { date: '2026-04-15', category: 'CASH', type: 'DIVIDEND', name: 'Fictional Dist ETF', symbol: 'IE00TEST0001', amount: '12.00', tax: '-3.36', transaction_id: 'o6' },
  { date: '2026-05-01', category: 'CASH', type: 'CARD_TRANSACTION', name: 'Café', amount: '-4.50', transaction_id: 'o7' },
  { date: '2026-05-02', category: 'CASH', type: 'TRANSFER_DIRECT_DEBIT_INBOUND', amount: '-30.00', transaction_id: 'o8' },
  { date: '2026-06-01', category: 'CASH', type: 'TRANSFER_INSTANT_OUTBOUND', amount: '-1000.000000', transaction_id: 'o9' },
  { date: '2026-07-21', category: 'DELIVERY', type: 'MIGRATION', asset_class: 'FUND', name: 'FTSE All-World USD (Acc)', symbol: 'IE00BK5BQT80', shares: '-15.0000000000', price: '141.000000', transaction_id: 'o10' },
  { date: '2026-07-21', category: 'DELIVERY', type: 'MIGRATION', asset_class: 'FUND', name: 'FTSE All-World USD (Acc)', symbol: 'IE00BK5BQT80', shares: '15.0000000000', price: '141.000000', transaction_id: 'o11' },
];
// 5000 + (50,50 - 0,50) - (2800 + 1 + 0,04) + (750 - 1 - 0,04) + (10 - 2,80) + (12 - 3,36) - 4,50 - 30 - 1000
const CASH = 1979.26;
const official = (rows = ROWS, { cols = COLS, sep = ',', dec = '.', day = (d) => d, rename = {} } = {}) => {
  const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const num = (v) => (dec === ',' && /^-?\d+\.\d+$/.test(v) ? v.replace('.', ',') : v);
  return [cols.map((c) => q(rename[c] || c)).join(sep)].concat(rows.map((r) => cols.map((c) => q(c === 'date' ? day(r.date) : c === 'datetime' ? day(r.date) + (day(r.date) === r.date ? 'T10:00:00Z' : '') : num(r[c] ?? ''))).join(sep))).join('\n') + '\n';
};
const cashOf = (text) => calc(merge(null, csvParse(text), 't.csv', '2026-12-15'), inst);

test('every row moves the account by amount + fee + tax, as in the official export', () => {
  const P = csvParse(official());
  assert.ok(P.ok);
  assert.deepEqual(P.novos, []);
  assert.deepEqual(P.tx.map((t) => [t.t, t.amt, t.fee]), [['B', 2801.04, 1], ['S', 750, 1.04]]);
  assert.deepEqual(P.mov.map((m) => [m.t, m.v]), [['DEP', 5000], ['DEP', 50], ['JUR', 7.2], ['DIV', 8.64], ['OUT', -4.5], ['OUT', -30], ['LEV', -1000]]);
  assert.equal(P.warn.length, 1);
  assert.match(P.warn[0], /TRANSFER_DIRECT_DEBIT_INBOUND de -30,00 €: um valor negativo sai da conta/);
  assert.deepEqual(P.mig.map((m) => m.d), ['2026-07-21', '2026-07-21']);
  const C = cashOf(official());
  assert.equal(C.CASH, CASH);
  assert.equal(C.dep, 5050);
  assert.equal(C.depLiq, 4015.5); // 5050 - 1000 - 34,50 of card and direct debit
  const s = C.realized[0];
  assert.equal(Math.round((s.rea - s.fee - s.aq) * 100) / 100, 48.7); // 750 - 1,04 - 5 × 140,052
});

test('the same numbers when the columns move, the separators change or a column is added', () => {
  for (const opts of [{ cols: [...COLS].reverse() }, { sep: ';', dec: ',' }, { day: (d) => d.split('-').reverse().join('/') }, { cols: COLS.slice(0, 5).concat(['subtype'], COLS.slice(5)) }]) {
    assert.equal(cashOf(official(ROWS, opts)).CASH, CASH, JSON.stringify(Object.keys(opts)));
  }
  assert.deepEqual(csvParse(official(ROWS, { cols: COLS.concat(['subtype']) })).extraCols, ['subtype']);
});

test('a missing column that the calculations use refuses the file; a missing transaction_id is said', () => {
  for (const c of ['fee', 'tax', 'shares', 'price', 'symbol', 'category']) {
    const P = csvParse(official(ROWS, { rename: { [c]: c + '_x' } }));
    assert.equal(P.ok, false, c);
    assert.match(P.msgs[0].t, new RegExp('faltam as colunas ' + c));
  }
  const P = csvParse(official(ROWS, { rename: { transaction_id: 'id' } }));
  assert.ok(P.ok);
  assert.match(P.warn[0], /transaction_id: linhas repetidas não são detetadas/);
});

test('a type this page does not know is listed with its count and total, to confirm before applying', () => {
  const rows = ROWS.concat([{ date: '2026-08-01', category: 'CASH', type: 'INCOMING_PAYMENT', amount: '200.00', transaction_id: 'n1' }, { date: '2026-08-02', category: 'CASH', type: 'INCOMING_PAYMENT', amount: '100.00', transaction_id: 'n2' }]);
  const P = csvParse(official(rows));
  assert.deepEqual(P.novos, [{ tipo: 'INCOMING_PAYMENT', n: 2, total: 300 }]);
  const v = preview(official(rows), 'n.csv', null, inst, '2026-12-15');
  assert.deepEqual(v.tipos, P.novos);
  assert.ok(v.log.some((l) => /Tipos de linha que esta página ainda não conhece: INCOMING_PAYMENT \(2 linhas, 300,00 €\)/.test(l.t)));
});

test('an amount that is not units × price is said: the costs must come apart', () => {
  const net = ROWS.map((r) => (r.type === 'SELL' ? { ...r, amount: '749.00' } : r.type === 'BUY' ? { ...r, amount: '-2801.00' } : r));
  const w = csvParse(official(net)).warn.join(' ');
  assert.match(w, /venda de 749,00 € difere de unidades × preço \(750,00 €\) em 1,00 €/);
  assert.match(w, /compra de 2\.801,00 € difere de unidades × preço \(2\.800,00 €\) em 1,00 €/);
});

test('a negative dividend (a reversal) keeps its sign', () => {
  const rows = ROWS.concat([{ date: '2026-04-20', category: 'CASH', type: 'DIVIDEND', name: 'Fictional Dist ETF', symbol: 'IE00TEST0001', amount: '-12.00', tax: '3.36', transaction_id: 'r1' }]);
  assert.deepEqual(csvParse(official(rows)).mov.filter((m) => m.t === 'DIV').map((m) => m.v), [8.64, -8.64]);
});

test('a file read now carries the mark of this reading; data kept from an earlier one keeps its own', () => {
  assert.equal(merge(null, csvParse(official()), 'a.csv', '2026-12-15').imp, 2);
  const old = { tx: [], mov: [{ d: '2026-01-05', t: 'DEP', v: 5000 }], precos: {}, nomes: {}, ref: '2026-01-05' };
  const later = official([{ date: '2026-02-01', category: 'CASH', type: 'CUSTOMER_INBOUND', amount: '10.00', transaction_id: 'p1' }]);
  assert.equal(merge(old, csvParse(later), 'b.csv', '2026-12-15').imp, 1);
});

test('data kept from the earlier reading that it would change is flagged, to load the full file again', () => {
  const M0 = merge(null, csvParse(official()), 'a.csv', '2026-12-15');
  assert.equal(oldReading(M0), false);
  assert.equal(oldReading({ ...M0, imp: undefined }), true); // it has a sale
  const plain = { ...M0, imp: undefined, tx: M0.tx.filter((t) => t.t === 'B'), mov: M0.mov.filter((m) => m.t === 'DEP' && !m.orig) };
  assert.equal(oldReading(plain), false); // deposits and buys read the same then and now
});

test('corrections to an instrument are checked', () => {
  assert.deepEqual(check({ instrumentos: { IE00BK5BQT80: { classe: 'Defensivo', eua: 50, ter: 0.2 } } }), []);
  assert.equal(check({ instrumentos: { IE00BK5BQT80: { eua: 140, tk: 'VWCE' } } })[0], 'Instrumentos: o peso dos EUA em VWCE tem de ficar entre 0 e 100%.');
  assert.equal(check({ instrumentos: { IE00BK5BQT80: { classe: 'Ouro' } } }).length, 1);
});
