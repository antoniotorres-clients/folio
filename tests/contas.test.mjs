// The accounts of the page Empresas: the reader (tools/contas.mjs) and the file it goes in (tools/empresas.mjs). Every
// company here is fictional, with round figures, so that each result can be checked by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acoesDe, contas, desdobramentos } from '../tools/contas.mjs';
import { EUROPA, anuncios, base, cabe, cambios, comRecurso, financeira, maiores, nomeCurto, porCertificado, saiu, trimestres } from '../tools/empresas.mjs';

const Q = (y) => [`${y}-01-01`, `${y}-09-30`], ANO = (y) => [`${y}-01-01`, `${y}-12-31`];
const f = ([start, end], val, form = '10-K', filed = end.slice(0, 4) + '-12-31') => ({ start, end, val, form, filed, fp: /^10-Q/.test(form) ? 'Q3' : 'FY', accn: '0000000001-26-000001' });
const at = (end, val) => ({ end, val, form: '10-Q', filed: '2026-10-20', accn: '0000000001-26-000002' });
const tag = (facts, unit = 'USD') => ({ units: { [unit]: facts } });
const E = 1e6;
// Sales of 1000 in 2025; 900 up to September of this year and 700 of the last: 1200 in twelve months, against 950.
function exemplo(mais = {}) {
  const nove = (tag9, a, b, c, y25, y24, m = E) => tag([f(ANO(2024), y24 * m), f(ANO(2025), y25 * m), f(Q(2024), c * m, '10-Q', '2025-10-20'), f(Q(2025), b * m, '10-Q', '2026-10-20'), f(Q(2026), a * m, '10-Q', '2026-10-20')], tag9);
  return { cik: 1, entityName: 'EXEMPLO CORP', facts: { 'us-gaap': {
    Revenues: nove('USD', 900, 700, 650, 1000, 900), NetIncomeLoss: nove('USD', 90, 70, 60, 100, 80), EarningsPerShareDiluted: nove('USD-per-shares', 0.9, 0.7, 0.6, 1, 0.8, 1),
    NetCashProvidedByUsedInOperatingActivities: nove('USD', 150, 120, 100, 160, 140), PaymentsToAcquirePropertyPlantAndEquipment: nove('USD', 50, 40, 30, 60, 40),
    StockholdersEquity: tag([at('2026-09-30', 500 * E)]), LongTermDebtNoncurrent: tag([at('2026-09-30', 200 * E)]), LongTermDebtCurrent: tag([at('2026-09-30', 30 * E)]), ShortTermBorrowings: tag([at('2026-09-30', 10 * E)]),
    ...mais } } };
}

test('twelve months: the last year, plus this year so far, less the same months of the year before', () => {
  const c = contas(exemplo());
  assert.deepEqual([c.ate, c.base, c.moeda, c.entregue], ['2026-09-30', '12 meses', 'USD', '2026-10-20']);
  assert.deepEqual([c.vendas, c.vendas0], [1200, 950]); // 1000 + 900 - 700; 900 + 700 - 650
  assert.deepEqual([c.lucro, c.lucro0, c.lpa, c.lpa0], [120, 90, 1.2, 0.9]);
  assert.deepEqual([c.cfo, c.cfo0, c.invest, c.invest0], [190, 160, 70, 50]);
  assert.deepEqual(c.anos, [{ fim: '2024-12-31', vendas: 900, lucro: 80, livre: 100 }, { fim: '2025-12-31', vendas: 1000, lucro: 100, livre: 100 }]);
  assert.deepEqual(c.fontes.vendas, { form: '10-Q', ate: '2026-09-30', entregue: '2026-10-20', accn: '0000000001-26-000001', tag: 'Revenues' });
});

