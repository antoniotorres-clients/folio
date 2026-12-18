// The return and risk figures of the ETF base (worker/site.js, also used by tools/etf-base.mjs) and the reader of the
// Xetra list (tools/xlsx.mjs), on fictional series and a fictional workbook built here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { anosAntes, ate, retorno, volatilidade, quedaMax, referencia, metricas, porAno } from '../worker/site.js';
import { rows } from '../tools/xlsx.mjs';

// Weekdays from `de` to `para`, each with the close f(i) of the i-th day.
function dias(de, para, f) {
  const out = [];
  for (let t = Date.parse(de + 'T00:00:00Z'), i = 0; t <= Date.parse(para + 'T00:00:00Z'); t += 864e5) {
    const d = new Date(t), w = d.getUTCDay();
    if (w === 0 || w === 6) continue;
    out.push([d.toISOString().slice(0, 10), f(i++)]);
  }
  return out;
}

test('the same day years before, and the last close on or before a day', () => {
  assert.equal(anosAntes('2026-11-30', 5), '2021-11-30');
  assert.equal(anosAntes('2024-02-29', 1), '2023-02-28');
  assert.equal(anosAntes('2024-02-29', 4), '2020-02-29');
  const s = [['2026-01-02', 1], ['2026-01-05', 2], ['2026-01-06', 3]];
  assert.equal(ate(s, '2026-01-01'), -1);
  assert.equal(ate(s, '2026-01-04'), 0);
  assert.equal(ate(s, '2026-01-06'), 2);
  assert.equal(ate(s, '2027-01-01'), 2);
});

test('the return runs from the last close on or before the start, and needs the whole period', () => {
  const s = [['2025-11-28', 100], ['2026-06-01', 90], ['2026-11-30', 110]];
  assert.equal(retorno(s, '2025-11-30', '2026-11-30'), 10);
  assert.equal(retorno(s, '2025-11-30', '2026-06-15'), -10);
  // A series that starts two weeks late does not give the year; one that starts on the next Monday does.
  assert.equal(retorno([['2025-12-15', 100], ['2026-11-30', 120]], '2025-11-30', '2026-11-30'), null);
  assert.equal(retorno([['2025-12-01', 100], ['2026-11-30', 120]], '2025-11-29', '2026-11-30'), 20);
  assert.equal(retorno([], '2025-11-30', '2026-11-30'), null);
});

test('the volatility is the yearly standard deviation of the daily returns', () => {
  // Returns of +1% and -1% in turn: mean 0, sample variance 0.0001 * n / (n - 1).
  let c = 100;
  const s = dias('2025-12-01', '2026-11-30', (i) => (i === 0 ? c : (c *= i % 2 ? 1.01 : 0.99)));
  const n = s.length - 1, want = Math.round(Math.sqrt(1e-4 * n / (n - 1)) * Math.sqrt(252) * 1e4) / 100;
  assert.equal(volatilidade(s, '2025-12-01', '2026-11-30'), want);
  assert.ok(want > 15.8 && want < 16, String(want));
  // A steady rise has no volatility; too few days give none.
  assert.equal(volatilidade(dias('2025-12-01', '2026-11-30', (i) => 100 * 1.001 ** i), '2025-12-01', '2026-11-30'), 0);
  assert.equal(volatilidade(s.slice(0, 10), '2025-12-01', '2026-11-30'), null);
});

test('weekly closes are annualised with 52 weeks, and the last close of a month is the last Friday', () => {
  // Fridays from December 2025: returns of +2% and -2% in turn.
  let c = 100;
  const s = [];
  for (let t = Date.parse('2025-11-28T00:00:00Z'), i = 0; t <= Date.parse('2026-12-11T00:00:00Z'); t += 7 * 864e5, i++) s.push([new Date(t).toISOString().slice(0, 10), i === 0 ? c : (c *= i % 2 ? 1.02 : 0.98)]);
  assert.equal(porAno(s), 52);
  assert.equal(porAno(dias('2026-01-01', '2026-03-01', () => 1)), 252);
  assert.equal(porAno([['2026-01-30', 1], ['2026-02-27', 1], ['2026-03-31', 1]]), 12);
  assert.equal(porAno([['2026-01-30', 1]]), null);
  const ref = referencia(s, '2026-12-15');
  assert.equal(ref, '2026-11-27');
  const a = ate(s, '2025-11-27') + 1, b = ate(s, ref), n = b - a;
  const want = Math.round(Math.sqrt(4e-4 * n / (n - 1) * 52) * 1e4) / 100;
  assert.equal(volatilidade(s, '2025-11-27', ref), want);
  assert.ok(want > 14 && want < 15, String(want));
  assert.notEqual(metricas(s, ref).ret_1a, null, 'a year of weekly closes gives the 1-year figures');
});

