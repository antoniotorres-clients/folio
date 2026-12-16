// The ETF figures of Recomendações in the Worker (worker/site.js): the scheduled task that asks Alpha Vantage for one
// ETF an hour and keeps the figures in KV, and the refresh that remembers the page's list and gives the month's figures
// back once every ETF has them. Alpha Vantage, KV and the ECB are stand-ins; invented keys built at run time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { handle, readAsk, colher, etfAnswer, fimMesAnterior, avLer, metricas, SOURCES, KV_LISTA, KV_METRICAS, KV_TENTATIVA, MAX_TENTATIVAS, MAX_ETFS } from '../worker/site.js';

const KEY = 'A'.repeat(16);
const ENV0 = { EODHD_KEY: 'k'.repeat(24), FOLIO_TOKEN: 't'.repeat(30), ALPHAVANTAGE_KEY: KEY };
const SXR8 = 'IE00B5BMR087', VWCE = 'IE00BK5BQT80', EUNL = 'IE00B4L5Y983';
const LISTA = { [SXR8]: 'SXR8.DEX', [VWCE]: 'VWCE.DEX' };

function kv(init = {}) {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)])), puts = [];
  return {
    puts, m,
    get: async (k, type) => (m.has(k) ? (type === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null),
    put: async (k, v) => { puts.push(k); m.set(k, v); },
  };
}
const read = (store, k) => JSON.parse(store.m.get(k));

// Weekly closes since 2015, the last one in the week of `ate`.
function weekly(ate = '2026-12-11') {
  const ts = {};
  let x = 100, i = 0;
  for (let t = Date.parse('2015-01-02'); t <= Date.parse(ate); t += 7 * 864e5, i++) {
    x *= 1 + 0.002 + 0.02 * Math.sin(i / 5);
    ts[new Date(t).toISOString().slice(0, 10)] = { '4. close': x.toFixed(4), '5. adjusted close': x.toFixed(4) };
  }
  return { 'Meta Data': { '2. Symbol': 'X' }, 'Weekly Adjusted Time Series': ts };
}
function alpha(answers = {}) {
  const calls = [];
  const fetch = async (u) => {
    calls.push(u);
    const url = new URL(u), sym = url.searchParams.get('symbol');
    const a = answers[sym] ?? weekly();
    return new Response(typeof a === 'string' ? a : JSON.stringify(a), { status: 200 });
  };
  return { calls, fetch };
}
const at = (d) => () => new Date(d + 'T05:17:00Z');

test('the scheduled task asks one ETF an hour, never asked first, and keeps its figures', async () => {
  const store = kv({ [KV_LISTA]: LISTA }), a = alpha();
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') }), 'ok ' + SXR8);
  assert.equal(a.calls.length, 1);
  const u = new URL(a.calls[0]);
  assert.equal(u.hostname, 'www.alphavantage.co');
  assert.ok(SOURCES.includes(u.hostname));
  assert.equal(u.searchParams.get('function'), 'TIME_SERIES_WEEKLY_ADJUSTED');
  assert.equal(u.searchParams.get('symbol'), 'SXR8.DEX');
  assert.equal(u.searchParams.get('datatype'), 'csv');
  const M = read(store, KV_METRICAS);
  assert.equal(M[SXR8].pedido, '2026-12-16');
  assert.equal(M[SXR8].data_ref, '2026-11-27', 'the last weekly close of November');
  assert.equal(M[SXR8].desde, '2015-01-02');
  assert.ok(M[SXR8].ret_5a > 0 && M[SXR8].vol_5a > 0 && M[SXR8].mdd_max < 0);
  // The next hour, the other one; then nothing until the next month.
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') }), 'ok ' + VWCE);
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-31') }), 'em dia');
  assert.equal(a.calls.length, 2);
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2027-01-01') }), 'ok ' + SXR8, 'a new month starts over, oldest first');
});