test('a year that has just closed is the twelve months, and a company that also files them every quarter is read the same', () => {
  const j = exemplo(), g = j.facts['us-gaap'];
  for (const k of ['Revenues', 'NetIncomeLoss', 'EarningsPerShareDiluted', 'NetCashProvidedByUsedInOperatingActivities', 'PaymentsToAcquirePropertyPlantAndEquipment']) for (const u of Object.values(g[k].units)) u.splice(2);
  const c = contas(j);
  assert.deepEqual([c.base, c.ate, c.vendas, c.vendas0], ['ano', '2025-12-31', 1000, 900]);
  // Twelve months up to September in the cash flows: they are no financial year, and neither years nor the year before change.
  const r = exemplo(), cfo = r.facts['us-gaap'].NetCashProvidedByUsedInOperatingActivities.units.USD;
  cfo.push(f(['2025-07-01', '2026-06-30'], 999 * E, '10-Q', '2026-07-20'), f(['2025-10-01', '2026-09-30'], 190 * E, '10-Q', '2026-10-20'));
  assert.deepEqual(contas(r).anos, contas(exemplo()).anos);
  assert.deepEqual([contas(r).cfo, contas(r).cfo0], [190, 160]);
});

test('the figure filed last counts, and a restated year tells where the series stops being comparable', () => {
  const j = exemplo(), usd = j.facts['us-gaap'].Revenues.units.USD;
  usd.push(f(ANO(2022), 2000 * E, '10-K', '2023-02-01'), f(ANO(2023), 2100 * E, '10-K', '2024-02-01'), f(ANO(2023), 850 * E, '10-K', '2025-02-01'));
  const c = contas(j);
  assert.deepEqual(c.anos.map((a) => a.vendas), [2000, 850, 900, 1000]);
  assert.equal(c.quebra, '2023-12-31', '2022 still counts what was sold off');
  assert.equal(contas(exemplo()).quebra, null);
  usd[usd.length - 1].val = 2080 * E; // 1% is a correction, not another company
  assert.equal(contas(j).quebra, null);
});

test('only the documents with the accounts count: the notice of the annual meeting comes later and says the profit in another unit', () => {
  const j = exemplo(), g = j.facts['us-gaap'], certo = contas(exemplo());
  g.NetIncomeLoss.units.USD.push(f(ANO(2024), 80, 'DEF 14A', '2026-11-01'), f(ANO(2025), 100, 'DEF 14A', '2026-11-01'));
  g.Revenues.units.USD.push(f(ANO(2025), 1, 'DEF 14A', '2026-11-01'));
  assert.deepEqual(contas(j), certo);
  // Nor does it pass for the first word on a year, which would look like a business sold off since.
  g.Revenues.units.USD.unshift(f(ANO(2025), 5, 'PRE 14A', '2025-12-30'));
  assert.equal(contas(j).quebra, null);
  // A correction in a report of accounts still counts.
  g.NetIncomeLoss.units.USD.push(f(ANO(2025), 104 * E, '10-K/A', '2026-11-02'));
  assert.equal(contas(j).lucro, 124);
});

// A split of k for one between the report of 2025 and the ones of this year: these write the shares and the profit per share
// of 2025 up to September again; the last year is only in the old report, and 2024 up to September in the one before it.
function dividida(k, mais = {}) {
  const acoes = [f(ANO(2024), 100), f(ANO(2025), 100, '10-K', '2026-02-10'), f(Q(2024), 100, '10-Q', '2025-10-20'), f(Q(2025), 100, '10-Q', '2025-10-20'), f(Q(2025), 100 * k, '10-Q', '2026-10-20'), f(Q(2026), 100 * k, '10-Q', '2026-10-20')];
  const porAcao = (y24, y25, q24, q25, q26) => tag([f(ANO(2024), y24), f(ANO(2025), y25, '10-K', '2026-02-10'), f(Q(2024), q24, '10-Q', '2025-10-20'), f(Q(2025), q25, '10-Q', '2025-10-20'), f(Q(2025), q25 / k, '10-Q', '2026-10-20'), f(Q(2026), q26 / k, '10-Q', '2026-10-20')], 'USD-per-shares');
  return exemplo({ WeightedAverageNumberOfDilutedSharesOutstanding: tag(acoes, 'shares'), EarningsPerShareDiluted: porAcao(0.8, 1, 0.6, 0.7, 0.9), CommonStockDividendsPerShareDeclared: porAcao(0.4, 0.4, 0.3, 0.3, 0.36), ...mais });
}
test('after a split, the profit and the dividend per share are all per share of today', () => {
  const perto = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-6, a + ' and not ' + b));
  for (const k of [2, 10, 25, 1.5, 1 / 2, 1 / 5]) {
    const c = contas(dividida(k));
    perto([c.lpa, c.lpa0, c.dps], [1.2 / k, 0.9 / k, 0.46 / k]); // 1.2, 0.9 and 0.46 per old share
    assert.deepEqual([c.lucro, c.vendas], [120, 1200], 'the totals do not change');
  }
  assert.deepEqual(desdobramentos(dividida(10).facts['us-gaap']), [{ de: '2026-10-20', k: 10 }]);
  assert.deepEqual([contas(dividida(1 / 2)).trocas, contas(exemplo()).trocas], [[{ de: '2026-10-20', k: 0.5 }], undefined], 'in the file, for the chart of the price');
});

