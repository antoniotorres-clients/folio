// The dates of Calendário as an .ics file (site/js/ics.js): which dates go in, what never does, and the format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc, addY } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { calVM, renderCal } from '../site/js/calendario.js';
import { eventos, paraIcs } from '../site/js/ics.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-21T12:00:00Z'));
const inst = makeInst({}), C = calc(M, inst), HOJE = '2026-12-21', vm = calVM(C, M, S, inst);
const E = (S2 = S, hoje = HOJE, C2 = C) => eventos(C2, S2, vm.irs, hoje);
const file = (ev) => paraIcs(ev, new Date('2026-12-21T12:34:56.789Z'));
const flat = (txt) => txt.replace(/\r\n /g, '').split('\r\n');
const lots = (...L) => ({ posBy: { A: { tk: 'AAA' }, B: { tk: 'BBB' } }, openLots: L.map(([isin, d]) => ({ isin, d })) });

test('the demo: the dates of the next two years, in order, none past and none estimated', () => {
  const ev = E();
  assert.equal(ev.length, 26);
  assert.ok(ev.every((e, i) => e.d >= HOJE && e.d <= '2028-12-21' && (!i || ev[i - 1].d <= e.d)));
  const has = (d, t) => assert.ok(ev.some((e) => e.d === d && e.t === t), d + ' ' + t);
  has('2027-02-22', 'Lote IWDA de 21/02/2025: 10% da mais-valia fica isenta');
  has('2027-01-15', 'Revisão trimestral da carteira');
  has('2027-02-10', S.lembretes[0].t);
  has('2027-04-01', 'IRS de 2026: começa o prazo');
  has('2028-06-30', 'IRS de 2027: último dia');
  assert.equal(ev.find((e) => e.uid === 'irs-fim-2026').x, 'A declarar: juros até 31/08/2026 no Anexo J, quadro 8A; conta no quadro 11.');
  assert.equal(ev.find((e) => e.uid === 'irs-fim-2027').x, 'Os anexos deste ano estão no Calendário do Folio.');
  assert.ok(!ev.some((e) => /365|cenário|estimativa/i.test(e.t + e.x)));
});

test('today counts and yesterday does not; the file reaches the second year to the day', () => {
  assert.ok(E(S, '2027-06-30').some((e) => e.uid === 'irs-fim-2026'));
  assert.ok(!E(S, '2027-07-01').some((e) => e.uid === 'irs-fim-2026'));
  const c = lots(['A', '2023-12-21'], ['A', '2023-12-22'], ['B', '2020-12-21']);
  assert.deepEqual(E({}, HOJE, c).filter((e) => /^lote/.test(e.uid)).map((e) => [e.d, e.t]), [['2028-12-21', 'Lote AAA de 21/12/2023: 20% da mais-valia fica isenta'], ['2028-12-21', 'Lote BBB de 21/12/2020: 30% da mais-valia fica isenta']]);
  assert.ok(E({}, addY(HOJE, 0, 1), c).some((e) => /22\/12\/2023/.test(e.t)));
});

test('lots of one day share an event; two buys of one ETF on one day are named once', () => {
  const ev = E({}, HOJE, lots(['A', '2025-03-01'], ['A', '2025-03-01'], ['B', '2025-03-01'])).filter((e) => /^lote/.test(e.uid));
  assert.deepEqual(ev.map((e) => [e.d, e.t]), [['2027-03-02', 'Lotes AAA de 01/03/2025, BBB de 01/03/2025: 10% da mais-valia fica isenta']]);
});

test('reviews on the 31st stay on the last day of a short month; monthly ones fill the two years', () => {
  const ev = E({ revisao: { freq: 1, desde: '2026-10-31' } }, HOJE, lots()).filter((e) => /^revisao/.test(e.uid)).map((e) => e.d);
  assert.deepEqual(ev.slice(0, 3), ['2026-12-31', '2027-01-31', '2027-02-28']);
  assert.equal(ev.length, 24);
  assert.equal(E({ revisao: { freq: 12, desde: '2026-12-21' } }, HOJE, lots()).filter((e) => /^revisao/.test(e.uid)).length, 3);
});

test('no amount goes into the file, even with decisions pending at the review', () => {
  const S2 = { ...S, fundo: { meses: 60, despesas: 1500 } }, v2 = calVM(C, M, S2, inst);
  assert.ok(v2.cal.some((c) => /^Revisão.*€/.test(c.texto)), 'the page shows them');
  const txt = file(eventos(C, S2, v2.irs, HOJE));
  assert.doesNotMatch(txt, /€|\d,\d|unidades/);
});

test('the format: CRLF, lines of 75 bytes at most, escaped text, whole days, unique ids that do not change', () => {
  const t = 'Ligar ao João; ver a opção A, B\\C e a conclusão da avaliação da remuneração '.repeat(2).trim();
  const ev = E({ ...S, lembretes: [{ d: '2027-12-31', t }, { d: '2027-12-31', t }, { t: 'sem data' }] }), txt = file(ev), L = flat(txt);
  assert.ok(txt.startsWith('BEGIN:VCALENDAR\r\n') && txt.endsWith('END:VCALENDAR\r\n'));
  assert.doesNotMatch(txt, /[^\r]\n|\r[^\n]/);
  assert.ok(txt.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  assert.ok(!txt.includes('\uFFFD'));
  assert.deepEqual(L.filter((l) => /^SUMMARY:/.test(l)).map((l) => l.slice(8).replace(/\\([\\;,])/g, '$1')), ev.map((e) => e.t));
  assert.equal(ev.filter((e) => e.t === t).length, 1, 'the same reminder twice is one event');
  const i = L.indexOf('DTSTART;VALUE=DATE:20271231');
  assert.equal(L[i + 1], 'DTEND;VALUE=DATE:20280101');
  assert.equal(L[i - 1], 'DTSTAMP:20261221T123456Z');
  const ids = L.filter((l) => /^UID:/.test(l));
  assert.equal(new Set(ids).size, ev.length);
  const antes = new Map(E().map((e) => [e.uid, e.d])), depois = E(S, '2027-02-01');
  assert.ok(depois.every((e) => antes.has(e.uid) ? antes.get(e.uid) === e.d : e.d > '2028-12-21'), 'an export of a later day repeats the ids');
  for (const [a, b] of [['BEGIN:VEVENT', 'END:VEVENT'], ['BEGIN:VALARM', 'END:VALARM']]) assert.equal(L.filter((l) => l === a).length, L.filter((l) => l === b).length);
});

test('the page has the button and the steps, and says what the file holds', () => {
  const el = {}; renderCal(el, vm);
  assert.match(el.innerHTML, /data-ics>Descarregar para o calendário \(\.ics\)</);
  assert.match(el.innerHTML, /próximos 2 anos.*Não leva valores nem unidades/s);
});