test('the task spends nothing without its setup, its list, or calls left, and keeps no key', async () => {
  const a = alpha();
  assert.equal(await colher({ ...ENV0 }, { fetch: a.fetch, now: at('2026-12-16') }), 'config');
  assert.equal(await colher({ ...ENV0, ALPHAVANTAGE_KEY: '', FOLIO_KV: kv() }, { fetch: a.fetch, now: at('2026-12-16') }), 'config');
  assert.equal(await colher({ ...ENV0, FOLIO_KV: kv() }, { fetch: a.fetch, now: at('2026-12-16') }), 'sem lista');
  assert.equal(a.calls.length, 0);
  // The day's limit: nothing written, the same ETF next hour. Alpha Vantage's note repeats the key.
  const store = kv({ [KV_LISTA]: LISTA });
  const lim = alpha({ 'SXR8.DEX': JSON.stringify({ Information: 'We have detected your API key as ' + KEY + ' and our standard API rate limit is 25 requests per day.' }) });
  for (let h = 0; h < 5; h++) assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: lim.fetch, now: at('2026-12-16') }), 'limite');
  assert.equal(store.puts.length, 0, 'a day at the limit writes nothing and is no failed attempt');
  // A symbol Alpha Vantage does not know: marked for the month, with the reason and never the key.
  const bad = alpha({ 'SXR8.DEX': { 'Error Message': 'Invalid API call. ' + KEY } });
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: bad.fetch, now: at('2026-12-16') }), 'erro ' + SXR8);
  assert.deepEqual(read(store, KV_METRICAS)[SXR8], { simbolo: 'SXR8.DEX', pedido: '2026-12-16', erro: 'símbolo desconhecido' });
  assert.ok(!store.m.get(KV_METRICAS).includes(KEY));
  // A new symbol for it is asked again at once; an ETF that left the list is forgotten.
  store.m.set(KV_LISTA, JSON.stringify({ [SXR8]: 'SXR8.FRK' }));
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') }), 'ok ' + SXR8);
  assert.deepEqual(Object.keys(read(store, KV_METRICAS)), [SXR8]);
});

test('the refresh remembers the list and gives the figures back only when every ETF has the month', async () => {
  assert.equal(fimMesAnterior('2026-12-16'), '2026-11-30');
  assert.equal(fimMesAnterior('2027-01-01'), '2026-12-31');
  const store = kv();
  let o = await etfAnswer(store, LISTA, new Date('2026-12-16T10:00:00Z'));
  assert.deepEqual(o, { completo: false, feitos: 0, total: 2, ref: null, calc: null, m: {}, falhas: {} });
  assert.deepEqual(read(store, KV_LISTA), LISTA);
  await etfAnswer(store, { [VWCE]: 'VWCE.DEX', [SXR8]: 'SXR8.DEX' }, new Date('2026-12-16T10:00:00Z'));
  assert.equal(store.puts.length, 1, 'the same list in another order is not written again');
  const a = alpha();
  await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') });
  o = await etfAnswer(store, LISTA, new Date('2026-12-16T10:00:00Z'));
  assert.equal(o.completo, false);
  assert.equal(o.feitos, 1);
  assert.deepEqual(o.m, {}, 'half a month is never given');
  await colher({ ...ENV0, FOLIO_KV: store }, { fetch: alpha({ 'VWCE.DEX': { 'Error Message': 'x' } }).fetch, now: at('2026-12-16') });
  o = await etfAnswer(store, LISTA, new Date('2026-12-16T10:00:00Z'));
  assert.equal(o.completo, true);
  assert.equal(o.ref, '2026-11-27');
  assert.equal(o.calc, '2026-12-16');
  assert.deepEqual(Object.keys(o.m), [SXR8]);
  assert.deepEqual(Object.keys(o.m[SXR8]), ['data_ref', 'desde', 'ret_1a', 'ret_3a', 'ret_5a', 'ret_2022', 'vol_1a', 'vol_3a', 'vol_5a', 'mdd_3a', 'mdd_5a', 'mdd_max']);
  assert.deepEqual(o.falhas, { [VWCE]: 'símbolo desconhecido' });
  // In January, December's figures are old: the month starts over.
  assert.equal((await etfAnswer(store, LISTA, new Date('2027-01-02T10:00:00Z'))).completo, false);
});