test('a split is told by the same period written twice: not by new shares, a mistake of unit or a small correction', () => {
  const de = (...L) => desdobramentos({ WeightedAverageNumberOfDilutedSharesOutstanding: tag(L.map(([ano, val, filed, form = '10-K']) => f(ANO(ano), val, form, filed)), 'shares') });
  assert.deepEqual(de([2024, 100, '2025-02-01'], [2025, 200, '2026-02-01']), [], 'a company that doubled its shares to buy another');
  assert.deepEqual(de([2024, 100, '2025-02-01'], [2024, 100000, '2026-02-01']), [], 'thousands');
  assert.deepEqual(de([2024, 100, '2025-02-01'], [2024, 103, '2026-02-01']), []);
  assert.deepEqual(de([2024, 100, '2025-02-01'], [2024, 230, '2026-02-01']), [], 'another way of counting, not a whole number of times');
  assert.deepEqual(de([2024, 100, '2025-02-01'], [2024, 200, '2026-02-01', 'DEF 14A']), []);
  // The same split shows in each period that is written again, and counts once; two of the same size, a year apart, are two.
  assert.deepEqual(de([2023, 100, '2024-02-01'], [2024, 100, '2025-02-01'], [2023, 300, '2026-02-01'], [2024, 300, '2027-02-01']), [{ de: '2026-02-01', k: 3 }]);
  assert.deepEqual(de([2022, 100, '2023-02-01'], [2022, 300, '2024-02-01'], [2023, 300, '2024-02-01'], [2023, 900, '2025-02-01']), [{ de: '2024-02-01', k: 3 }, { de: '2025-02-01', k: 3 }]);
  assert.deepEqual(desdobramentos({}), []);
});

test('the debt: due later plus due this year, without counting any of it twice', () => {
  const divida = (mais) => { const c = contas(exemplo({ LongTermDebtNoncurrent: undefined, LongTermDebtCurrent: undefined, ShortTermBorrowings: undefined, ...mais })); return [c.divida, c.dividaIncerta]; }, v = (x) => tag([at('2026-09-30', x * E)]);
  assert.deepEqual([contas(exemplo()).divida, contas(exemplo()).fontes.divida.tag], [240, 'LongTermDebtNoncurrent + LongTermDebtCurrent + ShortTermBorrowings']);
  assert.deepEqual(divida({ LongTermDebtNoncurrent: v(200), LongTermDebtCurrent: v(30), ShortTermBorrowings: v(31) }), [231, false], 'the short-term figure already has the part due this year');
  assert.deepEqual(divida({ LongTermDebtNoncurrent: v(200), DebtCurrent: v(35), LongTermDebtCurrent: v(30) }), [235, false]);
  assert.deepEqual(divida({ LongTermDebt: v(200) }), [200, false]);
  assert.deepEqual(divida({ LongTermDebt: v(200), DebtCurrent: v(35) }), [235, true], 'the larger sum, to be confirmed');
  assert.deepEqual(divida({}), [null, false], 'not found is not zero');
  assert.deepEqual(divida({ LongTermDebt: tag([at('2025-12-31', 200 * E)]) }), [null, false], 'a debt of another date is not this one');
});

