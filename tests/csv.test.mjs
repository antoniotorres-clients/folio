// The CSV import (site/js/csv.js), on fictional files only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvNum, csvRows, csvParse, merge, preview, typedNum, oldReading, oldReadingMsg, OLD_READING_2, READING, decodeCsv, isoDate } from '../site/js/csv.js';
import { calc, planExec } from '../site/js/engine.js';
import { mensalDe } from '../site/js/sugestao.js';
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
  assert.deepEqual(P.tx[1], { d: '2025-05-02', t: 'S', isin: 'IE00BK5BQT80', un: 5, amt: 650, fee: 1, tax: 0 });
  assert.deepEqual(P.ign, { 'cripto (fora das posições; o dinheiro conta no saldo)': 1, 'moeda USD': 1 });
  assert.equal(JSON.stringify(P).includes('PT50'), false, 'the IBAN is dropped');
  const C = calc(merge(null, P, 'a.csv', '2025-06-01'), inst);
  // Every row moves the account by amount + fee + tax: the interest is 4,12 - 1,15, the sale 650 - 1, and the crypto
  // buy, out of the positions, still takes its 801 € from the account.
  assert.equal(C.CASH, 2439.97); // 5000 - 2411 + 2,97 - 801 + 649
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
  assert.equal(merge(null, csvParse(official()), 'a.csv', '2026-12-15').imp, READING);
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

// Any account and any file saved again by another program: fallbacks, and a word for whatever is not read as is.
const D0 = { date: '2026-01-05', category: 'CASH', type: 'CUSTOMER_INBOUND', amount: '5000.00' };
const B0 = { date: '2026-01-07', category: 'TRADING', type: 'BUY', asset_class: 'FUND', name: 'FTSE All-World USD (Acc)', symbol: 'IE00BK5BQT80', shares: '10', price: '100', amount: '-1000.00', fee: '-1.00' };
const VW = (o) => ({ category: 'TRADING', asset_class: 'FUND', name: 'FTSE All-World USD (Acc)', symbol: 'IE00BK5BQT80', ...o });

