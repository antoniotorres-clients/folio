// The ETF base built from the Xetra list, Alpha Vantage closes and fichas (tools/etf-dados.mjs), on fictional data in
// the shape of each source. The base it builds must pass the checks of Recomendações.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { xetra, avSerie, tapar, construir, fichasDe, comparar, filaFechos } from '../tools/etf-dados.mjs';
import { norm, mmaxDesde } from '../site/js/recomendacoes.js';

const HEAD = ['PRODUCT TYPE', 'PRODUCT NAME', 'ISIN', 'PRODUCT FAMILY', 'XETRA SYMBOL', 'REUTERS CODE', 'BLOOMBERG TICKER', 'ONGOING CHARGES', 'USE OF PROFITS', 'REPLICATION METHOD', 'FUND CURRENCY', 'TRADING CURRENCY', 'MQV', 'MAX SPREAD', 'iNAV (REUTERS)', 'iNAV (BLOOMBERG)', 'BENCHMARK', 'HOMEPAGE ISSUER'];
const row = (o) => HEAD.map((h) => o[h] ?? '');
const ROWS = [
  ['ETFs & ETPs Instruments'], ['As of 16/12/2026'], HEAD,
  row({ 'PRODUCT TYPE': 'ETF', 'PRODUCT NAME': 'Alfa World UCITS ETF Acc', ISIN: 'IE0000000AA1', 'XETRA SYMBOL': 'ALFW', 'ONGOING CHARGES': '0.0019', 'USE OF PROFITS': 'Accumulating', 'REPLICATION METHOD': 'Optimised', 'TRADING CURRENCY': 'EUR', BENCHMARK: 'MSCI World Index' }),
  row({ 'PRODUCT TYPE': 'ETF', 'PRODUCT NAME': 'Beta 500 UCITS ETF Acc', ISIN: 'IE0000000BB2', 'XETRA SYMBOL': 'BETA', 'ONGOING CHARGES': '0.0007000000000000001', 'USE OF PROFITS': 'Accumulating', 'REPLICATION METHOD': 'Full Replication', 'TRADING CURRENCY': 'EUR', BENCHMARK: 'S&P 500 Index' }),
  row({ 'PRODUCT TYPE': 'ETF', 'PRODUCT NAME': 'Gama EM Swap UCITS ETF Dist', ISIN: 'LU0000000CC3', 'XETRA SYMBOL': 'GAMA', 'ONGOING CHARGES': '0.002', 'USE OF PROFITS': 'Distributing', 'REPLICATION METHOD': 'Swap Based', 'TRADING CURRENCY': 'EUR' }),
  row({ 'PRODUCT TYPE': 'ETC', 'PRODUCT NAME': 'Ouro ETC', ISIN: 'DE000000DD44', 'XETRA SYMBOL': 'OURO', 'USE OF PROFITS': '', 'TRADING CURRENCY': 'EUR' }),
  row({ ISIN: 'not an isin' }),
];

test('the Xetra list gives the date, the TER in percent, the policy and the replication in the page words', () => {
  const X = xetra(ROWS);
  assert.equal(X.data, '2026-12-16');
  assert.deepEqual(Object.keys(X.etfs), ['IE0000000AA1', 'IE0000000BB2', 'LU0000000CC3', 'DE000000DD44']);
  assert.deepEqual(X.etfs.IE0000000BB2, { tipo: 'ETF', nome: 'Beta 500 UCITS ETF Acc', simbolo: 'BETA', ter: 0.07, politica: 'acumulacao', replicacao: 'Física (integral)', moeda: 'EUR', indice: 'S&P 500 Index' });
  assert.equal(X.etfs.IE0000000AA1.replicacao, 'Física (amostragem)');
  assert.equal(X.etfs.LU0000000CC3.replicacao, 'Sintética (swap)');
  assert.equal(X.etfs.LU0000000CC3.politica, 'distribuicao');
  assert.equal(X.etfs.DE000000DD44.ter, null);
  assert.equal(X.etfs.DE000000DD44.replicacao, null);
  assert.throws(() => xetra([['no header']]), /cabeçalho/);
});

