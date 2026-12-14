// The CSV import (site/js/csv.js), on invented files only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvNum, csvRows, csvParse, merge, preview, typedNum } from '../site/js/csv.js';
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
  assert.deepEqual(P.tx[1], { d: '2025-05-02', t: 'S', isin: 'IE00BK5BQT80', un: 5, amt: 651, fee: 1 });
  assert.deepEqual(P.ign, { 'cripto (fora do âmbito)': 1, 'moeda USD': 1 });
  assert.equal(JSON.stringify(P).includes('PT50'), false, 'the IBAN is dropped');
  const C = calc(merge(null, P, 'a.csv', '2025-06-01'), inst);
  assert.equal(C.CASH, 5000 - 2411 + 4.12 + 650);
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

test('corrections to an instrument are checked', () => {
  assert.deepEqual(check({ instrumentos: { IE00BK5BQT80: { classe: 'Defensivo', eua: 50, ter: 0.2 } } }), []);
  assert.equal(check({ instrumentos: { IE00BK5BQT80: { eua: 140, tk: 'VWCE' } } })[0], 'Instrumentos: o peso dos EUA em VWCE tem de ficar entre 0 e 100%.');
  assert.equal(check({ instrumentos: { IE00BK5BQT80: { classe: 'Ouro' } } }).length, 1);
});