test('the bytes of a file saved again become the same text: UTF-8, UTF-16 with or without its mark, Windows-1252', () => {
  const text = official([D0, B0]);
  assert.deepEqual(decodeCsv(Buffer.from('\ufeff' + text)), { text, enc: 'utf-8' });
  assert.deepEqual(decodeCsv(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')])), { text, enc: 'utf-16' });
  assert.deepEqual(decodeCsv(Buffer.from(text, 'utf16le')), { text, enc: 'utf-16' });
  assert.deepEqual(decodeCsv(Buffer.from('name\nCafé', 'latin1')), { text: 'name\nCafé', enc: 'windows-1252' });
  assert.equal(csvNum('(4,50)', ';'), -4.5);
  assert.equal(csvNum('−4.50', ','), -4.5);
  assert.equal(isoDate('2026/1/5'), '2026-01-05');
  assert.equal(isoDate('05.01.26'), '2026-01-05');
  assert.equal(isoDate('01/27/2026'), null);
  assert.equal(isoDate('01/27/2026', 'md'), '2026-01-27');
});

test('the same numbers with a sep= line, tabs, a title above the header, or dates written another way', () => {
  const ok = (text) => { const P = csvParse(text); assert.ok(P.ok, text.slice(0, 40)); assert.deepEqual(P.bad, []); return calc(merge(null, P, 't.csv', '2026-12-15'), inst).CASH; };
  assert.equal(ok(official([D0, B0])), 3999);
  assert.equal(ok('sep=;\n' + official([D0, B0], { sep: ';', dec: ',' })), 3999);
  assert.equal(ok(official([D0, B0], { sep: '\t' })), 3999);
  assert.equal(ok('Transações da conta\n\n' + official([D0, B0])), 3999);
  assert.equal(ok(official([D0, B0], { day: (d) => d.replace(/-/g, '/') })), 3999);
  assert.match(csvParse('Transações da conta\n' + official([D0, B0])).warn[0], /1 linha\(s\) antes do cabeçalho/);
  // Month first: read so once a day above 12 shows it, and said.
  const us = csvParse(official([D0, { ...B0, date: '2026-01-27' }], { day: (d) => { const [y, m, x] = d.split('-'); return m + '/' + x + '/' + y; } }));
  assert.equal(us.ordem, 'md');
  assert.equal(us.tx[0].d, '2026-01-27');
  assert.match(us.warn.join(' '), /mês\/dia\/ano/);
  // A separator at the end of every data line adds empty fields only.
  assert.equal(ok(official([D0, B0]).split('\n').map((l, i) => (l && i ? l + ',' : l)).join('\n')), 3999);
});

test('what is not the export, or cannot be read whole, is refused with the reason and the way to export it', () => {
  const no = (text) => { const P = csvParse(text); assert.equal(P.ok, false); return P.msgs[0].t; };
  assert.match(no(''), /está vazio/);
  assert.match(no('PK\u0003\u0004binary'), /Excel \(\.xlsx\)/);
  assert.match(no('%PDF-1.7'), /É um PDF/);
  assert.match(no('d\u0000a\u0000t\u0000e\u0000'), /caracteres nulos/);
  assert.match(no(COLS.join(',') + '\n'), /só tem o cabeçalho/);
  assert.match(no('Date;Type;Value;Note;ISIN;Shares;Fees;Taxes\n2026-01-05;Deposit;5000,00;;;;;\n'), /pytr/);
  assert.match(no('Datum;Typ;Betrag\n05.01.2026;Einzahlung;5000,00\n'), /não estão em inglês/);
  assert.match(no('hello\nworld'), /primeira linha tem hello.*Extratos de transações/);
  assert.match(no(official([{ ...D0, currency: 'CHF' }, { ...B0, currency: 'CHF' }])), /conta em CHF: o Folio só lê contas em euros/);
  assert.match(no(official([D0]) + '2026-01-07,"BUY\n'), /aspas que abrem na linha 3 e nunca fecham/);
});

test('a field with the separator and no quotes blocks the file instead of shifting its columns', () => {
  const row = official([B0]).split('\n')[1].replace('"FTSE All-World USD (Acc)"', 'FTSE, All-World');
  const P = csvParse(official([D0]) + row + '\n');
  assert.match(P.bad[0], /^Linha 3: tem 24 campos e o cabeçalho 23\. Um campo com vírgula e sem aspas/);
  assert.equal(preview(official([D0]) + row + '\n', 'a.csv', null, inst, '2026-12-15').block, true);
});

test('a file with several accounts is read whole and said, or one account is chosen and kept for the next file', () => {
  const kid = (r) => ({ ...r, account_type: 'CHILD' }), main = (r) => ({ ...r, account_type: 'DEFAULT' });
  const rows = [main(D0), main(B0), kid({ ...D0, amount: '300.00' }), kid({ ...B0, shares: '1', amount: '-100.00' })];
  const all = csvParse(official(rows));
  assert.deepEqual(all.contas, [{ id: 'CHILD', n: 2 }, { id: 'DEFAULT', n: 2 }]);
  assert.equal(all.conta, '');
  assert.match(all.warn[0], /linhas de 2 contas \(CHILD: 2 linhas; DEFAULT: 2 linhas\)\. Estão juntas numa só carteira/);
  const one = csvParse(official(rows), { conta: 'DEFAULT' });
  assert.equal(one.conta, 'DEFAULT');
  assert.deepEqual(one.ign, { 'outra conta (CHILD)': 2 });
  const v = preview(official(rows), 'a.csv', null, inst, '2026-12-15', { conta: 'DEFAULT' });
  assert.equal(v.M.csv.conta, 'DEFAULT');
  assert.equal(calc(v.M, inst).CASH, 3999);
  assert.ok(v.stats.some(([k, x]) => k === 'Conta' && x === 'DEFAULT (de 2 no ficheiro)'));
  const next = preview(official(rows.concat([main({ ...D0, date: '2026-02-05', amount: '10.00' })])), 'b.csv', v.M, inst, '2026-12-15');
  assert.equal(next.conta, 'DEFAULT');
  assert.equal(calc(next.M, inst).CASH, 4009);
  // One account only: nothing to choose, nothing said.
  assert.deepEqual(csvParse(official([main(D0), main(B0)])).warn, []);
});

test('bonds quoted in % of the nominal, their coupons, and crypto that moves the account', () => {
  const bond = { date: '2026-02-02', category: 'TRADING', type: 'BUY', asset_class: 'BOND', name: 'Fictional Bond 2034', symbol: 'DE000TEST0B1', shares: '1000', price: '99.50', amount: '-1003.10', fee: '-1.00' };
  const coupon = { date: '2026-03-02', category: 'CASH', type: 'INTEREST_PAYMENT', name: 'Fictional Bond 2034', symbol: 'DE000TEST0B1', amount: '25.00', tax: '-7.00' };
  const crypto = { date: '2026-03-03', category: 'TRADING', type: 'BUY', asset_class: 'CRYPTO', name: 'Fictional Coin', symbol: 'XF000TEST0C3', shares: '0.01', price: '8000', amount: '-80.00', fee: '-1.00' };
  const P = csvParse(official([D0, bond, coupon, crypto]));
  assert.deepEqual(P.bad, []); // 1.000 × 99,50% = 995 €, plus 8,10 € of interest accrued: not a decimal error
  // In units of 100 € of nominal, so that the price is the quote the app shows and the refresh brings.
  assert.equal(P.tx[0].un, 10);
  assert.equal(P.lastPx.DE000TEST0B1.p, 99.5);
  assert.match(P.warn.join(' '), /DE000TEST0B1: obrigações\. Cotadas em percentagem do valor nominal, contam em unidades de 100 € de nominal/);
  assert.match(P.warn.join(' '), /juros de um título \(DE000TEST0B1, 18,00 €\) contam como rendimento do título/);
  assert.match(P.warn.join(' '), /1 linha\(s\) de cripto ficam fora das posições, mas o dinheiro que moveram \(-81,00 €\) conta no saldo/);
  const C = calc(merge(null, P, 't.csv', '2026-12-15'), inst);
  assert.equal(C.posBy.DE000TEST0B1.valor, 995);
  assert.equal(C.jur, 0);
  assert.equal(C.div, 18);
  assert.equal(C.CASH, 3932.9); // 5000 - 1004,10 + 18 - 81
  assert.equal(C.pos.length, 1);
});

test('units that end are a sale at 0 €, a cancellation is read by its signs, and other asset classes are said', () => {
  const ko = { date: '2026-02-02', category: 'TRADING', type: 'BUY', asset_class: 'DERIVATIVE', name: 'Fictional Knock-out', symbol: 'DE000TEST0K2', shares: '100', price: '1', amount: '-100.00', fee: '-1.00' };
  const gone = { date: '2026-03-02', category: 'CORPORATE_ACTION', type: 'KNOCK_OUT', asset_class: 'DERIVATIVE', name: 'Fictional Knock-out', symbol: 'DE000TEST0K2', shares: '-100' };
  const undo = { ...B0, date: '2026-01-08', type: 'BUY_CANCELLATION', shares: '-10', amount: '1000.00', fee: '' };
  const P = csvParse(official([D0, B0, undo, ko, gone]));
  assert.deepEqual(P.bad, []);
  assert.deepEqual(P.tx.filter((t) => t.t === 'S').map((t) => [t.isin, t.un, t.amt]), [['IE00BK5BQT80', 10, 1000], ['DE000TEST0K2', 100, 0]]);
  assert.match(P.warn.join(' '), /tipo BUY_CANCELLATION tratado como venda \(anula uma operação/);
  assert.match(P.warn.join(' '), /tipo KNOCK_OUT tratado como venda a 0 €/);
  assert.match(P.warn.join(' '), /Classe de ativo DERIVATIVE \(DE000TEST0K2\)/);
  const C = calc(merge(null, P, 't.csv', '2026-12-15'), inst);
  assert.deepEqual(C.pos, []);
  assert.equal(C.realized.find((s) => s.isin === 'DE000TEST0K2').aq, 101);
});

test('units that come without a trade become lots; splits and same-day moves stay out and are said', () => {
  const cashUn = (rows) => { const C = calc(merge(null, csvParse(official(rows)), 't.csv', '2026-12-15'), inst); return [C.CASH, C.posBy.IE00BK5BQT80 ? C.posBy.IE00BK5BQT80.un : 0]; };
  const sb = VW({ date: '2026-02-02', type: 'BENEFITS_SAVEBACK', shares: '0.15', price: '100', amount: '-15.00' });
  // Paid by Trade Republic: without the reward's credit in cash the units cost the account nothing; with it, the buy pays.
  assert.deepEqual(cashUn([D0, B0, sb]), [3999, 10.15]);
  assert.deepEqual(cashUn([D0, B0, { date: '2026-02-02', category: 'CASH', type: 'BENEFITS_SAVEBACK', amount: '15.00' }, sb]), [3999, 10.15]);
  // From another bank, without value nor price: a lot at 0 €, and said.
  const tin = { date: '2026-03-02', category: 'DELIVERY', type: 'TRANSFER_IN_SECURITIES', asset_class: 'FUND', name: 'Fictional World ETF', symbol: 'IE00TEST0003', shares: '5' };
  const P = csvParse(official([D0, B0, tin]));
  assert.deepEqual(P.tx[1], { d: '2026-03-02', t: 'B', isin: 'IE00TEST0003', un: 5, amt: 0, fee: 0, tax: 0, ent: 'TRANSFER_IN_SECURITIES' });
  assert.match(P.warn.join(' '), /Entradas de títulos sem compra \(TRANSFER_IN_SECURITIES de 5 un\. de IE00TEST0003 a 02\/03\/2026, 0,00 €\).*1 sem valor nem preço ficam a custo 0 €/);
  assert.deepEqual(P.novos.map((x) => x.tipo), ['TRANSFER_IN_SECURITIES']);
  // A dividend paid in units.
  assert.deepEqual(cashUn([D0, B0, VW({ date: '2026-06-01', category: 'CORPORATE_ACTION', type: 'STOCK_DIVIDEND', shares: '0.5', price: '110' })]), [3999, 10.5]);
  // Units out and in on the same day (a re-registration) or a split: the positions do not move.
  assert.deepEqual(cashUn([D0, B0, VW({ date: '2026-04-01', category: 'DELIVERY', type: 'DELIVERY_OUTBOUND', shares: '-10' }), VW({ date: '2026-04-01', category: 'DELIVERY', type: 'DELIVERY_INBOUND', shares: '10' })]), [3999, 10]);
  const split = [VW({ date: '2026-04-01', category: 'CORPORATE_ACTION', type: 'STOCK_SPLIT', shares: '-10' }), VW({ date: '2026-04-01', category: 'CORPORATE_ACTION', type: 'STOCK_SPLIT', shares: '40' })];
  const S = csvParse(official([D0, B0, ...split]));
  assert.equal(S.warn.filter((w) => /STOCK_SPLIT com \d+ unidades de IE00BK5BQT80 não entra nas posições/.test(w)).length, 2);
  assert.equal(S.titulos.length, 2);
});

test('a sale short of lots only after units moved without a trade is not blocked, but must be confirmed', () => {
  const split = [VW({ date: '2026-04-01', category: 'CORPORATE_ACTION', type: 'STOCK_SPLIT', shares: '-10' }), VW({ date: '2026-04-01', category: 'CORPORATE_ACTION', type: 'STOCK_SPLIT', shares: '40' })];
  const sell = VW({ date: '2026-05-04', type: 'SELL', shares: '-40', price: '30', amount: '1200.00', fee: '-1.00' });
  const v = preview(official([D0, B0, ...split, sell]), 'a.csv', null, inst, '2026-12-15');
  assert.equal(v.block, false);
  assert.equal(v.rever, true);
  assert.ok(v.log.some((l) => /VWCE a 04\/05\/2026, depois de STOCK_SPLIT a 01\/04\/2026.*não entram nas posições/.test(l.t)));
  const plain = preview(official([D0, B0, sell]), 'b.csv', null, inst, '2026-12-15');
  assert.equal(plain.block, true);
  assert.equal(plain.rever, false);
});

test('every row that moves money counts, whatever its category: a tax alone, the tax base of a fund, a capital repayment', () => {
  const rows = [D0, B0,
    { date: '2026-01-08', category: 'CASH', type: 'TAX_CORRECTION', tax: '-3.20' },
    VW({ date: '2026-01-09', category: 'CORPORATE_ACTION', type: 'PRE_DETERMINED_TAX_BASE', asset_class: '', amount: '40.00', tax: '-2.10' }),
    VW({ date: '2026-04-01', category: 'CORPORATE_ACTION', type: 'CAPITAL_REPAYMENT', asset_class: '', amount: '12.00' })];
  const P = csvParse(official(rows));
  assert.deepEqual(P.novos, [{ tipo: 'CAPITAL_REPAYMENT', n: 1, total: 12 }, { tipo: 'PRE_DETERMINED_TAX_BASE', n: 1, total: -2.1 }, { tipo: 'TAX_CORRECTION', n: 1, total: -3.2 }]);
  assert.equal(calc(merge(null, P, 't.csv', '2026-12-15'), inst).CASH, 4005.7); // 5000 - 1001 - 3,20 - 2,10 + 12
  assert.match(csvParse(official([D0, { ...B0, amount: '1000.00', fee: '1.00' }])).warn.join(' '), /não tem nenhum valor negativo/);
});

test('the preview says what to read before applying; the notes on new products alone do not stop the setup', () => {
  const clean = preview(official([D0, { ...B0, symbol: 'IE00TEST0002', name: 'Fictional Equity ETF' }]), 'a.csv', null, inst, '2026-12-15');
  assert.ok(clean.log.some((l) => l.produto));
  assert.equal(clean.aviso, false);
  assert.equal(clean.msgs[0].tone, 'ok');
  const early = preview(official([D0, B0]), 'a.csv', null, inst, '2026-01-06');
  assert.ok(early.log.some((l) => /movimentos depois de hoje \(até 07\/01\/2026\)/.test(l.t)));
  assert.equal(early.aviso, true);
  assert.equal(early.msgs[0].tone, 'warn');
  const cp = preview(official([D0, B0]), 'a.csv', null, inst, '2026-12-15', { enc: 'windows-1252' });
  assert.ok(cp.log.some((l) => /lido em WINDOWS-1252/.test(l.t)));
  assert.ok(cp.stats.some(([k]) => k === 'Codificação'));
});

test('a bond keeps one scale for all its rows: a redemption without amount, in a file from the newest row', () => {
  const bond = { date: '2026-02-02', category: 'TRADING', type: 'BUY', asset_class: 'BOND', name: 'Fictional Bond 2026', symbol: 'DE000TEST0B1', shares: '1000', price: '99.50', amount: '-995.00', fee: '-1.00' };
  const end = { date: '2026-11-02', category: 'CORPORATE_ACTION', type: 'FINAL_MATURITY', asset_class: 'BOND', name: 'Fictional Bond 2026', symbol: 'DE000TEST0B1', shares: '-1000', price: '100.00', amount: '1000.00' };
  for (const rows of [[D0, bond, end], [end, bond, D0]]) {
    const v = preview(official(rows), 'a.csv', null, inst, '2026-12-15');
    assert.equal(v.block, false);
    const C = calc(v.M, inst);
    assert.deepEqual(C.short, []);
    assert.deepEqual(C.pos, []);
    assert.equal(C.CASH, 5004); // 5000 - 996 + 1000
  }
  const noAmount = { ...end, price: '', amount: '' }; // a redemption written without the amount: a sale at 0 €, said
  const C = calc(merge(null, csvParse(official([D0, bond, noAmount])), 't.csv', '2026-12-15'), inst);
  assert.deepEqual(C.short, []);
  assert.equal(C.realized[0].un, 10);
});

test('units that came without a buy are no contribution to the plan nor to the monthly amount', () => {
  const months = ['2026-07-01', '2026-08-03', '2026-09-01', '2026-10-01'];
  const rows = [D0].concat(months.map((d) => VW({ date: d, type: 'BENEFITS_SAVEBACK', shares: '0.12', price: '125', amount: '-15.00' })));
  const M = merge(null, csvParse(official(rows)), 't.csv', '2026-12-15'), C = calc(M, inst);
  assert.equal(C.posBy.IE00BK5BQT80.un, 0.48);
  assert.equal(mensalDe(C.tx, '2026-12-15'), null);
  const pf = { acoes: { alvo: 100, min: 90, max: 100 }, defensivo: { alvo: 0, min: 0, max: 10 }, liquidez: { alvo: 0, min: 0, max: 10 } };
  const r = planExec(C, M, { inicio: '2026-07-01', mensal: 100, defIsin: 'LU0290358497', acoesIsin: 'IE00BK5BQT80', fase1: false }, inst, pf);
  assert.equal(r.eqTot, 0);
});

test('a file of another account than the portfolio is said and must be confirmed; the account of a one-account file is kept', () => {
  const main = (r) => ({ ...r, account_type: 'DEFAULT' }), kid = (r) => ({ ...r, account_type: 'CHILD' });
  const M = preview(official([main(D0), main(B0)]), 'a.csv', null, inst, '2026-12-15').M;
  assert.equal(M.csv.conta, 'DEFAULT');
  const v = preview(official([kid({ ...D0, date: '2026-03-01', amount: '300.00' })]), 'b.csv', M, inst, '2026-12-15');
  assert.ok(v.log.some((l) => /importada da conta DEFAULT e este ficheiro é da conta CHILD: aplicá-lo junta as duas contas/.test(l.t)));
  assert.equal(v.rever, true);
  assert.equal(preview(official([main({ ...D0, date: '2026-03-01', amount: '300.00' })]), 'c.csv', M, inst, '2026-12-15').rever, false);
});

test('exports pasted one after the other: the repeated header is left out, the repeated rows count once, line numbers hold', () => {
  const a = official([{ ...D0, transaction_id: 'h1' }, { ...B0, transaction_id: 'h2' }]);
  const b = official([{ ...B0, transaction_id: 'h2' }, { ...D0, date: '2026-02-05', amount: '10.00', transaction_id: 'h3' }, { ...D0, date: 'nope', transaction_id: 'h4' }]);
  const P = csvParse(a + b);
  assert.equal(P.cnt.dup, 1);
  assert.match(P.warn[0], /O cabeçalho repete-se 1 vez\(es\)/);
  assert.deepEqual(P.bad, ['Linha 7: data inválida (nope).']);
});

test('ids written in scientific notation are not used to drop rows', () => {
  const P = csvParse(official([{ ...D0, transaction_id: '1.23E+17' }, { ...D0, date: '2026-02-05', amount: '10.00', transaction_id: '1.23E+17' }]));
  assert.equal(P.cnt.dup, 0);
  assert.equal(P.mov.length, 2);
  assert.match(P.warn.join(' '), /notação científica/);
});

test('a reward bought in crypto moves the account only when its credit is in the file', () => {
  const sbc = { date: '2026-02-02', category: 'TRADING', type: 'BENEFITS_SAVEBACK', asset_class: 'CRYPTO', name: 'Fictional Coin', symbol: 'XF000TEST0C3', shares: '0.0002', price: '75000', amount: '-15.00' };
  const credit = { date: '2026-02-02', category: 'CASH', type: 'BENEFITS_SAVEBACK', amount: '15.00' };
  const cash = (rows) => calc(merge(null, csvParse(official(rows)), 't.csv', '2026-12-15'), inst).CASH;
  assert.equal(cash([D0, sbc]), 5000);
  assert.match(csvParse(official([D0, sbc])).warn.join(' '), /1 prémio\(s\) em cripto \(15,00 €\) não mexem no saldo/);
  assert.equal(cash([D0, credit, sbc]), 5000); // + 15 of credit - 15 of the coin
});

test('the tax base of a fund is never money: without the tax the row moves nothing, and that is said', () => {
  const base = (o) => VW({ date: '2026-01-09', category: 'CORPORATE_ACTION', type: 'PRE_DETERMINED_TAX_BASE', asset_class: '', amount: '40.00', ...o });
  for (const [o, cash] of [[{}, 3999], [{ tax: '0.00' }, 3999], [{ fee: '-0.10' }, 3998.9]]) {
    const P = csvParse(official([D0, B0, base(o)]));
    assert.equal(cashOf(official([D0, B0, base(o)])).CASH, cash);
    if (cash === 3999) assert.match(P.warn.join(' '), /Linha 4: PRE_DETERMINED_TAX_BASE de 40,00 € sem imposto: o valor é a base do imposto/);
  }
});

test('a reward in units is paid by the account only with its own credit: the same value, within 35 days, each credit once', () => {
  const sb = (d) => VW({ date: d, type: 'BENEFITS_SAVEBACK', shares: '0.15', price: '100', amount: '-15.00' });
  const referral = { date: '2026-01-20', category: 'CASH', type: 'REFERRAL_BONUS', amount: '20.00' };
  const credit = { date: '2026-02-02', category: 'CASH', type: 'BENEFITS_SAVEBACK', amount: '15.00' };
  assert.equal(cashOf(official([D0, B0, referral, sb('2026-02-02'), sb('2026-03-02')])).CASH, 4019); // the 20 € of the referral, and nothing else
  assert.equal(cashOf(official([D0, B0, credit, sb('2026-02-02'), sb('2026-03-02')])).CASH, 3999); // one credit pays one reward
  assert.equal(cashOf(official([D0, B0, credit, sb('2026-06-02')])).CASH, 4014); // too far from its credit: paid from outside
});

test('units that leave for money are a sale (a takeover); units that stay with money coming in are a payout', () => {
  for (const type of ['TAKEOVER', 'CASH_MERGER', 'TENDER_OFFER', 'SQUEEZE_OUT']) {
    const r = VW({ date: '2026-05-04', category: 'CORPORATE_ACTION', type, shares: '-10', price: '120', amount: '1200.00' });
    const P = csvParse(official([D0, B0, r])), C = calc(merge(null, P, 't.csv', '2026-12-15'), inst);
    assert.equal(C.CASH, 5199);
    assert.deepEqual(C.pos, []);
    assert.match(P.warn.join(' '), new RegExp('Linha 4: ' + type + ' com 10 unidades de IE00BK5BQT80 que saem e 1\\.200,00 € que entram: lida como venda'));
    assert.deepEqual(P.novos.map((x) => x.tipo), [type]);
  }
  // Units out with money, and units in the same day (a merger paid in part with money): out of the positions, and said.
  const out = VW({ date: '2026-05-04', category: 'CORPORATE_ACTION', type: 'MERGER', shares: '-10', amount: '200.00' });
  const inn = { ...out, symbol: 'IE00TEST0003', shares: '5', amount: '' };
  assert.match(csvParse(official([D0, B0, out, inn])).warn.join(' '), /MERGER com 10 unidades de IE00BK5BQT80 não entra nas posições.*O valor da linha \(200,00 €\) não conta no saldo/);
  for (const type of ['RETURN_OF_CAPITAL', 'CAPITAL_REPAYMENT']) {
    const r = VW({ date: '2026-05-04', category: 'CORPORATE_ACTION', type, shares: '10', price: '1.2', amount: '12.00' });
    const P = csvParse(official([D0, B0, r])), C = calc(merge(null, P, 't.csv', '2026-12-15'), inst);
    assert.deepEqual([C.CASH, C.posBy.IE00BK5BQT80.un, P.tx.length], [4011, 10, 1]);
    assert.match(P.warn.join(' '), /as unidades são as que já tens, e o valor conta como outro movimento/);
  }
});

test('a dividend in units counts its value as a dividend, with or without an amount', () => {
  for (const amount of ['', '55.00']) {
    const P = csvParse(official([D0, B0, VW({ date: '2026-06-01', category: 'CORPORATE_ACTION', type: 'STOCK_DIVIDEND', shares: '0.5', price: '110', amount })]));
    const C = calc(merge(null, P, 't.csv', '2026-12-15'), inst);
    assert.deepEqual([C.CASH, C.posBy.IE00BK5BQT80.un, C.div], [3999, 10.5, 55]);
  }
});

test('the decimal sign comes from the numbers of the file, also with tabs or a comma separator', () => {
  const rows = [D0, VW({ date: '2026-01-07', type: 'BUY', shares: '8.125', price: '120', amount: '-975.00', fee: '-1.00' })];
  for (const sep of ['\t', ';', ',']) {
    const P = csvParse(official(rows, { sep, dec: ',' }));
    assert.deepEqual([P.bad, P.tx[0].un, P.decimal], [[], 8.125, ',']);
  }
  assert.equal(csvParse(official(rows, { sep: ';' })).tx[0].un, 8.125); // dots in a semicolon file
  const v = preview(official(rows, { sep: '\t', dec: ',' }), 'a.csv', null, inst, '2026-12-15');
  assert.match(v.stats[0][1], /separador tabulação, vírgula decimal/);
});

test('a cancellation or a new type with units against the amount follows the amount, and says so', () => {
  const sell = VW({ date: '2026-03-02', type: 'SELL', shares: '-2', price: '110', amount: '220.00', fee: '-1.00' });
  const undo = { ...B0, date: '2026-01-08', type: 'BUY_CANCELLATION', shares: '10', amount: '1000.00', fee: '' };
  const P = csvParse(official([D0, B0, undo, sell])), C = calc(merge(null, P, 't.csv', '2026-12-15'), inst);
  assert.equal(C.CASH, 5218);
  assert.match(P.warn.join(' '), /Linha 4: tipo BUY_CANCELLATION tratado como venda: as unidades \(10\) têm o sinal contrário ao do valor \(1\.000,00 €\)/);
});

test('a security that ends at 0 € is no gap between units × price and the amount', () => {
  const ko = { date: '2026-02-02', category: 'TRADING', type: 'BUY', asset_class: 'DERIVATIVE', name: 'Fictional Knock-out', symbol: 'DE000TEST0K2', shares: '100', price: '1', amount: '-100.00', fee: '-1.00' };
  const gone = { ...ko, date: '2026-03-02', category: 'CORPORATE_ACTION', type: 'KNOCK_OUT', shares: '-100', price: '0.85', amount: '', fee: '' };
  assert.doesNotMatch(csvParse(official([D0, ko, gone])).warn.join(' '), /difere de unidades × preço/);
});

test('dates written 03/07/2026 take their order from the datetime beside them, or else are said', () => {
  const us = (d) => { const [y, m, x] = d.split('-'); return m + '/' + x + '/' + y; };
  const rows = [D0, VW({ date: '2026-03-07', type: 'BUY', shares: '10', price: '100', amount: '-1000.00' })];
  const ord = (o) => csvParse(official(rows, o));
  // datetime kept in ISO, date rewritten month first: the two name the same day.
  const both = official(rows, { day: us }).split('\n').map((l, k) => (k && l ? l.replace(/^"[^"]*"/, '"' + rows[k - 1].date + 'T10:00:00Z"') : l)).join('\n');
  const P = csvParse(both);
  assert.deepEqual([P.ordem, P.tx[0].d], ['md', '2026-03-07']);
  const alone = ord({ day: us });
  assert.equal(alone.ordem, 'dm');
  assert.match(alone.warn.join(' '), /Nenhuma data do ficheiro tem o dia acima de 12/);
});

test('a header like the export but without one of its columns names it; "type" is no foreign name', () => {
  const no = (text) => csvParse(text).msgs[0].t;
  assert.match(no(official([D0], { cols: COLS.filter((c) => c !== 'amount') })), /^Parece o extrato de transações da Trade Republic, mas falta a coluna amount/);
  assert.match(no(official([D0], { cols: COLS.filter((c) => c !== 'amount' && c !== 'type') })), /faltam as colunas type, amount/);
});

test('line numbers are those of the file: a sep= line, blank lines and quotes over two lines count', () => {
  const txt = official([D0, { ...B0, date: '2026-13-45' }], { sep: ';', dec: ',' });
  assert.equal(csvParse(txt).bad[0], 'Linha 3: data inválida (2026-13-45).');
  assert.equal(csvParse('sep=;\n' + txt).bad[0], 'Linha 4: data inválida (2026-13-45).');
  const blank = txt.split('\n'); blank.splice(1, 0, '');
  assert.equal(csvParse(blank.join('\n')).bad[0], 'Linha 4: data inválida (2026-13-45).');
  assert.match(csvParse('sep=,\n' + official([D0]) + '2026-01-07,"BUY\n').msgs[0].t, /aspas que abrem na linha 4/);
  assert.deepEqual(csvRows('a,b\n"x\ny",1\n2,3').nums, [1, 2, 4]);
});

test('a sale short of lots confirmed before does not block the next partial file', () => {
  const split = [VW({ date: '2026-04-01', category: 'CORPORATE_ACTION', type: 'STOCK_SPLIT', shares: '-10' }), VW({ date: '2026-04-01', category: 'CORPORATE_ACTION', type: 'STOCK_SPLIT', shares: '40' })];
  const sell = VW({ date: '2026-05-04', type: 'SELL', shares: '-40', price: '30', amount: '1200.00', fee: '-1.00' });
  const base = preview(official([D0, B0, ...split, sell]), 'a.csv', null, inst, '2026-12-15').M;
  const later = preview(official([{ ...D0, date: '2026-06-01', amount: '100.00' }]), 'b.csv', base, inst, '2026-12-15');
  assert.deepEqual([later.block, later.rever], [false, false]);
});

test('data of the reading of 2026-12-15 is flagged, also under a partial file, to load the full file again', () => {
  const M2 = { ...merge(null, csvParse(official([D0, B0])), 'a.csv', '2026-03-01'), imp: 2 };
  assert.equal(oldReading(M2), true);
  assert.equal(oldReadingMsg(M2), OLD_READING_2);
  const v = preview(official([{ ...D0, date: '2026-04-01', amount: '100.00' }]), 'b.csv', M2, inst, '2026-12-15');
  assert.equal(v.M.imp, 2);
  assert.ok(v.log.some((l) => l.t === OLD_READING_2));
  assert.equal(preview(official([D0, B0]), 'c.csv', M2, inst, '2026-12-15').M.imp, READING);
});

test('rows without an account, when one account is chosen, are read with it and said', () => {
  const kid = (r) => ({ ...r, account_type: 'CHILD' }), main = (r) => ({ ...r, account_type: 'DEFAULT' });
  const P = csvParse(official([main(D0), main(B0), kid({ ...D0, amount: '300.00' }), { ...D0, date: '2026-02-01', amount: '7.00' }]), { conta: 'DEFAULT' });
  assert.equal(P.mov.length, 2);
  assert.match(P.warn.join(' '), /1 linha\(s\) sem conta \(account_type vazio\) foram lidas com a conta DEFAULT/);
});