test('Alpha Vantage weekly answers become a series of adjusted closes, or say why not', () => {
  const ok = avSerie({
    'Meta Data': { '2. Symbol': 'BETA.DEX' },
    'Weekly Adjusted Time Series': {
      '2026-12-15': { '4. close': '699.4600', '5. adjusted close': '699.4600', '7. dividend amount': '0.0000' },
      '2026-12-04': { '4. close': '700.0000', '5. adjusted close': '690.0000' },
      '2026-12-11': { '4. close': '710.0000', '5. adjusted close': '0' },
      bad: { '5. adjusted close': '1' },
    },
  });
  assert.deepEqual(ok, { serie: [['2026-12-04', 690], ['2026-12-15', 699.46]] });
  assert.deepEqual(avSerie({ 'Error Message': 'Invalid API call.' }), { erro: 'símbolo desconhecido' });
  assert.ok(avSerie({ Information: 'Thank you for using Alpha Vantage! Our standard API rate limit is 25 requests per day.' }).limite);
  assert.ok(avSerie({ Note: 'Please consider spreading out your free API requests more sparingly (1 request per second).' }).limite);
  assert.deepEqual(avSerie({ 'Weekly Adjusted Time Series': {} }), { erro: 'resposta sem fechos' });
  assert.deepEqual(avSerie(null), { erro: 'resposta ilegível' });
});

test('the key never shows: Alpha Vantage repeats it in its notes, and the tool takes it out', () => {
  const nota = '{"Information": "We have detected your API key as KEY123FICTIONAL and our standard API rate limit is 25 requests per day. KEY123FICTIONAL"}';
  const t = tapar(nota, 'KEY123FICTIONAL');
  assert.doesNotMatch(t, /KEY123FICTIONAL/);
  assert.match(JSON.parse(t).Information, /^We have detected your API key as \(a tua chave\) and/);
  assert.ok(avSerie(JSON.parse(t)).limite);
  assert.equal(tapar('sem chave', ''), 'sem chave');
});

function dias(de, para, f) {
  const out = [];
  for (let t = Date.parse(de + 'T00:00:00Z'), i = 0; t <= Date.parse(para + 'T00:00:00Z'); t += 864e5) {
    const d = new Date(t), w = d.getUTCDay();
    if (w !== 0 && w !== 6) out.push([d.toISOString().slice(0, 10), f(i++)]);
  }
  return out;
}

const F = {
  IE0000000BB2: { ticker: 'BETA', categoria: 'ref', foco: 'Ações, EUA', dimensao_meur: 9000, lancamento: '2010-05-19', posicoes: 503, top10: 38, eua: 97, fonte: 'Emitente', data: '2026-12-01' },
  IE0000000AA1: { categoria: 'nucleo', foco: 'Ações, mundo', dimensao_meur: 4000, lancamento: '2012-01-10', posicoes: 1300, top10: 25, eua: 70, ter: 0.12, fonte: 'Emitente', data: '2026-12-02' },
  LU0000000ZZ9: { ticker: 'ZETA', nome: 'Zeta EM', categoria: 'degrau', foco: 'Ações, emergentes', eua: 0, ter: 0.18, politica: 'acumulacao', replicacao: 'Física (integral)', fonte: 'justETF', data: '2026-11-26' },
  LU0000000CC3: { categoria: 'degrau', eua: 0, fonte: 'Emitente', data: '2026-12-03' },
};

