// The ETF figures of Recomendações in the Worker (worker/site.js): the scheduled task that asks Alpha Vantage for one
// ETF an hour and keeps the figures in KV, the owner's publishing of the base, and the reference data the page asks
// for, with the month's figures once every ETF has them. Alpha Vantage and KV are stand-ins; fictional keys built at
// run time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { handle, readAsk, readPub, colher, etfAnswer, fimMesAnterior, avLer, metricas, sha256hex, SOURCES, KV_LISTA, KV_METRICAS, KV_TENTATIVA, KV_REF_ETF, MAX_TENTATIVAS, MAX_ETFS } from '../worker/site.js';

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

test('the figures are given back only when every ETF of the published list has the month', async () => {
  assert.equal(fimMesAnterior('2026-12-16'), '2026-11-30');
  assert.equal(fimMesAnterior('2027-01-01'), '2026-12-31');
  assert.deepEqual(await etfAnswer(kv(), new Date('2026-12-16T10:00:00Z')), { completo: true, feitos: 0, total: 0, ref: null, calc: null, m: {}, falhas: {} });
  const store = kv({ [KV_LISTA]: LISTA });
  let o = await etfAnswer(store, new Date('2026-12-16T10:00:00Z'));
  assert.deepEqual(o, { completo: false, feitos: 0, total: 2, ref: null, calc: null, m: {}, falhas: {} });
  assert.equal(store.puts.length, 0, 'asking writes nothing');
  const a = alpha();
  await colher({ ...ENV0, FOLIO_KV: store }, { fetch: a.fetch, now: at('2026-12-16') });
  o = await etfAnswer(store, new Date('2026-12-16T10:00:00Z'));
  assert.equal(o.completo, false);
  assert.equal(o.feitos, 1);
  assert.deepEqual(o.m, {}, 'half a month is never given');
  await colher({ ...ENV0, FOLIO_KV: store }, { fetch: alpha({ 'VWCE.DEX': { 'Error Message': 'x' } }).fetch, now: at('2026-12-16') });
  o = await etfAnswer(store, new Date('2026-12-16T10:00:00Z'));
  assert.equal(o.completo, true);
  assert.equal(o.ref, '2026-11-27');
  assert.equal(o.calc, '2026-12-16');
  assert.deepEqual(Object.keys(o.m), [SXR8]);
  assert.deepEqual(Object.keys(o.m[SXR8]), ['data_ref', 'desde', 'ret_1a', 'ret_3a', 'ret_5a', 'ret_2022', 'vol_1a', 'vol_3a', 'vol_5a', 'mdd_3a', 'mdd_5a', 'mdd_max']);
  assert.deepEqual(o.falhas, { [VWCE]: 'símbolo desconhecido' });
  // In January, December's figures are old: the month starts over.
  assert.equal((await etfAnswer(store, new Date('2027-01-02T10:00:00Z'))).completo, false);
});