test('what is missing is null, and no dividend is not the same as a dividend that was not found', () => {
  assert.equal(contas(exemplo()).dps, 0, 'no payment and none declared in two years');
  const paga = tag([f(ANO(2024), 30 * E), f(ANO(2025), 40 * E), f(Q(2025), 30 * E, '10-Q', '2026-10-20'), f(Q(2026), 38 * E, '10-Q', '2026-10-20')]);
  assert.equal(contas(exemplo({ PaymentsOfDividends: paga })).dps, 0.48, '48 paid over 100 shares');
  assert.equal(contas(exemplo({ PaymentsOfDividends: tag([f(ANO(2025), 40 * E)]) })).dps, null, 'it pays, and the last twelve months are not there');
  const c = contas(exemplo({ PaymentsToAcquirePropertyPlantAndEquipment: undefined, EarningsPerShareDiluted: undefined }));
  assert.deepEqual([c.invest, c.lpa, c.op, c.anos[0].livre], [null, null, null, null]);
  assert.equal(contas({ facts: {} }), null);
});

test('in a bank the sales are the largest of the figures with that name', () => {
  const c = contas(exemplo({ RevenueFromContractWithCustomerExcludingAssessedTax: tag([f(ANO(2024), 90 * E), f(ANO(2025), 100 * E), f(Q(2024), 60 * E, '10-Q'), f(Q(2025), 70 * E, '10-Q'), f(Q(2026), 80 * E, '10-Q')]) }));
  assert.deepEqual([c.vendas, c.fontes.vendas.tag], [1200, 'Revenues']);
});

test('a company that changes the name of a figure along the way is read across the two', () => {
  const j = exemplo(), g = j.facts['us-gaap'], L = g.EarningsPerShareDiluted.units['USD-per-shares'];
  g.IncomeLossFromContinuingOperationsPerDilutedShare = tag(L.splice(3), 'USD-per-shares');
  assert.deepEqual([contas(j).lpa, contas(j).lpa0], [1.2, 0.9]);
});

test('a European company: annual accounts, with the international names and its own currency', () => {
  const ano = (a, b, u = 'EUR') => tag([f(ANO(2024), a, '20-F', '2025-03-01'), f(ANO(2025), b, '20-F', '2026-03-01')], u);
  const c = contas({ facts: { 'us-gaap': { NetIncomeLoss: tag([f(ANO(2012), 5 * E, '20-F')]) }, 'ifrs-full': { Revenue: ano(300 * E, 330 * E), ProfitLossAttributableToOwnersOfParent: ano(30 * E, 33 * E), DilutedEarningsLossPerShare: ano(3, 3.3, 'EUR-per-shares'), Borrowings: tag([{ end: '2025-12-31', val: 80 * E, form: '20-F', filed: '2026-03-01', accn: 'x' }], 'EUR') } } });
  assert.deepEqual([c.moeda, c.base, c.ate, c.vendas, c.vendas0, c.lucro, c.lpa, c.divida], ['EUR', 'ano', '2025-12-31', 330, 300, 33, 3.3, 80]);
});

test('a company that left the stock exchange: it ended its registration and filed nothing since', () => {
  const lista = (...L) => ({ form: L.map((x) => x[0]), filingDate: L.map((x) => x[1]) });
  assert.equal(saiu(lista(['15-12G', '2026-11-12'], ['8-K', '2026-11-04'], ['4', '2026-11-04'], ['10-Q', '2026-10-30'])), true);
  assert.equal(saiu(lista(['15-12B', '2026-11-12'], ['10-Q', '2026-10-30'])), true);
  assert.equal(saiu(lista(['4', '2026-11-20'], ['15-12G', '2026-11-12'], ['10-Q', '2026-10-30'])), false, 'only one class of its shares');
  assert.deepEqual([saiu(lista(['10-Q', '2026-10-30'])), saiu(lista()), saiu(undefined)], [false, false, false]);
});

