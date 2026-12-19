// The Calendário tab (site/js/calendario.js), on the fictional demo portfolio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calc } from '../site/js/engine.js';
import { makeInst } from '../site/js/inst.js';
import { demoModel } from '../site/js/demo.js';
import { csvParse, merge } from '../site/js/csv.js';
import { check } from '../site/js/settings.js';
import { calVM, nextReviews } from '../site/js/calendario.js';
import { fiscVM } from '../site/js/fiscalidade.js';

const { model: M, settings: S } = demoModel(new Date('2026-12-14T12:00:00Z'));
const inst = makeInst({});
const C = calc(M, inst);

test('the demo: plan operations done, one next step, reviews, reminders and the estimates', () => {
  const v = calVM(C, M, S, inst);
  assert.ok(v.cal.filter((c) => c.st === 'feito').length >= 3);
  assert.equal(v.cal.filter((c) => c.st === 'seguinte').length, 1);
  assert.equal(v.cal.filter((c) => /^Revisão trimestral/.test(c.texto)).length, 2);
  assert.ok(v.cal.some((c) => c.texto === S.lembretes[0].t && c.data === '10/02/2027'));
  assert.deepEqual(v.cal.at(-1), { data: 'Sem data fixa', st: 'nota', texto: S.lembretes[1].t, estado: '' });
  assert.ok(v.cal.some((c) => /desce para cerca de 30% das ações \(cenário base/.test(c.texto)));
  assert.ok(v.cal.some((c) => c.data === '30/06/2027' && c.texto === 'Fim do prazo do IRS 2026 (abr. a jun.): juros até 31/08/2026 no Anexo J, quadro 8A; conta no quadro 11.'));
  const noDate = calVM(C, { ...M, mig: [] }, { ...S, sucursal: undefined }, inst).cal.find((c) => c.data === '30/06/2027').texto;
  assert.match(noDate, /juros da entidade alemã no Anexo J, quadro 8A \(indica em Dados desde quando a conta está na sucursal portuguesa\)/);
  assert.equal(v.cons.length, 3);
  assert.equal(v.falta, '');
  // The demo's move to the Portuguese branch, as MIGRATION rows, and the German account after it.
  assert.deepEqual(v.conf.map((c) => c.key), ['mig:2026-09-01', 'contaDE']);
  assert.deepEqual(v.feitos, []);
});

test('reviews every n months from one date, and the next two on or after a day', () => {
  assert.deepEqual(nextReviews('2026-12-15', 3, '2026-12-14'), ['2026-12-15', '2027-03-15']);
  assert.deepEqual(nextReviews('2026-12-15', 3, '2027-12-16'), ['2028-03-15', '2028-06-15']);
  assert.deepEqual(nextReviews('2027-05-31', 12, '2026-01-01'), ['2026-05-31', '2027-05-31']);
});

test('without settings: lots and the IRS deadline only, and what to define', () => {
  const v = calVM(C, M, {}, inst);
  assert.ok(v.cal.length > 3);
  assert.equal(v.cal.filter((c) => c.st === 'feito' || c.st === 'estimativa' || c.st === 'nota').length, 0);
  assert.deepEqual(v.cons, []);
  assert.match(v.falta, /o plano, o perfil, o cenário base e as revisões/);
  const noRev = calVM(C, M, { ...S, revisao: undefined, fundo: { despesas: 5000, meses: 6 } }, inst);
  assert.ok(noRev.cal.some((c) => c.data === 'Sem data' && /^Decidir como repor o fundo de emergência/.test(c.texto)));
});

test('migrations in the CSV are kept and listed to confirm', () => {
  const H = 'datetime,date,category,type,asset_class,name,symbol,shares,price,amount,fee,tax,currency,transaction_id';
  const P = csvParse([H,
    '2025-01-06T10:00Z,2025-01-06,CASH,CUSTOMER_INBOUND,,,,,,5000,,,EUR,m1',
    '2025-01-06T10:00Z,2025-01-06,TRADING,BUY,FUND,Vanguard FTSE All-World,IE00BK5BQT80,20,120.50,-2410,-1,,EUR,m2',
    '2025-07-28T10:00Z,2025-07-28,TRADING,MIGRATION,FUND,Vanguard FTSE All-World,IE00BK5BQT80,20,120.55,,,,EUR,m3',
  ].join('\n'));
  const m = merge(null, P, 'a.csv', '2025-08-01');
  assert.deepEqual(m.mig, [{ d: '2025-07-28', isin: 'IE00BK5BQT80', px: 120.55 }]);
  const v = calVM(calc(m, inst), m, {}, inst);
  assert.match(v.conf[0].t, /^A 28\/07\/2025 o export regista a migração \(MIGRATION\) de VWCE ao custo médio \(120,5500 €\)\./);
});

test('365 days are counted in days, also across 29 February', () => {
  const m = { v: 1, ref: '2027-06-01', nomes: {}, precos: { IE00BK5BQT80: { p: 140, d: '2027-06-01', src: 'teste' } },
    tx: [{ d: '2027-03-01', t: 'B', isin: 'IE00BK5BQT80', un: 10, amt: 1301, fee: 1, tax: 0 }], mov: [{ d: '2027-03-01', t: 'DEP', v: 2000 }] };
  const c = calc(m, inst);
  assert.match(fiscVM(c, m, {}, { tax: 0 }).fisc365, /o lote 1 até 29\/02\/2028/);
  const t = calVM(c, m, {}, inst).cal.filter((x) => /^Passa 365 dias/.test(x.texto)).map((x) => x.data + ' ' + x.texto).join(' ');
  assert.match(t, /29\/02/);
  assert.doesNotMatch(t, /01\/03/);
});

test('the new settings are checked', () => {
  assert.deepEqual(check({ revisao: { freq: 3, desde: '2027-01-15' }, lembretes: [{ d: '2027-02-10', t: 'x' }, { t: 'y' }], concentracao: { max: 50 } }), []);
  assert.equal(check({ revisao: { freq: 2, desde: '2027-01-15' } }).length, 1);
  assert.equal(check({ revisao: { freq: 3, desde: null } }).length, 1);
  assert.equal(check({ lembretes: [{ d: '2027-02-31', t: 'x' }] }).length, 1);
  assert.equal(check({ lembretes: [{ t: '' }] }).length, 1);
  assert.equal(check({ concentracao: { max: 0 } }).length, 1);
});

test('the IRS deadline names the annex of the year\'s sales by the date of the move', () => {
  const at = (sucursal, sales) => {
    const m = JSON.parse(JSON.stringify(M));
    m.ref = '2027-02-01';
    sales.forEach((d) => m.tx.push({ d, t: 'S', isin: 'IE00B5BMR087', un: 1, amt: 650, fee: 1, tax: 0 }));
    const s = { ...S, sucursal };
    return calVM(calc(m, inst), m, s, inst).cal.find((c) => /^Fim do prazo do IRS 2026/.test(c.texto)).texto;
  };
  assert.match(at('2026-09-01', ['2026-10-01']), /vendas no Anexo G, quadro 9\.$/);
  assert.match(at('alema', ['2026-10-01']), /vendas no Anexo J, quadro 9\.2A\.$/);
  assert.match(at('2026-09-01', ['2026-06-01', '2026-10-01']), /vendas no Anexo J, quadro 9\.2A, até 31\/08\/2026, e no Anexo G, quadro 9, desde 01\/09\/2026\.$/);
});