test('the base takes the costs from the Xetra list, the figures from the closes and the rest from the fichas', () => {
  const X = xetra(ROWS);
  const K = {
    IE0000000BB2: { serie: dias('2019-01-01', '2026-12-14', (i) => 100 * (1 + 0.0004 * i) + (i % 5)) },
    IE0000000AA1: { serie: dias('2019-01-01', '2026-12-14', (i) => 100 * (1 + 0.0003 * i) + (i % 3)) },
    LU0000000CC3: { serie: dias('2019-01-01', '2026-10-15', (i) => 50 + i / 100) },
  };
  const { base, avisos } = construir({ X, F, K, hoje: '2026-12-15', hora: '09:30' });
  assert.equal(base.fonte, 'Folio');
  assert.equal(base.data_ref, '2026-11-30');
  assert.deepEqual(base.fontes, { xetra: '2026-12-16', fechos: 'Alpha Vantage', frequencia: 'semanal' });
  const [b, a, z, c] = base.etfs;
  assert.deepEqual([b.ticker, b.nome, b.ter, b.domicilio, b.politica, b.replicacao], ['BETA', 'Beta 500 UCITS ETF Acc', 0.07, 'IE', 'acumulacao', 'Física (integral)']);
  assert.equal(b.fontes.custos, 'Xetra, 16/12/2026');
  assert.equal(b.fontes.risco, 'Folio, fechos semanais da Alpha Vantage até 30/11/2026');
  assert.equal(b.fontes.ficha, 'Emitente, 01/12/2026');
  assert.ok(b.ret_5a > 0 && b.vol_5a > 0 && b.mdd_max < 0, JSON.stringify(b));
  // A ficha's TER prevails over the list's, and says where it comes from.
  assert.equal(a.ticker, 'ALFW');
  assert.equal(a.ter, 0.12);
  assert.equal(a.fontes.custos, 'Emitente, 02/12/2026');
  // A TER taken from elsewhere than the rest of the ficha names its own source and date.
  const outra = construir({ X, F: { IE0000000AA1: { ...F.IE0000000AA1, custos_fonte: 'Emitente (sítio)', custos_data: '2026-12-17' } }, K, hoje: '2026-12-15' }).base;
  assert.equal(outra.etfs[0].fontes.custos, 'Emitente (sítio), 17/12/2026');
  // An ETF the list lacks keeps the ficha's costs; without closes it has no figures.
  assert.deepEqual([z.ter, z.politica, z.domicilio, z.ret_1a, z.vol_5a, z.fontes.risco], [0.18, 'acumulacao', 'LU', null, null, null]);
  // Closes that stop before the reference month give no figures rather than stale ones.
  assert.equal(c.ret_1a, null);
  assert.deepEqual(avisos, ['ZETA: sem fechos; sem retornos nem risco.', 'GAMA: fechos só até 2026-10-15; sem retornos nem risco até 2026-11-30.']);
  // Figures to a day of one's own (to compare with another base on its day): GAMA's closes reach it.
  const own = construir({ X, F, K, hoje: '2026-12-15', ref: '2026-06-30' }).base;
  assert.equal(own.data_ref, '2026-06-30');
  assert.ok(own.etfs[3].ret_1a > 0 && own.etfs[3].fontes.risco.endsWith('30/06/2026'));
  // Recomendações reads it as it read the justETF base.
  const r = norm(base, null);
  assert.equal(r.ok, true);
  assert.equal(r.ds.fonte, 'Folio');
  assert.equal(r.ds.dataRef, '2026-11-30');
  assert.deepEqual(r.ds.etfs.map((e) => [e.tk, e.cat, e.acc, e.dom]), [['BETA', 'ref', true, 'IE'], ['ALFW', 'nucleo', true, 'IE'], ['ZETA', 'degrau', true, 'LU'], ['GAMA', 'degrau', false, 'LU']]);
});

test('an ETF measured by the closes of another ISIN says so, and the worst fall is dated from the first close', () => {
  const X = xetra(ROWS);
  const F2 = { IE0000000BB2: F.IE0000000BB2, LU0000000ZZ9: { ...F.LU0000000ZZ9, simbolo: 'GAMA.DEX', lancamento: '2010-01-04' } };
  const K = {
    IE0000000BB2: { serie: dias('2010-05-24', '2026-12-14', (i) => 100 + i / 50 + (i % 7)) },
    LU0000000ZZ9: { simbolo: 'GAMA.DEX', serie: dias('2026-02-27', '2026-12-14', (i) => 50 + (i % 4)) },
  };
  const { base, avisos } = construir({ X, F: F2, K, hoje: '2026-12-15' });
  const [b, z] = base.etfs;
  assert.equal(b.desde, '2010-05-24');
  assert.equal(b.fechos_de, undefined);
  assert.deepEqual(z.fechos_de, { isin: 'LU0000000CC3', ticker: 'GAMA' });
  assert.equal(z.desde, '2026-02-27');
  assert.ok(z.mdd_max < 0 && z.ret_1a === null);
  assert.deepEqual(avisos, ['ZETA: fechos de GAMA (LU0000000CC3), outro ISIN; a página diz-o.']);
  const ds = norm(base, null).ds;
  assert.deepEqual(ds.etfs[1].fechosDe, { isin: 'LU0000000CC3', tk: 'GAMA' });
  // Closes from the launch: the worst fall is since the launch; closes that start years later: since the first close.
  assert.deepEqual(mmaxDesde(ds.etfs[0]), { d: '2010-05-19', lanc: true });
  assert.deepEqual(mmaxDesde(ds.etfs[1]), { d: '2026-02-27', lanc: false });
  // A base without the first close (justETF) keeps the launch.
  assert.deepEqual(mmaxDesde({ inicio: '2016-06-29', desde: null }), { d: '2016-06-29', lanc: true });
  assert.equal(norm({ ...base, etfs: [{ ...base.etfs[1], fechos_de: { isin: 'x' }, desde: '27/02/2026' }] }, null).ds.etfs[0].fechosDe, null);
});