test('the names people use', () => {
  const L = { 'Apple Inc.': 'Apple', 'DEERE & CO': 'Deere', 'BANK OF AMERICA CORP /DE/': 'Bank Of America', 'US BANCORP \\DE\\': 'US Bancorp', 'HOME DEPOT, INC.': 'Home Depot', 'Visa Inc.': 'Visa', 'NVIDIA CORP': 'Nvidia', 'The Goldman Sachs Group, Inc.': 'Goldman Sachs', 'CVS HEALTH CORP': 'CVS Health', '3M CO': '3M', 'KLA CORP': 'KLA', 'PG&E Corp': 'PG&E', 'KEURIG DR PEPPER INC': 'Keurig Dr Pepper' };
  for (const [de, a] of Object.entries(L)) assert.equal(nomeCurto(de), a, de);
  assert.equal(nomeCurto('MCDONALDS CORP', 'MCD'), 'McDonald’s');
});

test('the largest: by the value declared last, without trusts, and without a value written a thousand times too large', () => {
  assert.deepEqual(trimestres('2026-12-30', 4), ['CY2026Q3I', 'CY2026Q2I', 'CY2026Q1I', 'CY2025Q4I']);
  assert.deepEqual(trimestres('2027-02-01', 2), ['CY2026Q4I', 'CY2026Q3I']);
  assert.deepEqual(maiores([{ data: [{ cik: 1, val: 10 }, { cik: 2, val: 0 }] }, null, { data: [{ cik: 1, val: 99 }, { cik: 3, val: 20 }] }]), [{ cik: 3, val: 20 }, { cik: 1, val: 10 }]);
  assert.equal(cabe({ vendas: 100 }, 4100 * E), true);
  assert.equal(cabe({ vendas: 100 }, 18400 * E), false);
  assert.equal(cabe({ vendas: null }, 1), false);
  assert.equal(cabe(null, 1), false);
  assert.deepEqual([6021, 6311, 6211, 6324, 6411, 6798, 3571, 0].map(financeira), [true, true, true, false, false, false, false, false]);
});

const XML = "<Cube time='2026-12-30'><Cube currency='USD' rate='1.05'/><Cube currency='DKK' rate='7.5'/></Cube>";
test('the days of the announcements: the notice of the results, not an earlier warning, for each report', () => {
  const lista = (...L) => ({ form: L.map((x) => x[0]), filingDate: L.map((x) => x[1]), reportDate: L.map((x) => x[2]), items: L.map((x) => x[3] || '') });
  const ano = [['10-Q', '2025-10-31', '2025-09-30'], ['8-K', '2025-10-29', '2025-10-29', '2.02,9.01'], ['10-K', '2026-02-20', '2025-12-31'], ['8-K', '2026-02-04', '2026-02-04', '2.02,9.01'], ['8-K', '2026-01-08', '2026-01-08', '2.02'], ['8-K', '2026-02-10', '2026-02-10', '5.02,12.02']];
  assert.deepEqual(anuncios(lista(...ano)), ['2025-10-29', '2026-02-04'], 'in January it was only a warning; the other notices are about something else');
  assert.deepEqual(anuncios(lista(...ano.reverse())), ['2025-10-29', '2026-02-04'], 'in whatever order they come');
  assert.deepEqual(anuncios(lista(['10-Q', '2026-05-04', '2026-03-31'], ['8-K/A', '2026-05-01', '2026-05-01', '2.02'])), ['2026-05-04'], 'without a notice, the day of the report');
  // The results are out and the report is still to come: near the day of a year before it counts, far from it it is a warning.
  assert.deepEqual(anuncios(lista(...ano, ['8-K', '2026-10-28', '2026-10-28', '2.02'])), ['2025-10-29', '2026-02-04', '2026-10-28']);
  assert.deepEqual(anuncios(lista(...ano, ['8-K', '2026-09-28', '2026-09-28', '2.02'])), ['2025-10-29', '2026-02-04']);
  assert.deepEqual(anuncios(lista(['20-F', '2026-02-26', '2025-12-31'], ['6-K', '2026-04-22', '2026-04-22'], ['20-F', '2025-02-27', '2024-12-31']), true), ['2025-02-27', '2026-02-26']);
  assert.deepEqual(anuncios(lista(...ano), false, 1), ['2026-02-04'], 'the newest ones');
  assert.deepEqual([anuncios(undefined), anuncios(lista())], [[], []]);
});

