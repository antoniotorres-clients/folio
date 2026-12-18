// The series of Histórico in the Worker (worker/site.js): Curvo Backtest's MCP answer and Eurostat's JSON-stat read,
// the month appended once every series has it, the long history recomputed, and the page given only what is newer.
// Curvo, Eurostat and KV are stand-ins with fictional values, in the shapes read on 2026-12-17.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, curvoLer, retornos, longoLinha, hicpLer, colherHist, tarefa, readPub, sha256hex, mOf, ymOf, SOURCES, KV_HIST, KV_HTAREFA } from '../worker/site.js';

const sse = (o) => 'event: message\ndata: ' + JSON.stringify(o) + '\n\n';
const curvoJson = (id, points) => ({ result: { content: [{ type: 'text', text: JSON.stringify({ kind: 'fund', id, currency: 'EUR', points, source: { name: 'Curvo Backtest', url: 'https://curvo.eu/backtest/fund/' + id } }) }] }, jsonrpc: '2.0', id: 1 });
// Monthly values from `de` to `ate`, each month 1% up, except the months in `f` ({ 'YYYY-MM': factor }).
function serie(de, ate, f = {}) {
  const out = [];
  let x = 100;
  for (let m = mOf(de); m <= mOf(ate); m++) { if (out.length) x *= f[ymOf(m)] ?? 1.01; out.push([ymOf(m), x]); }
  return out;
}

test('Curvo\'s answer is read as Server-Sent Events or JSON; an error or an empty series says why', () => {
  const pts = serie('2020-01', '2020-03');
  assert.deepEqual(curvoLer(sse(curvoJson('X', pts))), { points: pts });
  assert.deepEqual(curvoLer(JSON.stringify(curvoJson('X', pts))), { points: pts });
  assert.deepEqual(curvoLer(sse({ jsonrpc: '2.0', id: 1, error: { code: -32602, message: 'Unknown id' } })), { erro: 'Unknown id' });
  assert.deepEqual(curvoLer(sse({ result: { isError: true, content: [{ type: 'text', text: 'No such index' }] } })), { erro: 'No such index' });
  assert.deepEqual(curvoLer(sse(curvoJson('X', [['2020-01', 1]]))), { erro: 'série vazia' });
  assert.deepEqual(curvoLer('<html>'), { erro: 'resposta ilegível' });
});

test('the returns of the new months are in units of 0,001%, as the page keeps them', () => {
  const pts = serie('2026-09', '2026-12', { '2026-11': 0.95 });
  assert.deepEqual(retornos(pts, '2026-11'), [-5000, 1000]);
  assert.deepEqual(retornos(pts, '2027-01'), [], 'a month the series does not have yet');
});

test('a row of the long history: first month, return a year, volatility, worst fall until the high is back, worst years', () => {
  // 1% a month, a fall of 30% in 2008 and back by mid 2011; 2020 and 2021 equal.
  const f = { '2008-03': 0.9, '2008-06': 0.85, '2008-10': 0.87, '2020-05': 0.912, '2021-05': 0.912 };
  const row = longoLinha(serie('2003-01', '2026-11', f));
  assert.equal(row.length, 6);
  assert.equal(row[0], '01/2003');
  assert.match(row[1], /^\d+,\d{2}%$/);
  assert.match(row[2], /^\d+,\d{2}%$/);
  assert.match(row[3], /^-\d+,\d% \(02\/2008 a \d{2}\/20\d\d, \d+ anos? e \d+ meses?\)$/);
  assert.match(row[4], /^2008: -\d+,\d%$/);
  assert.ok(row[5].startsWith('2020 e 2021: 1,7%; 2004, 2005, 2006, '), 'years with the same rounded return go together, oldest first');
  assert.ok(row[5].endsWith(' e 2025: 12,7%'));
  // A fall not yet recovered says so.
  assert.match(longoLinha(serie('2020-01', '2020-12', { '2020-12': 0.5 }))[3], /^-50,0% \(11\/2020, ainda abaixo do pico\)$/);
});