// A login's key and the secret with its SHA-256; the base as tools/etf-base.mjs publishes it (fictional figures).
const ACESSO = 'c3'.repeat(32);
const ENV = { ...ENV0, FOLIO_ACESSOS: await sha256hex(ACESSO) };
const BASE = { fonte: 'Folio', metodo: 'folio', data: '2026-12-17', data_ref: '2026-11-27', etfs: [{ isin: SXR8, ticker: 'SXR8', simbolo: 'SXR8.DEX', ret_1a: 10 }, { isin: VWCE, ticker: 'VWCE', simbolo: 'VWCE.DEX' }, { isin: EUNL, ticker: 'EUNL' }] };
const req = (method, body, token) => new Request('https://antoniotorres.eu/folio/api/referencia', { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const NOW = { now: () => new Date('2026-12-17T10:00:00Z') };

test('the owner publishes the base with the admin code; the list of the scheduled task comes from it', async () => {
  const store = kv(), env = { ...ENV, FOLIO_KV: store };
  assert.equal((await handle(req('PUT', { etf: { base: BASE, fonte: 'x' } }, ACESSO), env, NOW)).status, 401, 'a login cannot publish');
  assert.equal((await handle(req('PUT', { etf: { base: BASE } }, ENV0.FOLIO_TOKEN), { ...ENV }, NOW)).status, 503, 'no KV');
  for (const bad of [{}, { etf: { base: { etfs: [] } } }, { etf: { base: { etfs: [{ isin: 'x' }] } } }, { etf: { base: { etfs: Array.from({ length: MAX_ETFS + 1 }, (_, i) => ({ isin: 'IE' + String(i).padStart(9, '0') + '0', simbolo: 'A.DEX' })) } } }]) {
    assert.equal((await handle(req('PUT', bad, ENV0.FOLIO_TOKEN), env, NOW)).status, 400, JSON.stringify(bad).slice(0, 50));
  }
  assert.equal(store.puts.length, 0, 'nothing is written before the whole body is checked');
  const o = await (await handle(req('PUT', { etf: { base: BASE, fonte: 'Base de ETF do Folio, 2026-12-17' } }, ENV0.FOLIO_TOKEN), env, NOW)).json();
  assert.deepEqual(o, { ok: true, etf: { pub: '2026-12-17T10:00:00.000Z', etfs: 3, simbolos: 2 } });
  assert.deepEqual(read(store, KV_LISTA), LISTA, 'the ETFs with a symbol');
  assert.equal(read(store, KV_REF_ETF).base.etfs.length, 3);
  assert.equal(readPub({ etf: { base: BASE } }).etf.fonte, '');
});

test('who has a login gets the base once, and the month\'s figures once every ETF has them', async () => {
  const store = kv(), env = { ...ENV, FOLIO_KV: store };
  // Nothing published yet: nothing to give.
  let o = await (await handle(req('POST', { etf: null, hist: null }, ACESSO), env, NOW)).json();
  assert.deepEqual(o, { ok: true, etf: null, hist: null });
  await handle(req('PUT', { etf: { base: BASE, fonte: 'F' } }, ENV0.FOLIO_TOKEN), env, NOW);
  assert.equal((await handle(req('POST', {}, ENV0.FOLIO_TOKEN), env, NOW)).status, 401, 'the admin code is not a login');
  assert.equal((await handle(req('POST', {}, ACESSO), { ...ENV0, FOLIO_KV: store }, NOW)).status, 503, 'no FOLIO_ACESSOS');
  o = await (await handle(req('POST', { etf: null }, ACESSO), env, NOW)).json();
  assert.equal(o.etf.pub, '2026-12-17T10:00:00.000Z');
  assert.equal(o.etf.base.etfs.length, 3);
  assert.equal(o.etf.fonte, 'F');
  assert.deepEqual(o.etf.mes, { completo: false, feitos: 0, total: 2, ref: null, calc: null, m: {}, falhas: {} });
  // A browser that has this base gets only the state of the month.
  o = await (await handle(req('POST', { etf: o.etf.pub }, ACESSO), env, NOW)).json();
  assert.equal(o.etf.base, undefined);
  for (let i = 0; i < 2; i++) await colher({ ...ENV, FOLIO_KV: store }, { fetch: alpha().fetch, now: at('2026-12-17') });
  o = await (await handle(req('POST', { etf: o.etf.pub }, ACESSO), env, NOW)).json();
  assert.equal(o.etf.mes.completo, true);
  assert.deepEqual(Object.keys(o.etf.mes.m).sort(), [SXR8, VWCE].sort());
  // Without the Alpha Vantage key the base still comes; the month is not computed.
  o = await (await handle(req('POST', {}, ACESSO), { ...env, ALPHAVANTAGE_KEY: '' }, NOW)).json();
  assert.deepEqual(o.etf.mes, { config: true });
  assert.ok(o.etf.base);
});

test('the refresh request no longer carries the ETF list: pages that still send it are answered as before', async () => {
  assert.deepEqual(Object.keys(readAsk(JSON.stringify({ isins: [], etfs: LISTA }))).sort(), ['all', 'hist', 'isins', 'tickers']);
  assert.ok(readAsk(JSON.stringify({ isins: [], etfs: 'x' })));
});

test('the Worker exports the scheduled handler, which runs the task once', async () => {
  assert.equal(typeof worker.scheduled, 'function');
  let waited = null;
  worker.scheduled({ scheduledTime: Date.parse('2026-12-16T05:17:00Z'), cron: '17 * * * *' }, { ...ENV0 }, { waitUntil: (p) => { waited = p; } });
  assert.equal(await waited, 'config; config');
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