test('the file: in order of size, with the rates of its currencies, and none at all when too many are missing', async () => {
  assert.deepEqual(cambios(XML, ['EUR', 'USD']), { d: '2026-12-30', EUR: 1, USD: 1.05 });
  assert.throws(() => cambios(XML, ['CHF']), /CHF/);
  assert.throws(() => cambios('<html>', []), /shape/);
  const asked = [], web = (more = {}) => async (url) => {
    asked.push(url);
    if (/eurofxref/.test(url)) return XML;
    if (/frames/.test(url)) return /CY2026Q2I/.test(url) ? JSON.stringify({ data: [11, 12, 13, 14].map((cik, i) => ({ cik, val: (50 - i) * 100 * E })) }) : null;
    const cik = Number(url.match(/CIK0*(\d+)/)[1]);
    if (more[cik] !== undefined) return more[cik];
    if (EUROPA.includes(cik) && cik !== EUROPA[0]) return null;
    return /submissions/.test(url) ? JSON.stringify({ name: 'Exemplo ' + cik + ' Inc.', tickers: ['X' + cik], sic: cik === 12 ? '6021' : '3571', filings: { recent: { form: ['10-Q', '20-F'], filingDate: ['2026-10-20', '2026-02-26'], reportDate: ['2026-09-30', '2025-12-31'], items: ['', ''] } } }) : JSON.stringify(exemplo());
  };
  const b = await base({ get: web(), hoje: '2026-12-30', n: 3 });
  assert.deepEqual(b.empresas.map((c) => c.t), ['X11', 'X12', 'X13', 'X' + EUROPA[0]]);
  assert.deepEqual([b.v, b.feito, b.cambio], [1, '2026-12-30', { d: '2026-12-30', USD: 1.05 }]);
  assert.deepEqual(b.empresas.map((c) => [!!c.financeira, !!c.europa]), [[false, false], [true, false], [false, false], [false, true]]);
  assert.deepEqual(b.empresas.map((c) => c.setor), ['Tecnologia', 'Finanças', 'Tecnologia', undefined], 'the European ones have none');
  assert.deepEqual([b.empresas[0].anuncios, b.empresas[3].anuncios], [['2026-10-20'], ['2026-02-26']]);
  assert.deepEqual([b.empresas[0].nome, b.empresas[0].oficial], ['Exemplo 11', 'Exemplo 11 Inc.']);
  assert.ok(asked.every((u) => ['data.sec.gov', 'www.ecb.europa.eu'].includes(new URL(u).hostname)));
  const fora = JSON.stringify({ name: 'Exemplo 12 Inc.', tickers: ['X12'], filings: { recent: { form: ['15-12G', '10-Q'], filingDate: ['2026-11-12', '2026-10-20'], reportDate: ['', '2026-09-30'], items: ['', ''] } } });
  const semEla = await base({ get: async (url) => (/submissions\/CIK0*12\./.test(url) ? fora : web()(url)), hoje: '2026-12-30', n: 3 });
  assert.deepEqual(semEla.empresas.map((c) => c.t).slice(0, 3), ['X11', 'X13', 'X14'], 'the one that left the exchange gives its place to the next');
  // The next one takes the place of one that fails; with two missing of three, the old file stays.
  assert.deepEqual((await base({ get: web({ 12: '{' }), hoje: '2026-12-30', n: 3 })).empresas.map((c) => c.t).slice(0, 3), ['X11', 'X13', 'X14']);
  await assert.rejects(base({ get: web({ 12: null, 13: null }), hoje: '2026-12-30', n: 3 }), /only 2 of 3/);
  await assert.rejects(base({ get: async () => null, hoje: '2026-12-30', n: 3 }), /the list/);
});