test('the HICP from Eurostat\'s JSON-stat, times 100, while the months follow one another', () => {
  const j = { value: { 0: 131.25, 1: 131.5 }, dimension: { time: { category: { index: { '2026-10': 0, '2026-11': 1, '2026-12': 2 } } } } };
  assert.deepEqual(hicpLer(j, '2026-10'), [13125, 13150]);
  assert.deepEqual(hicpLer(j, '2026-12'), []);
  assert.equal(hicpLer({}, '2026-10'), null);
});

// ---------- The task, month by month ----------
const ACESSO = 'd4'.repeat(32), ADMIN = 't'.repeat(30);
const ENV0 = { FOLIO_TOKEN: ADMIN, FOLIO_ACESSOS: await sha256hex(ACESSO) };
function kv() {
  const m = new Map(), puts = [];
  return { m, puts, get: async (k, type) => (m.has(k) ? (type === 'json' ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => { puts.push(k); m.set(k, v); } };
}
// Series to 11/2026, inflation to 10/2026; two indices and an ETF that only the long history has.
const SP = 'IE00B5BMR087', CA = 'LU0290358497', OWN = 'LU1190417599';
const HIST = {
  m0: mOf('2026-06'), recolha: '2026-12-03', hicpAte: '10/2026',
  r: { sp: [1000, 1000, 1000, 1000, 1000], ca: [10, 10, 10, 10, 10] },
  h: [13000, 13010, 13020, 13030, 13040],
  longo: [['SXR8', 'S&P 500', 'a', 'b', 'c', 'd', 'e', 'f'], ['XEON', '€STR', 'a', 'b', 'c', 'd', 'e', 'f'], ['LYOR', 'próprio', 'a', 'b', 'c', 'd', 'e', 'f'], ['OUTRO', 'sem fonte', 'a', 'b', 'c', 'd', 'e', 'f']],
  fontes: { sp: SP, ca: CA },
  longoIds: [SP, CA, OWN, null],
};
function fontes({ ate = '2026-12', semMes = [], hicp = { '2026-11': 131.5 } } = {}) {
  const calls = [];
  const fetch = async (u, init) => {
    calls.push(String(u));
    const url = new URL(u);
    if (url.hostname === 'curvo.eu') {
      const id = JSON.parse(init.body).params.arguments.id;
      return new Response(sse(curvoJson(id, serie('2015-01', semMes.includes(id) ? ymOf(mOf(ate) - 1) : ate))), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }
    if (url.hostname === 'ec.europa.eu') {
      const idx = {}, value = {};
      Object.keys(hicp).forEach((m, i) => { idx[m] = i; value[i] = hicp[m]; });
      return new Response(JSON.stringify({ value, dimension: { time: { category: { index: idx } } } }), { status: 200 });
    }
    return new Response('not here', { status: 404 });
  };
  return { calls, fetch };
}
const day = (d) => () => new Date(d + 'T05:17:00Z');
const publish = (store) => handle(new Request('https://antoniotorres.eu/folio/api/referencia', { method: 'PUT', headers: { Authorization: 'Bearer ' + ADMIN }, body: JSON.stringify({ hist: HIST }) }), { ...ENV0, FOLIO_KV: store }, { now: day('2026-12-17') });

test('the owner publishes the series once; a malformed one is refused', async () => {
  const store = kv();
  const o = await (await publish(store)).json();
  assert.deepEqual(o.hist, { versao: '2026-12-17T05:17:00.000Z', ate: '2026-11', hicpAte: '10/2026' });
  for (const bad of [{ ...HIST, r: { sp: [1, 2], ca: [1] } }, { ...HIST, fontes: { sp: SP } }, { ...HIST, longoIds: [SP] }, { ...HIST, h: [1.5] }, { ...HIST, hicpAte: '2026-10' }]) {
    assert.equal(readPub({ hist: bad }).erro, 'series');
  }
});

test('within the month only the inflation is asked, once a day; then the series of the month that ended, one call a run', async () => {
  const store = kv();
  await publish(store);
  const env = { FOLIO_KV: store };
  // 17/12: December is not over; November's inflation is asked, once.
  let s = fontes();
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2026-12-17') }), 'inflação até 11/2026');
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2026-12-17') }), 'em dia');
  assert.equal(s.calls.length, 1);
  assert.equal(JSON.parse(store.m.get(KV_HIST)).h.at(-1), 13150);
  // 02/01: December is over. One call a run: sp, ca, then the ETF only the long history has.
  s = fontes();
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2027-01-02') }), 'curvo sp');
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2027-01-02') }), 'curvo ca');
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2027-01-02') }), 'séries até 2026-12');
  assert.equal(s.calls.length, 3);
  assert.ok(s.calls.every((u) => SOURCES.includes(new URL(u).hostname)));
  const H = JSON.parse(store.m.get(KV_HIST));
  assert.deepEqual(H.r.sp.slice(-2), [1000, 1000]);
  assert.equal(H.r.sp.length, 6);
  assert.equal(H.recolha, '2027-01-02');
  assert.equal(H.longo[0][2], '01/2015', 'the long history recomputed from the series');
  assert.equal(H.longo[2][2], '01/2015', 'also the ETF with a series of its own');
  assert.deepEqual(H.longo[3], HIST.longo[3], 'a row without a source stays');
  assert.deepEqual(JSON.parse(store.m.get(KV_HTAREFA)).r, undefined, 'the task starts over');
});

test('a series that does not have the month yet is asked again the next day, and the month waits for it', async () => {
  const store = kv();
  await publish(store);
  const env = { FOLIO_KV: store };
  const s = fontes({ semMes: [CA] });
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2027-01-02') }), 'curvo sp');
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2027-01-02') }), 'curvo ca: ainda sem 2026-12');
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2027-01-02') }), 'curvo LU1190417599');
  // Nothing more to ask today but the inflation.
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2027-01-02') }), 'inflação até 11/2026');
  assert.equal(await colherHist(env, { fetch: s.fetch, now: day('2027-01-02') }), 'em dia');
  assert.equal(JSON.parse(store.m.get(KV_HIST)).r.sp.length, 5, 'no month half appended');
  const t = fontes();
  assert.equal(await colherHist(env, { fetch: t.fetch, now: day('2027-01-03') }), 'séries até 2026-12');
  assert.equal(t.calls.length, 1, 'only the one that lacked it');
});

test('the page gets the series only when they are newer than the ones it keeps', async () => {
  const store = kv();
  await publish(store);
  const env = { ...ENV0, FOLIO_KV: store };
  const ask = (hist) => handle(new Request('https://antoniotorres.eu/folio/api/referencia', { method: 'POST', headers: { Authorization: 'Bearer ' + ACESSO }, body: JSON.stringify({ hist }) }), env, {});
  let o = await (await ask(null)).json();
  assert.equal(o.etf, null);
  assert.deepEqual(Object.keys(o.hist.dados), ['m0', 'recolha', 'hicpAte', 'r', 'h', 'longo']);
  assert.equal(o.hist.ate, '2026-11');
  const v = o.hist.versao;
  o = await (await ask(v)).json();
  assert.deepEqual(o.hist, { versao: v, ate: '2026-11', hicpAte: '10/2026' });
  await colherHist({ FOLIO_KV: store }, { fetch: fontes().fetch, now: day('2026-12-18') });
  o = await (await ask(v)).json();
  assert.ok(o.hist.dados && o.hist.versao !== v && o.hist.hicpAte === '11/2026');
});

test('the scheduled task goes on to the series once the ETF figures need nothing', async () => {
  const store = kv();
  await publish(store);
  const s = fontes();
  assert.equal(await tarefa({ FOLIO_KV: store }, { fetch: s.fetch, now: day('2026-12-17') }), 'config; inflação até 11/2026');
  assert.equal(await tarefa({ ALPHAVANTAGE_KEY: 'A'.repeat(16), FOLIO_KV: store }, { fetch: s.fetch, now: day('2026-12-17') }), 'sem lista; em dia');
});