test('the maximum drawdown is the deepest fall from a previous high', () => {
  const s = [['2026-01-02', 100], ['2026-02-02', 120], ['2026-03-02', 90], ['2026-04-01', 130], ['2026-05-04', 104]];
  assert.equal(quedaMax(s, '2026-01-01', '2026-05-31'), -25);
  assert.equal(quedaMax(s, '2026-03-02', '2026-05-31'), -20);
  assert.equal(quedaMax(s, null, '2026-02-28'), 0);
  assert.equal(quedaMax(s, '2025-01-01', '2026-05-31'), null);
});

test('the figures run to the last close of the month before, and leave out a period the series lacks', () => {
  // A series from 20 December 2021: it has 2022 and 3 years, not 5.
  const s = dias('2021-12-20', '2026-12-14', (i) => 100 + i);
  assert.equal(referencia(s, '2026-12-15'), '2026-11-30');
  assert.equal(referencia(s, '2021-12-31'), null);
  const ref = referencia(s, '2026-12-15'), m = metricas(s, ref);
  assert.deepEqual(Object.keys(m), ['ret_1a', 'ret_3a', 'ret_5a', 'ret_2022', 'vol_1a', 'vol_3a', 'vol_5a', 'mdd_3a', 'mdd_5a', 'mdd_max']);
  assert.equal(m.ret_5a, null, 'the series starts in December 2021');
  assert.equal(m.vol_5a, null);
  assert.equal(m.mdd_5a, null);
  assert.equal(m.mdd_max, 0, 'a series that only rises never falls');
  const at = (d) => s[ate(s, d)][1];
  assert.equal(m.ret_1a, Math.round((at('2026-11-30') / at('2025-11-30') - 1) * 1e4) / 100);
  assert.equal(m.ret_2022, Math.round((at('2022-12-31') / at('2021-12-31') - 1) * 1e4) / 100);
  // A series that starts after 2021 has no 2022 figure.
  assert.equal(metricas(dias('2022-01-10', '2026-11-30', (i) => 100 + i), '2026-11-30').ret_2022, null);
});

// A workbook as Deutsche Börse's: two lines of title, a header, then rows; shared strings, numbers and an inline string.
function zip(files) {
  const parts = [], dir = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), data = deflateRawSync(raw), n = Buffer.from(name);
    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(8, 8); loc.writeUInt32LE(data.length, 18); loc.writeUInt32LE(raw.length, 22); loc.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(raw.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(off, 42);
    parts.push(loc, n, data); dir.push(cen, n);
    off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(dir.length / 2, 8); end.writeUInt16LE(dir.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}

test('the xlsx reader gives the rows of the first sheet', () => {
  const ss = ['ETFs &amp; ETPs Instruments', 'As of 16/12/2026', 'ISIN', 'ONGOING CHARGES', 'USE OF PROFITS', 'XX0000000001', 'Accumulating'];
  const book = zip({
    'xl/sharedStrings.xml': `<?xml version="1.0"?><sst>${ss.map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`,
    'xl/worksheets/sheet1.xml': `<?xml version="1.0"?><worksheet><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c></row>
<row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" t="s"><v>3</v></c><c r="C3" t="s"><v>4</v></c></row>
<row r="4"><c r="A4" t="s"><v>5</v></c><c r="B4"><v>0.0007000000000000001</v></c><c r="D4" t="inlineStr"><is><t>Note</t></is></c></row>
<row r="5"><c r="A5" t="s"><v>5</v></c><c r="C5" t="s"><v>6</v></c><c r="D5"/></row>
</sheetData></worksheet>`,
  });
  assert.deepEqual(rows(book), [
    ['ETFs & ETPs Instruments'], ['As of 16/12/2026'], ['ISIN', 'ONGOING CHARGES', 'USE OF PROFITS'],
    ['XX0000000001', '0.0007000000000000001', '', 'Note'], ['XX0000000001', '', 'Accumulating', ''],
  ]);
  assert.throws(() => rows(Buffer.from('not a zip')), /zip/);
});