const ECB_JSON = { dataSets: [{ series: { '0:0:0:0:0:0:0': { observations: { 0: [2.5] } } } }], structure: { dimensions: { observation: [{ values: [{ id: '2026-12-15' }] }] } } };
const ecb = async () => new Response(JSON.stringify(ECB_JSON), { status: 200 });
const ask = (body) => new Request('https://antoniotorres.eu/folio/api/atualizar', { method: 'POST', headers: { Authorization: 'Bearer ' + ENV0.FOLIO_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('the refresh request carries the ETF list, checked, and answers its part', async () => {
  assert.deepEqual(readAsk(JSON.stringify({ isins: [], etfs: LISTA })).etfs, LISTA);
  assert.deepEqual(readAsk(JSON.stringify({ isins: [] })).etfs, {});
  for (const etfs of [[], 'x', { [SXR8]: 'sxr8' }, { XX: 'SXR8.DEX' }, { [SXR8]: 7 }, Object.fromEntries(Array.from({ length: MAX_ETFS + 1 }, (_, i) => ['IE' + String(i).padStart(9, '0') + '0', 'A.DEX']))]) {
    assert.equal(readAsk(JSON.stringify({ isins: [], etfs })), null, JSON.stringify(etfs).slice(0, 40));
  }
  // Without KV or the key the page is told so; with them, the list is kept and the state given.
  let o = await (await handle(ask({ isins: [], etfs: LISTA }), ENV0, { fetch: ecb, now: () => new Date('2026-12-16T10:00:00Z') })).json();
  assert.deepEqual(o.etf, { config: true });
  const store = kv();
  const r = await handle(ask({ isins: [], etfs: LISTA }), { ...ENV0, FOLIO_KV: store }, { fetch: ecb, now: () => new Date('2026-12-16T10:00:00Z') });
  const text = await r.text();
  o = JSON.parse(text);
  assert.equal(o.ok, true);
  assert.deepEqual(o.etf, { completo: false, feitos: 0, total: 2, ref: null, calc: null, m: {}, falhas: {} });
  assert.ok(!text.includes(KEY));
  assert.deepEqual(read(store, KV_LISTA), LISTA);
  // A page with no Folio base sends no list, and gets no part.
  o = await (await handle(ask({ isins: [] }), { ...ENV0, FOLIO_KV: store }, { fetch: ecb })).json();
  assert.equal(o.etf, undefined);
});

test('the Worker exports the scheduled handler, which runs the task once', async () => {
  assert.equal(typeof worker.scheduled, 'function');
  let waited = null;
  worker.scheduled({ scheduledTime: Date.parse('2026-12-16T05:17:00Z'), cron: '17 * * * *' }, { ...ENV0 }, { waitUntil: (p) => { waited = p; } });
  assert.equal(await waited, 'config');
});

// The CSV in the shape Alpha Vantage gave on 2026-12-16 (header, newest first, the week in progress first).
const toCsv = (j, eol = '\n') => ['timestamp,open,high,low,close,adjusted close,volume,dividend amount'].concat(Object.entries(j['Weekly Adjusted Time Series']).reverse()
  .map(([d, r]) => [d, r['4. close'], r['4. close'], r['4. close'], (r['4. close'] * 1.5).toFixed(4), r['5. adjusted close'], '1000', '0.0000'].join(','))).join(eol);

test('the CSV answer gives the same series as the JSON one, adjusted closes in date order', () => {
  const j = weekly(), a = avLer(toCsv(j)), b = avLer(JSON.stringify(j));
  assert.deepEqual(a, b);
  assert.equal(a.serie[0][0], '2015-01-02');
  assert.deepEqual(avLer(toCsv(j, '\r\n')), b);
  assert.deepEqual(metricas(a.serie, '2026-11-27'), metricas(b.serie, '2026-11-27'));
  // Only a close column: the close; no known column, no dates, an error or the limit in JSON.
  assert.deepEqual(avLer('timestamp,open,close\n2026-12-11,1,2\n2026-12-04,1,3').serie, [['2026-12-04', 3], ['2026-12-11', 2]]);
  assert.deepEqual(avLer('date,price\n2026-12-11,2'), { erro: 'resposta ilegível' });
  assert.deepEqual(avLer('timestamp,adjusted close\nx,2'), { erro: 'resposta sem fechos' });
  assert.deepEqual(avLer('{ "Error Message": "Invalid API call." }'), { erro: 'símbolo desconhecido' });
  assert.ok(avLer('{\n "Information": "our standard API rate limit is 25 requests per day." }').limite);
  assert.deepEqual(avLer('{ broken'), { erro: 'resposta ilegível' });
  assert.deepEqual(avLer(''), { erro: 'resposta ilegível' });
});

test('the scheduled task reads the CSV answer', async () => {
  const store = kv({ [KV_LISTA]: { [SXR8]: 'SXR8.DEX' } }), a = alpha({ 'SXR8.DEX': toCsv(weekly()) });
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') }), 'ok ' + SXR8);
  const M = read(store, KV_METRICAS)[SXR8];
  assert.equal(M.data_ref, '2026-11-27');
  const { serie } = avLer(JSON.stringify(weekly()));
  assert.deepEqual({ ...M, simbolo: undefined, pedido: undefined, data_ref: undefined, desde: undefined }, { simbolo: undefined, pedido: undefined, data_ref: undefined, desde: undefined, ...metricas(serie, '2026-11-27') });
});

test('an ETF whose runs are cut short does not hold the others: after the attempts allowed it waits for next month', async () => {
  // The run dies between the note of the attempt and the figures (here, the write of the figures fails).
  const store = kv({ [KV_LISTA]: LISTA }), a = alpha();
  const put = store.put;
  store.put = async (k, v) => { if (k === KV_METRICAS) throw new Error('cut short'); return put(k, v); };
  for (let h = 0; h < MAX_TENTATIVAS; h++) await assert.rejects(colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') }));
  assert.deepEqual(read(store, KV_TENTATIVA), { isin: SXR8, mes: '2026-12', vezes: MAX_TENTATIVAS });
  store.put = put;
  const n = a.calls.length;
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') }), 'desistiu ' + SXR8);
  assert.equal(a.calls.length, n, 'no call is spent on it');
  assert.equal(read(store, KV_METRICAS)[SXR8].erro, 'o cálculo não terminou no servidor');
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') }), 'ok ' + VWCE, 'the next one goes on');
  assert.equal(await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2027-01-01') }), 'ok ' + SXR8, 'and it is tried again next month');
});