test('when the new accounts cannot be made: the ones already published, none if there never were any, and otherwise it stops', async () => {
  const velhas = { v: 1, feito: '2026-12-20', cambio: { d: '2026-12-18', USD: 1.05 }, empresas: Array.from({ length: 3 }, (_, i) => ({ t: 'X' + i })) }, said = [];
  const corre = (publicadas, mais = {}) => comRecurso({ get: async (url) => { if (/^https:\/\/exemplo\.pt/.test(url) && publicadas !== undefined) return publicadas; throw new Error('403 from data.sec.gov'); }, hoje: '2026-12-30', n: 3, senao: 'https://exemplo.pt/empresas.json', log: (x) => said.push(x), ...mais });
  assert.deepEqual(await corre(JSON.stringify(velhas)), velhas);
  assert.match(said.join(' '), /403 from data\.sec\.gov.*Ficam as que estavam publicadas, de 2026-12-20/);
  assert.equal(await corre(null), null);
  for (const mau of ['', '<html>', 'null', '{}', JSON.stringify({ ...velhas, v: 2 }), JSON.stringify({ ...velhas, empresas: velhas.empresas.slice(1) }), JSON.stringify({ ...velhas, feito: undefined })]) await assert.rejects(corre(mau), /not whole either/, String(mau).slice(0, 40));
  await assert.rejects(corre(undefined), /403/, 'they are there and do not come: what is published stays');
  said.length = 0;
  await assert.rejects(corre('', { senao: '' }), /403/, 'by hand it fails, and the file stays as it was');
  assert.deepEqual(said, [], 'and looks for no other');
});

test('the number of shares: the cover of the last report, the average, or the profit over the profit per share', () => {
  const ac = (end, val, filed = '2026-10-20', form = '10-Q') => ({ end, val, form, filed }), u = (...L) => tag(L, 'shares'), S = [], ATE = '2026-09-30';
  const capa = (...L) => ({ facts: { dei: { EntityCommonStockSharesOutstanding: u(...L) } } }), g = (v, start = '2026-07-01') => ({ WeightedAverageNumberOfDilutedSharesOutstanding: u({ ...ac(ATE, v), start }) }), nada = { facts: {} };
  assert.equal(acoesDe(capa(ac('2026-07-15', 90, '2026-07-20'), ac('2026-10-15', 88)), g(95), S, ATE, 94), 88, 'the last cover');
  assert.equal(acoesDe(capa(ac('2020-07-15', 40, '2020-07-20')), g(95), S, ATE, 94), 95, 'a cover of years ago does not count');
  assert.equal(acoesDe(nada, g(95), S, ATE, null), 95);
  assert.equal(acoesDe(nada, g(0.095), S, ATE, 94), 94, 'an average in thousands');
  assert.equal(acoesDe(nada, {}, S, ATE, 94), 94);
  assert.deepEqual([acoesDe(nada, {}, S, ATE, null), acoesDe(nada, {}, S, ATE, -3)], [null, null]);
  // A split after the cover: its shares are the old ones.
  assert.equal(acoesDe(capa(ac('2026-07-15', 90, '2026-07-20')), {}, [{ de: '2026-10-20', k: 2 }], ATE, null), 180);
  assert.equal(acoesDe(capa(ac('2026-10-15', 180)), {}, [{ de: '2026-10-20', k: 2 }], ATE, null), 180, 'already after it');
  const c = contas({ ...exemplo(), facts: { ...exemplo().facts, dei: capa(ac('2026-10-15', 88 * E)).facts.dei } });
  assert.deepEqual([c.acoes, contas(exemplo()).acoes > 0], [88, true], 'in millions, in the file');
});

test('a certificate of several shares: what is per share goes per certificate', () => {
  const c = { lpa: 0.6, lpa0: null, dps: 0, acoes: 1300, lucro: 5 };
  assert.deepEqual(porCertificado(c, 'ONC'), { lpa: 7.8, lpa0: null, dps: 0, acoes: 100, lucro: 5, certificado: 13 });
  assert.equal(porCertificado(c, 'EXA'), c);
});