test('closes from before the launch are cut at the launch, and said so', () => {
  const X = xetra(ROWS);
  const K = { IE0000000BB2: { serie: dias('2005-01-03', '2026-12-14', (i) => (i < 1400 ? 300 - i / 10 : 100 + i / 50)) } };
  const { base, avisos } = construir({ X, F: { IE0000000BB2: F.IE0000000BB2 }, K, hoje: '2026-12-15' });
  const b = base.etfs[0];
  assert.equal(b.desde, '2010-05-19');
  assert.deepEqual(avisos, ['BETA: fechos de 2005-01-03 a 2010-05-19 cortados, anteriores ao lançamento.']);
  // The fall of the predecessor (2005 to 2010) is not the ETF's.
  assert.ok(b.mdd_max > -5, String(b.mdd_max));
  assert.equal(K.IE0000000BB2.serie[0][0], '2005-01-03', 'the kept closes are not changed');
});

test('the closes asked: missing first, then the oldest; one asked this month again only with a new symbol', () => {
  const X = xetra(ROWS);
  const K = {
    IE0000000BB2: { simbolo: 'BETA.DEX', pedido: '2026-12-02', serie: [] },
    IE0000000AA1: { simbolo: 'ALFW.DEX', pedido: '2026-10-05', serie: [] },
    LU0000000CC3: { simbolo: 'GAMA.DEX', pedido: '2026-12-02', serie: [] },
  };
  assert.deepEqual(filaFechos(X, F, K, '2026-11-30'), [
    { isin: 'LU0000000ZZ9', pedido: '', sim: null },
    { isin: 'IE0000000AA1', pedido: '2026-10-05', sim: 'ALFW.DEX' },
  ]);
  const F2 = { ...F, LU0000000CC3: { ...F.LU0000000CC3, simbolo: 'GAMB' } };
  assert.deepEqual(filaFechos(X, F2, K, '2026-11-30').map((x) => [x.isin, x.sim]), [['LU0000000ZZ9', null], ['IE0000000AA1', 'ALFW.DEX'], ['LU0000000CC3', 'GAMB.DEX']]);
});

test('the first fichas come from the base kept before, with its source and date', () => {
  const X = xetra(ROWS);
  const old = { fonte: 'justETF', data: '2026-11-26', etfs: [
    { isin: 'IE0000000BB2', ticker: 'BETA', nome: 'Beta', categoria: 'ref', ter: 0.07, politica: 'acumulacao', replicacao: 'Física (integral)', eua: 97, ret_1a: 10, vol_1a: 15 },
    { isin: 'LU0000000ZZ9', ticker: 'ZETA', categoria: 'degrau', ter: 0.18, politica: 'acumulacao', replicacao: 'Física (integral)', eua: 0, posicoes: null },
  ] };
  assert.deepEqual(fichasDe(old, X), {
    IE0000000BB2: { ticker: 'BETA', nome: 'Beta', categoria: 'ref', eua: 97, fonte: 'justETF', data: '2026-11-26' },
    LU0000000ZZ9: { ticker: 'ZETA', categoria: 'degrau', eua: 0, ter: 0.18, politica: 'acumulacao', replicacao: 'Física (integral)', fonte: 'justETF', data: '2026-11-26' },
  });
});

test('two bases compare on the ETFs and figures they share', () => {
  const c = comparar({ etfs: [{ isin: 'A', ret_1a: 10, vol_1a: 15 }, { isin: 'B', ret_1a: 5 }] }, { etfs: [{ isin: 'A', ticker: 'AA', ret_1a: 10.5, vol_1a: null }, { isin: 'C', ret_1a: 1 }] });
  assert.equal(c.length, 1);
  assert.equal(c[0].tk, 'AA');
  assert.deepEqual(c[0].ret_1a, [10, 10.5, 0.5]);
  assert.deepEqual(c[0].vol_1a, [15, null, null]);
});
